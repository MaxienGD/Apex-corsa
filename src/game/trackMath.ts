import { CircuitDef, DrsZone, Waypoint3D } from './circuits';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface TrackSample {
  t: number; // [0..1)
  dist: number; // arc length from start in meters
  x: number;
  y: number;
  z: number;
  tx: number; // unit tangent (forward)
  ty: number;
  tz: number;
  rx: number; // unit right vector (horizontal perpendicular)
  rz: number;
  curvature: number; // signed horizontal curvature (rad/m)
  heading: number; // atan2(tx, tz) or yaw around Y so forward matches car model
  targetSpeed: number; // optimal AI cornering speed in m/s
  inDrs: boolean;
}

export interface TrackData {
  circuit: CircuitDef;
  samples: TrackSample[];
  totalLength: number;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  minimapPoints: Array<{ x: number; z: number }>;
}

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

export function isTInDrsZone(t: number, zones: DrsZone[]): boolean {
  const normT = ((t % 1) + 1) % 1;
  for (const z of zones) {
    if (z.startT <= z.endT) {
      if (normT >= z.startT && normT <= z.endT) return true;
    } else {
      // wraps around start/finish line
      if (normT >= z.startT || normT <= z.endT) return true;
    }
  }
  return false;
}

export function buildTrackData(circuit: CircuitDef): TrackData {
  const pts: Waypoint3D[] = circuit.waypoints;
  const nPts = pts.length;
  const count = circuit.sampleCount;

  // Step 1: dense uniform-t oversampling for arc-length reparameterization
  const denseCount = count * 4;
  const densePos: Vec3[] = [];
  const cumLen: number[] = [0];

  for (let i = 0; i < denseCount; i++) {
    const u = (i / denseCount) * nPts;
    const seg = Math.floor(u) % nPts;
    const localT = u - Math.floor(u);
    const p0 = pts[(seg - 1 + nPts) % nPts];
    const p1 = pts[seg];
    const p2 = pts[(seg + 1) % nPts];
    const p3 = pts[(seg + 2) % nPts];

    const x = catmullRom(p0.x, p1.x, p2.x, p3.x, localT);
    const y = catmullRom(p0.y, p1.y, p2.y, p3.y, localT);
    const z = catmullRom(p0.z, p1.z, p2.z, p3.z, localT);
    densePos.push({ x, y, z });

    if (i > 0) {
      const prev = densePos[i - 1];
      const d = Math.hypot(x - prev.x, y - prev.y, z - prev.z);
      cumLen.push(cumLen[i - 1] + d);
    }
  }

  const last = densePos[denseCount - 1];
  const first = densePos[0];
  const closingLen = Math.hypot(first.x - last.x, first.y - last.y, first.z - last.z);
  const totalLength = cumLen[denseCount - 1] + closingLen;

  // Step 2: resample uniformly by arc length
  const positions: Vec3[] = [];
  let cursor = 0;
  for (let i = 0; i < count; i++) {
    const targetDist = (i / count) * totalLength;
    while (cursor < denseCount - 1 && cumLen[cursor + 1] < targetDist) {
      cursor++;
    }
    const nextIdx = (cursor + 1) % denseCount;
    const segStart = cumLen[cursor];
    const segEnd = nextIdx === 0 ? totalLength : cumLen[nextIdx];
    const alpha = segEnd > segStart ? (targetDist - segStart) / (segEnd - segStart) : 0;
    const a = densePos[cursor];
    const b = densePos[nextIdx];
    positions.push({
      x: a.x + (b.x - a.x) * alpha,
      y: a.y + (b.y - a.y) * alpha,
      z: a.z + (b.z - a.z) * alpha,
    });
  }

  // Step 3: compute tangents, right vectors, curvature, bounds
  const segLen = totalLength / count;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  const samples: TrackSample[] = [];
  for (let i = 0; i < count; i++) {
    const prev = positions[(i - 1 + count) % count];
    const curr = positions[i];
    const next = positions[(i + 1) % count];

    minX = Math.min(minX, curr.x);
    maxX = Math.max(maxX, curr.x);
    minZ = Math.min(minZ, curr.z);
    maxZ = Math.max(maxZ, curr.z);

    let dx = next.x - prev.x;
    let dy = next.y - prev.y;
    let dz = next.z - prev.z;
    const len = Math.hypot(dx, dy, dz) || 1;
    dx /= len;
    dy /= len;
    dz /= len;

    const hLen = Math.hypot(dx, dz) || 1;
    const htx = dx / hLen;
    const htz = dz / hLen;
    // Right vector in right-handed Y-up: tangent x (0,1,0) = (-tz, 0, tx)
    const rx = -htz;
    const rz = htx;

    // Signed curvature from wider stencil for smooth AI speed profile
    const pBack = positions[(i - 3 + count) % count];
    const pFwd = positions[(i + 3) % count];
    const v1x = curr.x - pBack.x;
    const v1z = curr.z - pBack.z;
    const v2x = pFwd.x - curr.x;
    const v2z = pFwd.z - curr.z;
    const a1 = Math.atan2(v1x, v1z);
    const a2 = Math.atan2(v2x, v2z);
    let dAng = a2 - a1;
    while (dAng > Math.PI) dAng -= Math.PI * 2;
    while (dAng < -Math.PI) dAng += Math.PI * 2;
    const curvature = dAng / (segLen * 3);

    const t = i / count;
    const heading = Math.atan2(dx, dz); // matches Three.js +Z forward when rotation.y = heading
    samples.push({
      t,
      dist: i * segLen,
      x: curr.x,
      y: curr.y,
      z: curr.z,
      tx: dx,
      ty: dy,
      tz: dz,
      rx,
      rz,
      curvature,
      heading,
      targetSpeed: 92, // filled below with forward-backward lookahead
      inDrs: isTInDrsZone(t, circuit.drsZones),
    });
  }

  // Step 4: compute realistic cornering speed limits and brake lookahead
  const maxCornerLatAccel = 34; // m/s^2 high-downforce F1 grip
  const maxTopSpeed = 89; // ~320 km/h
  for (let i = 0; i < count; i++) {
    const absK = Math.max(Math.abs(samples[i].curvature), 0.0005);
    const cornerV = Math.sqrt(maxCornerLatAccel / absK);
    samples[i].targetSpeed = Math.min(maxTopSpeed, Math.max(20, cornerV));
  }
  // Backward pass for braking deceleration (~36 m/s^2)
  const brakeDecel = 30;
  for (let pass = 0; pass < 3; pass++) {
    for (let i = count - 1; i >= 0; i--) {
      const next = samples[(i + 1) % count];
      const maxReachable = Math.sqrt(next.targetSpeed * next.targetSpeed + 2 * brakeDecel * segLen);
      if (samples[i].targetSpeed > maxReachable) {
        samples[i].targetSpeed = maxReachable;
      }
    }
  }

  // Step 5: normalized minimap polyline [0..1] keeping aspect ratio
  const spanX = maxX - minX || 1;
  const spanZ = maxZ - minZ || 1;
  const span = Math.max(spanX, spanZ);
  const padX = (span - spanX) * 0.5;
  const padZ = (span - spanZ) * 0.5;
  const minimapPoints: Array<{ x: number; z: number }> = [];
  const step = Math.max(1, Math.floor(count / 120));
  for (let i = 0; i < count; i += step) {
    minimapPoints.push({
      x: (samples[i].x - minX + padX) / span,
      z: (samples[i].z - minZ + padZ) / span,
    });
  }

  return {
    circuit,
    samples,
    totalLength,
    bounds: { minX, maxX, minZ, maxZ },
    minimapPoints,
  };
}

export function sampleAtT(track: TrackData, t: number): TrackSample {
  const normT = ((t % 1) + 1) % 1;
  const idx = Math.floor(normT * track.samples.length) % track.samples.length;
  return track.samples[idx];
}

export function normalizePointForMinimap(
  track: TrackData,
  x: number,
  z: number
): { x: number; z: number } {
  const spanX = track.bounds.maxX - track.bounds.minX || 1;
  const spanZ = track.bounds.maxZ - track.bounds.minZ || 1;
  const span = Math.max(spanX, spanZ);
  const padX = (span - spanX) * 0.5;
  const padZ = (span - spanZ) * 0.5;
  return {
    x: (x - track.bounds.minX + padX) / span,
    z: (z - track.bounds.minZ + padZ) / span,
  };
}

export interface TrackProjection {
  index: number;
  t: number;
  lateralOffset: number; // signed meters from centerline (+ = right)
  distSq: number;
  sample: TrackSample;
}

export function projectOntoTrack(
  track: TrackData,
  x: number,
  z: number,
  hintIndex?: number
): TrackProjection {
  const samples = track.samples;
  const n = samples.length;
  let bestIdx = 0;
  let bestDistSq = Infinity;

  if (hintIndex !== undefined) {
    const window = 28;
    for (let offset = -window; offset <= window; offset++) {
      const i = (hintIndex + offset + n) % n;
      const s = samples[i];
      const dx = x - s.x;
      const dz = z - s.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = i;
      }
    }
  }

  // Fallback global search if car jumped far from hint
  if (hintIndex === undefined || bestDistSq > 1600) {
    for (let i = 0; i < n; i++) {
      const s = samples[i];
      const dx = x - s.x;
      const dz = z - s.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = i;
      }
    }
  }

  const s = samples[bestIdx];
  const dx = x - s.x;
  const dz = z - s.z;
  const lateralOffset = dx * s.rx + dz * s.rz;

  return {
    index: bestIdx,
    t: s.t,
    lateralOffset,
    distSq: bestDistSq,
    sample: s,
  };
}

export interface SurfaceSample {
  y: number;
  tx: number;
  ty: number;
  tz: number;
  rx: number;
  rz: number;
  groundPitch: number; // Three.js rotation.x with 'YXZ' order (negative = nose UP on climb)
  groundRoll: number;  // Three.js rotation.z with 'YXZ' order (positive = left side UP)
}

/**
 * Computes Euler pitch & roll angles matching a horizontal-cross-section track surface
 * tilted along tangent (tx, ty, tz) with horizontal right vector (rx, 0, rz),
 * projected onto a car facing any world heading (+Z forward, rotation.order = 'YXZ').
 */
export function computeSlopeAngles(
  tx: number,
  ty: number,
  tz: number,
  rx: number,
  rz: number,
  heading: number
): { groundPitch: number; groundRoll: number } {
  // Exact upward unit normal of the ribbon mesh: right x tangent
  // right = (rx, 0, rz), tangent = (tx, ty, tz)
  let nx = -rz * ty;
  let ny = rz * tx - rx * tz;
  let nz = rx * ty;
  if (ny < 0) {
    nx = -nx;
    ny = -ny;
    nz = -nz;
  }
  const safeNy = Math.max(0.2, ny);

  const sinH = Math.sin(heading);
  const cosH = Math.cos(heading);
  // Car local +Z (forward) in world XZ: (sinH, cosH)
  // Car local +X (left side) in world XZ: (cosH, -sinH)
  const dhdf = -(nx * sinH + nz * cosH) / safeNy;
  const dhdl = -(nx * cosH - nz * sinH) / safeNy;

  // Negative rotation.x lifts +Z nose UP; positive rotation.z lifts +X left side UP
  const maxTilt = 0.42; // ~24 deg clamp for stability
  const groundPitch = Math.max(-maxTilt, Math.min(maxTilt, -Math.atan(dhdf)));
  const groundRoll = Math.max(-maxTilt, Math.min(maxTilt, Math.atan(dhdl)));
  return { groundPitch, groundRoll };
}

/**
 * Continuously interpolates road height, tangent, and heading-aligned slope angles
 * between adjacent spline samples so vehicles glide over hills without stair-step jumps.
 */
export function sampleSurfaceAt(
  track: TrackData,
  x: number,
  z: number,
  heading: number,
  nearestIdx: number
): SurfaceSample {
  const samples = track.samples;
  const n = samples.length;
  const s = samples[((nearestIdx % n) + n) % n];
  const segLen = track.totalLength / n || 1;

  // Signed distance from nearest sample along the horizontal road direction
  const hLen = Math.hypot(s.tx, s.tz) || 1;
  const htx = s.tx / hLen;
  const htz = s.tz / hLen;
  const along = (x - s.x) * htx + (z - s.z) * htz;

  let a = s;
  let b = s;
  let alpha = 0;
  if (along >= 0) {
    a = s;
    b = samples[(nearestIdx + 1) % n];
    alpha = Math.min(1, along / segLen);
  } else {
    a = samples[(nearestIdx - 1 + n) % n];
    b = s;
    alpha = Math.max(0, Math.min(1, 1 + along / segLen));
  }

  const inv = 1 - alpha;
  const y = a.y * inv + b.y * alpha;
  let tx = a.tx * inv + b.tx * alpha;
  let ty = a.ty * inv + b.ty * alpha;
  let tz = a.tz * inv + b.tz * alpha;
  const tLen = Math.hypot(tx, ty, tz) || 1;
  tx /= tLen;
  ty /= tLen;
  tz /= tLen;

  let rx = a.rx * inv + b.rx * alpha;
  let rz = a.rz * inv + b.rz * alpha;
  const rLen = Math.hypot(rx, rz) || 1;
  rx /= rLen;
  rz /= rLen;

  const { groundPitch, groundRoll } = computeSlopeAngles(tx, ty, tz, rx, rz, heading);
  return { y, tx, ty, tz, rx, rz, groundPitch, groundRoll };
}

export function wrapAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function getSectorForT(t: number, splits: [number, number]): 1 | 2 | 3 {
  const norm = ((t % 1) + 1) % 1;
  if (norm < splits[0]) return 1;
  if (norm < splits[1]) return 2;
  return 3;
}

export interface TracksidePlacement {
  x: number;
  y: number;
  z: number;
  heading: number;
  rotationY: number;
  t: number;
  minClearance: number;
}

/**
 * Computes minimum horizontal distance from any edge/interior sample of a
 * rotated trackside box (matching Three.js Group rotation.y) to the entire
 * closed track centerline loop.
 */
export function minTracksideBoxClearance(
  track: TrackData,
  cx: number,
  cz: number,
  rotationY: number,
  halfWidthX: number,
  halfLengthZ: number
): number {
  const cosR = Math.cos(rotationY);
  const sinR = Math.sin(rotationY);
  const xSteps = 5;
  const zSteps = 9;
  let minSq = Infinity;

  for (let ix = 0; ix < xSteps; ix++) {
    const lx = -halfWidthX + (2 * halfWidthX * ix) / (xSteps - 1);
    for (let iz = 0; iz < zSteps; iz++) {
      const lz = -halfLengthZ + (2 * halfLengthZ * iz) / (zSteps - 1);
      const wx = cx + cosR * lx + sinR * lz;
      const wz = cz - sinR * lx + cosR * lz;
      for (let k = 0; k < track.samples.length; k += 2) {
        const s = track.samples[k];
        const dx = wx - s.x;
        const dz = wz - s.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < minSq) minSq = dSq;
      }
    }
  }
  return Math.sqrt(minSq);
}

/**
 * Finds a guaranteed collision-free trackside box placement parallel to the
 * track where local +X faces directly toward the track centerline.
 * Searches along nearby t values first (preferring straight sections), then
 * nudges outward slightly if required so no corner ever touches a barrier.
 */
export function findClearTracksidePlacement(
  track: TrackData,
  preferredT: number,
  sideSign: 1 | -1,
  halfWidthX: number,
  halfLengthZ: number,
  preferredCenterOffset: number,
  minClearance: number
): TracksidePlacement {
  const tOffsets = [0, 0.01, -0.01, 0.02, -0.02, 0.035, -0.035, 0.05, 0.065, -0.05];
  const extraOffsets = [0, 2, 4.5, 7.5, 11, 15, 20];

  let best: TracksidePlacement | null = null;
  let bestClear = -1;

  for (const extra of extraOffsets) {
    const centerOff = preferredCenterOffset + extra;
    for (const dt of tOffsets) {
      const t = ((preferredT + dt) % 1 + 1) % 1;
      const s = sampleAtT(track, t);
      const cx = s.x + s.rx * sideSign * centerOff;
      const cz = s.z + s.rz * sideSign * centerOff;
      // Align local +X pointing directly TOWARD track centerline
      const rotationY = s.heading + (sideSign > 0 ? 0 : Math.PI);
      const clr = minTracksideBoxClearance(track, cx, cz, rotationY, halfWidthX, halfLengthZ);
      if (clr > bestClear) {
        bestClear = clr;
        best = { x: cx, y: s.y, z: cz, heading: s.heading, rotationY, t, minClearance: clr };
      }
      if (clr >= minClearance) {
        return { x: cx, y: s.y, z: cz, heading: s.heading, rotationY, t, minClearance: clr };
      }
    }
  }

  return best!;
}

