import * as THREE from 'three';
import { COMPOUND_META, TeamLivery, TireCompound } from './types';
import {
  createBrakeRotorTexture,
  createBrushedMetalTexture,
  createCarbonBumpTexture,
  createCoolingLouverTexture,
} from './textures';
import {
  getLiveryTextureBundle,
  LiveryTextureBundle,
} from './liveryTextures';
import { createCarbonNormalMap } from './pbrMaterials';

export interface CarMeshRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  frontWheels: THREE.Group[];
  allWheelRolls: THREE.Mesh[];
  drsFlap: THREE.Group;
  rainLightMat: THREE.MeshStandardMaterial;
  compoundMat: THREE.MeshStandardMaterial;
  exhaustGlowMat: THREE.MeshBasicMaterial;
  exhaustFlameGroup: THREE.Group;
  exhaustHeatMat: THREE.MeshBasicMaterial;
  shadowMesh: THREE.Mesh;
  shadowMat: THREE.MeshBasicMaterial;
  secondaryShadowMesh: THREE.Mesh;
  secondaryShadowMat: THREE.MeshBasicMaterial;
  steeringWheelGroup?: THREE.Group;
  shiftLedMats?: THREE.MeshBasicMaterial[];
  brakeGlowMat?: THREE.MeshStandardMaterial;
  headlightBeam?: THREE.Mesh;
  dispose: () => void;
}

export interface SharedCarAssets {
  carbonMat: THREE.MeshStandardMaterial;
  rubberMat: THREE.MeshStandardMaterial;
  titaniumMat: THREE.MeshStandardMaterial;
  chromeMat: THREE.MeshStandardMaterial;
  brakeMat: THREE.MeshStandardMaterial;
  brakeRotorMat: THREE.MeshStandardMaterial;
  rimMat: THREE.MeshStandardMaterial;
  darkIntakeMat: THREE.MeshStandardMaterial;
  tcamYellowMat: THREE.MeshStandardMaterial;
  shadowMat: THREE.MeshBasicMaterial;
  carbonTex: THREE.CanvasTexture;
  carbonBumpTex: THREE.CanvasTexture;
  carbonNormalTex: THREE.DataTexture;
  brushedMetalTex: THREE.CanvasTexture;
  brakeRotorTex: THREE.CanvasTexture;
  wheelFrontGeo: THREE.LatheGeometry;
  wheelRearGeo: THREE.LatheGeometry;
  rimFrontGeo: THREE.CylinderGeometry;
  rimRearGeo: THREE.CylinderGeometry;
  wheelCoverGeo: THREE.CircleGeometry;
  brakeRotorGeo: THREE.CircleGeometry;
  stripeFrontGeo: THREE.TorusGeometry;
  stripeRearGeo: THREE.TorusGeometry;
  nutGeo: THREE.CylinderGeometry;
  nutCollarGeo: THREE.CylinderGeometry;
  shadowPlaneGeo: THREE.PlaneGeometry;
  liveryTexCache?: Map<string, LiveryTextureBundle>;
  maxAnisotropy?: number;
}

export function createSharedCarAssets(
  carbonTex: THREE.CanvasTexture,
  shadowTex: THREE.CanvasTexture,
  wheelRimTex: THREE.CanvasTexture
): SharedCarAssets {
  const aniso = Math.max(4, carbonTex.anisotropy || 4);
  const carbonBumpTex = createCarbonBumpTexture(aniso);
  const carbonNormalTex = createCarbonNormalMap(aniso);
  const brushedMetalTex = createBrushedMetalTexture(aniso);
  const brakeRotorTex = createBrakeRotorTexture(aniso);

  // Sculpted 18-inch modern F1 low-profile slick tire with curved sidewall bulge & rounded shoulders
  const createTireLathe = (outerR: number, innerR: number, width: number) => {
    const hw = width * 0.5;
    const bulge = 0.016;
    const pts = [
      new THREE.Vector2(innerR, -hw + 0.008),
      new THREE.Vector2(innerR + 0.045, -hw - bulge * 0.7),
      new THREE.Vector2(outerR - 0.075, -hw - bulge),
      new THREE.Vector2(outerR - 0.025, -hw + 0.012),
      new THREE.Vector2(outerR - 0.005, -hw + 0.042),
      new THREE.Vector2(outerR, -hw * 0.35),
      new THREE.Vector2(outerR, hw * 0.35),
      new THREE.Vector2(outerR - 0.005, hw - 0.042),
      new THREE.Vector2(outerR - 0.025, hw - 0.012),
      new THREE.Vector2(outerR - 0.075, hw + bulge),
      new THREE.Vector2(innerR + 0.045, hw + bulge * 0.7),
      new THREE.Vector2(innerR, hw - 0.008),
      new THREE.Vector2(innerR, -hw + 0.008),
    ];
    const geo = new THREE.LatheGeometry(pts, 36);
    geo.rotateZ(Math.PI / 2);
    return geo;
  };

  return {
    carbonMat: new THREE.MeshPhysicalMaterial({
      color: 0x3b424f,
      map: carbonTex,
      normalMap: carbonNormalTex,
      normalScale: new THREE.Vector2(1.35, 1.35),
      roughness: 0.34,
      metalness: 0.34,
      clearcoat: 0.84,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.35,
    }),
    rubberMat: new THREE.MeshStandardMaterial({
      color: 0x16171b,
      roughness: 0.86,
      metalness: 0.06,
    }),
    titaniumMat: new THREE.MeshStandardMaterial({
      color: 0x9aa9be,
      bumpMap: brushedMetalTex,
      bumpScale: 0.006,
      roughness: 0.22,
      metalness: 0.94,
      envMapIntensity: 1.35,
    }),
    chromeMat: new THREE.MeshStandardMaterial({
      color: 0xeef2f6,
      roughness: 0.07,
      metalness: 0.99,
    }),
    brakeMat: new THREE.MeshStandardMaterial({
      color: 0x2c3340,
      roughness: 0.32,
      metalness: 0.88,
    }),
    brakeRotorMat: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: brakeRotorTex,
      transparent: true,
      alphaTest: 0.12,
      roughness: 0.38,
      metalness: 0.76,
      side: THREE.DoubleSide,
    }),
    rimMat: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: wheelRimTex,
      roughness: 0.24,
      metalness: 0.82,
      envMapIntensity: 1.25,
    }),
    darkIntakeMat: new THREE.MeshStandardMaterial({
      color: 0x05070a,
      roughness: 0.96,
      metalness: 0.05,
    }),
    tcamYellowMat: new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.26,
      metalness: 0.18,
    }),
    shadowMat: new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    }),
    carbonTex,
    carbonBumpTex,
    carbonNormalTex,
    brushedMetalTex,
    brakeRotorTex,
    wheelFrontGeo: createTireLathe(0.355, 0.215, 0.325),
    wheelRearGeo: createTireLathe(0.36, 0.215, 0.445),
    rimFrontGeo: new THREE.CylinderGeometry(0.218, 0.218, 0.26, 20),
    rimRearGeo: new THREE.CylinderGeometry(0.218, 0.218, 0.37, 20),
    wheelCoverGeo: new THREE.CircleGeometry(0.214, 24),
    brakeRotorGeo: new THREE.CircleGeometry(0.188, 28),
    stripeFrontGeo: new THREE.TorusGeometry(0.278, 0.013, 8, 36),
    stripeRearGeo: new THREE.TorusGeometry(0.282, 0.013, 8, 36),
    nutGeo: new THREE.CylinderGeometry(0.05, 0.056, 0.045, 6),
    nutCollarGeo: new THREE.CylinderGeometry(0.068, 0.072, 0.022, 12),
    shadowPlaneGeo: new THREE.PlaneGeometry(3.45, 5.95),
    liveryTexCache: new Map<string, LiveryTextureBundle>(),
    maxAnisotropy: 8,
  };
}

interface LoftStation {
  z: number;
  xCenter?: number;
  yCenter: number;
  halfW: number;
  halfHTop: number;
  halfHBot: number;
  /** Superellipse exponent: 2 = ellipse, 3..5 = crisp aero shoulder box, 1.4 = pinched crest */
  expTop?: number;
  expBot?: number;
}

/**
 * Generates a smooth, watertight parametric lofted BufferGeometry with outward normals and clean UVs.
 * Ideal for organic wind-tunnel F1 noses, monocoques, sculpted downwash sidepods & Coke-bottle engine covers.
 */
function buildLoftedHull(stations: LoftStation[], ringSegs = 24, capEnds = true): THREE.BufferGeometry {
  const n = stations.length;
  const cols = ringSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const superPow = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e);

  for (let i = 0; i < n; i++) {
    const st = stations[i];
    const vCoord = n > 1 ? i / (n - 1) : 0;
    const cx = st.xCenter ?? 0;
    const expT = st.expTop ?? 2.0;
    const expB = st.expBot ?? 2.2;

    for (let j = 0; j < cols; j++) {
      const u = j / ringSegs;
      const theta = u * Math.PI * 2;
      const ct = Math.cos(theta);
      const stSin = Math.sin(theta);
      const isTop = stSin >= 0;
      const p = 2 / (isTop ? expT : expB);
      const rx = superPow(ct, p) * st.halfW;
      const ry = superPow(stSin, p) * (isTop ? st.halfHTop : st.halfHBot);
      positions.push(cx + rx, st.yCenter + ry, st.z);
      uvs.push(u, vCoord);
    }
  }

  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < ringSegs; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = (i + 1) * cols + j;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  if (capEnds && n >= 2) {
    const startCenterIdx = positions.length / 3;
    positions.push(stations[0].xCenter ?? 0, stations[0].yCenter, stations[0].z);
    uvs.push(0.5, 0);
    for (let j = 0; j < ringSegs; j++) {
      indices.push(startCenterIdx, j, j + 1);
    }

    const lastBase = (n - 1) * cols;
    const endCenterIdx = positions.length / 3;
    positions.push(stations[n - 1].xCenter ?? 0, stations[n - 1].yCenter, stations[n - 1].z);
    uvs.push(0.5, 1);
    for (let j = 0; j < ringSegs; j++) {
      indices.push(endCenterIdx, lastBase + j + 1, lastBase + j);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a swept multi-span curved gull-wing airfoil blade (matching Concept 1's iconic front & rear wings).
 */
function buildGullWingElement(
  halfSpan: number,
  chordCenter: number,
  chordTip: number,
  thickness: number,
  zCenter: number,
  zSweepTip: number,
  yCenter: number,
  yArchMid: number,
  yTip: number,
  aoaRad: number,
  spanSegs = 28
): THREE.BufferGeometry {
  const profilePts = [
    [0.0, 0.5],
    [0.18, 0.88],
    [0.52, 0.72],
    [0.95, 0.14],
    [1.0, 0.0],
    [0.85, -0.25],
    [0.38, -0.35],
    [0.06, -0.18],
  ];
  const pCount = profilePts.length;
  const cols = spanSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const cosA = Math.cos(aoaRad);
  const sinA = Math.sin(aoaRad);

  for (let i = 0; i < cols; i++) {
    const t = i / spanSegs;
    const s = t * 2 - 1; // -1 .. +1
    const absS = Math.abs(s);
    const x = s * halfSpan;
    const chord = chordCenter + (chordTip - chordCenter) * Math.pow(absS, 1.25);
    const zLead = zCenter + zSweepTip * Math.pow(absS, 1.55);
    // Iconic gull-wing arch: dips gently in middle under nose, arches softly across mid-span
    const yBase = yCenter + yArchMid * Math.sin(absS * Math.PI) + (yTip - yCenter) * Math.pow(absS, 1.6);

    for (let j = 0; j <= pCount; j++) {
      const [pu, pv] = profilePts[j % pCount];
      // pu: 0 (leading edge) -> 1 (trailing edge, toward -Z)
      const lz = (0.25 - pu) * chord;
      const ly = pv * thickness;
      const rz = lz * cosA - ly * sinA;
      const ry = lz * sinA + ly * cosA;
      positions.push(x, yBase + ry, zLead + rz);
      uvs.push(t, j / pCount);
    }
  }

  const stride = pCount + 1;
  for (let i = 0; i < spanSegs; i++) {
    for (let j = 0; j < pCount; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = (i + 1) * stride + j;
      const d = c + 1;
      // Right-handed CCW outward winding so top/leading airfoil faces render solid
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  // Cap left & right wingtips for watertight shaded blades
  const capTip = (colIdx: number, flip: boolean) => {
    const base = colIdx * stride;
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (let j = 0; j < pCount; j++) {
      cx += positions[(base + j) * 3];
      cy += positions[(base + j) * 3 + 1];
      cz += positions[(base + j) * 3 + 2];
    }
    const centerIdx = positions.length / 3;
    positions.push(cx / pCount, cy / pCount, cz / pCount);
    uvs.push(colIdx === 0 ? 0 : 1, 0.5);
    for (let j = 0; j < pCount; j++) {
      const p0 = base + j;
      const p1 = base + ((j + 1) % pCount);
      if (flip) {
        indices.push(centerIdx, p1, p0);
      } else {
        indices.push(centerIdx, p0, p1);
      }
    }
  };
  capTip(0, false);
  capTip(spanSegs, true);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Computes cumulative arc lengths along a superellipse curve slice so UVs map proportionally
 * to real-world surface distance rather than raw angle or uneven station spacing.
 */
function computeSideArcFractions(
  st: LoftStation,
  thetaBot: number,
  thetaTop: number,
  arcSegs: number,
  side: 1 | -1
): { fracs: number[]; total: number; pts: Array<[number, number, number, number]> } {
  const superPow = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e);
  const expT = st.expTop ?? 2.6;
  const expB = st.expBot ?? 2.8;
  const pts: Array<[number, number, number, number]> = [];
  const cum: number[] = [0];
  let total = 0;

  for (let j = 0; j <= arcSegs; j++) {
    const t = j / arcSegs;
    const localTheta = thetaBot + (thetaTop - thetaBot) * t;
    const theta = side > 0 ? localTheta : Math.PI - localTheta;
    const ct = Math.cos(theta);
    const stSin = Math.sin(theta);
    const isTop = stSin >= 0;
    const p = 2 / (isTop ? expT : expB);
    const rx = superPow(ct, p) * st.halfW;
    const ry = superPow(stSin, p) * (isTop ? st.halfHTop : st.halfHBot);
    const nx = rx / Math.max(0.01, st.halfW);
    const ny = ry / Math.max(0.01, isTop ? st.halfHTop : st.halfHBot);
    const nLen = Math.hypot(nx, ny) || 1;
    pts.push([rx, ry, nx / nLen, ny / nLen]);
    if (j > 0) {
      total += Math.hypot(rx - pts[j - 1][0], ry - pts[j - 1][1]);
      cum.push(total);
    }
  }
  const safeTotal = total || 1;
  return { fracs: cum.map((d) => d / safeTotal), total: safeTotal, pts };
}

/**
 * Generates a curved UV-mapped livery shell derived directly from the exact LoftStations
 * using physical Z distance and superellipse arc-length UVs so logos never pinch or warp.
 */
function buildSidepodLiveryShell(
  stations: LoftStation[],
  side: 1 | -1,
  arcSegs = 18,
  radialOffset = 0.0055
): THREE.BufferGeometry {
  const n = stations.length;
  const cols = arcSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Arc sweeps smoothly from lower floor skirt (-0.38*PI) up around cheek (0) to upper shoulder (+0.44*PI)
  const thetaBot = -Math.PI * 0.38;
  const thetaTop = Math.PI * 0.44;
  const zFront = stations[0].z;
  const zSpan = Math.max(0.001, zFront - stations[n - 1].z);

  for (let i = 0; i < n; i++) {
    const st = stations[i];
    const tZ = (zFront - st.z) / zSpan; // Physical 0 = front .. 1 = rear
    const u = side > 0 ? tZ : 1 - tZ;
    const cx = st.xCenter ?? 0;
    const { fracs, pts } = computeSideArcFractions(st, thetaBot, thetaTop, arcSegs, side);

    for (let j = 0; j < cols; j++) {
      const [rx, ry, nx, ny] = pts[j];
      positions.push(
        cx + rx + nx * radialOffset,
        st.yCenter + ry + ny * (radialOffset * 0.7),
        st.z
      );
      uvs.push(u, fracs[j]);
    }
  }

  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < arcSegs; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = (i + 1) * cols + j;
      const d = c + 1;
      if (side > 0) {
        indices.push(a, c, b);
        indices.push(b, c, d);
      } else {
        indices.push(a, b, c);
        indices.push(b, d, c);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a curved UV-mapped top/nose wrap conforming directly to the lofted monocoque nose stations,
 * parameterized by physical Z and cross-section arc length.
 * u = 0 (-X left) .. 1 (+X right), v = 0 (cockpit rear) .. 1 (nose tip).
 */
function buildUpperHullWrapShell(
  stations: LoftStation[],
  arcSegs = 20,
  radialOffset = 0.006
): THREE.BufferGeometry {
  const n = stations.length;
  const cols = arcSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const superPow = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e);
  const zFront = stations[0].z;
  const zRear = stations[n - 1].z;
  const zSpan = Math.max(0.001, zFront - zRear);

  // Sweep from left cheek (theta = PI * 0.96) over top crest (PI * 0.5) to right cheek (PI * 0.04)
  for (let i = 0; i < n; i++) {
    const st = stations[i];
    const vCoord = (st.z - zRear) / zSpan; // Physical: nose tip -> v=1 (canvas top), rear -> v=0
    const cx = st.xCenter ?? 0;
    const expT = st.expTop ?? 2.5;
    const p = 2 / expT;

    const pts: Array<[number, number, number, number]> = [];
    const cum: number[] = [0];
    let total = 0;
    for (let j = 0; j < cols; j++) {
      const t = j / arcSegs;
      const theta = Math.PI * (0.96 - t * 0.92);
      const ct = Math.cos(theta);
      const stSin = Math.sin(theta);
      const rx = superPow(ct, p) * st.halfW;
      const ry = superPow(stSin, p) * st.halfHTop;
      const nx = rx / Math.max(0.01, st.halfW);
      const ny = ry / Math.max(0.01, st.halfHTop);
      const nLen = Math.hypot(nx, ny) || 1;
      pts.push([rx, ry, nx / nLen, ny / nLen]);
      if (j > 0) {
        total += Math.hypot(rx - pts[j - 1][0], ry - pts[j - 1][1]);
        cum.push(total);
      }
    }
    const safeTotal = total || 1;

    for (let j = 0; j < cols; j++) {
      const [rx, ry, nx, ny] = pts[j];
      positions.push(
        cx + rx + nx * radialOffset,
        st.yCenter + ry + ny * radialOffset,
        st.z
      );
      uvs.push(cum[j] / safeTotal, vCoord);
    }
  }

  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < arcSegs; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = (i + 1) * cols + j;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Linearly interpolates a loft cross-section at any longitudinal Z coordinate. */
function sampleLoftStationAtZ(stations: LoftStation[], z: number): LoftStation {
  if (z >= stations[0].z) return stations[0];
  const last = stations[stations.length - 1];
  if (z <= last.z) return last;
  for (let i = 0; i < stations.length - 1; i++) {
    const a = stations[i];
    const b = stations[i + 1];
    if (z <= a.z && z >= b.z) {
      const t = (a.z - z) / Math.max(0.0001, a.z - b.z);
      const lerp = (va: number, vb: number) => va + (vb - va) * t;
      return {
        z,
        xCenter: lerp(a.xCenter ?? 0, b.xCenter ?? 0),
        yCenter: lerp(a.yCenter, b.yCenter),
        halfW: lerp(a.halfW, b.halfW),
        halfHTop: lerp(a.halfHTop, b.halfHTop),
        halfHBot: lerp(a.halfHBot, b.halfHBot),
        expTop: lerp(a.expTop ?? 2.4, b.expTop ?? 2.4),
        expBot: lerp(a.expBot ?? 2.6, b.expBot ?? 2.6),
      };
    }
  }
  return last;
}

/**
 * Generates a curved racing-number patch that hugs the exact nose cone superellipse surface
 * with constant physical arc width so the hood number never floats, clips, or stretches.
 */
function buildNoseNumberPatch(
  stations: LoftStation[],
  zFront = 1.69,
  zRear = 1.43,
  halfArcWidth = 0.132,
  radialOffset = 0.0085,
  zSegs = 10,
  xSegs = 14
): THREE.BufferGeometry {
  const superPow = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e);
  const cols = xSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= zSegs; i++) {
    const vz = i / zSegs; // 0 = front (canvas top -> v=1), 1 = rear (canvas bottom -> v=0)
    const z = zFront + (zRear - zFront) * vz;
    const st = sampleLoftStationAtZ(stations, z);
    const p = 2 / (st.expTop ?? 2.5);

    // Dense LUT across the upper half-crest to map exact physical arc distance from centerline
    const lutSegs = 48;
    const lutX: number[] = [];
    const lutY: number[] = [];
    const lutS: number[] = [0];
    let sTotal = 0;
    for (let k = 0; k <= lutSegs; k++) {
      const th = Math.PI * 0.5 - (k / lutSegs) * (Math.PI * 0.46); // top (0) -> right cheek
      const rx = superPow(Math.cos(th), p) * st.halfW;
      const ry = superPow(Math.sin(th), p) * st.halfHTop;
      lutX.push(rx);
      lutY.push(ry);
      if (k > 0) {
        sTotal += Math.hypot(rx - lutX[k - 1], ry - lutY[k - 1]);
        lutS.push(sTotal);
      }
    }

    const evalAtSignedArc = (sSigned: number): [number, number] => {
      const sign = sSigned < 0 ? -1 : 1;
      const target = Math.min(Math.abs(sSigned), sTotal);
      for (let k = 0; k < lutSegs; k++) {
        if (target >= lutS[k] && target <= lutS[k + 1]) {
          const frac = (target - lutS[k]) / Math.max(0.00001, lutS[k + 1] - lutS[k]);
          return [
            sign * (lutX[k] + (lutX[k + 1] - lutX[k]) * frac),
            lutY[k] + (lutY[k + 1] - lutY[k]) * frac,
          ];
        }
      }
      return [sign * lutX[lutSegs], lutY[lutSegs]];
    };

    for (let j = 0; j < cols; j++) {
      const u = j / xSegs; // 0 = left (-X), 1 = right (+X)
      const sSigned = (u * 2 - 1) * halfArcWidth;
      const [rx, ry] = evalAtSignedArc(sSigned);
      const nx = rx / Math.max(0.01, st.halfW);
      const ny = ry / Math.max(0.01, st.halfHTop);
      const nLen = Math.hypot(nx, ny) || 1;
      positions.push(
        (st.xCenter ?? 0) + rx + (nx / nLen) * radialOffset,
        st.yCenter + ry + (ny / nLen) * radialOffset,
        z
      );
      uvs.push(u, vz);
    }
  }

  for (let i = 0; i < zSegs; i++) {
    for (let j = 0; j < xSegs; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = (i + 1) * cols + j;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function getFinishEnvIntensity(finish: TeamLivery['paintFinish']): number {
  switch (finish) {
    case 'matte':
      return 0.72;
    case 'satin':
      return 1.15;
    case 'metallic':
      return 1.72;
    case 'gloss':
      return 1.85;
    default:
      return 1.35;
  }
}

export function buildF1CarMesh(
  team: TeamLivery,
  compound: TireCompound,
  assets: SharedCarAssets,
  castShadow: boolean,
  usePhysicalMaterials = true
): CarMeshRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const trackD = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };
  const makeCarMat = (opts: THREE.MeshPhysicalMaterialParameters): THREE.MeshStandardMaterial => {
    if (usePhysicalMaterials) {
      return trackD(new THREE.MeshPhysicalMaterial(opts));
    }
    const { clearcoat: _cc, clearcoatRoughness: _ccr, ...stdOpts } = opts;
    return trackD(new THREE.MeshStandardMaterial(stdOpts));
  };

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const ownsTexBundle = !assets.liveryTexCache;
  const tempCache = assets.liveryTexCache ?? new Map<string, LiveryTextureBundle>();
  const texBundle = getLiveryTextureBundle(team, tempCache, assets.maxAnisotropy ?? 8);
  if (ownsTexBundle) {
    disposables.push(texBundle);
  }
  const louverTex = trackD(createCoolingLouverTexture());

  const isCadillac = team.id === 'cadillac';
  const isFerrari = team.id === 'rosso';
  const isAlpine = team.id === 'alpine';
  const isRedBull = team.id === 'bull';
  const isMercedes = team.id === 'silver';
  const isMcLaren = team.id === 'papaya';
  const airboxStyle = team.airboxStyle ?? (team.airboxBrand === 'duracell' ? 'duracell' : 'standard');
  const rwAccentHex = team.rearWingAccent ?? team.accent;
  const isMattePaint = team.paintFinish === 'matte';
  const paintClearcoat =
    team.clearcoat ?? (isMattePaint ? 0.16 : team.paintFinish === 'satin' ? 0.62 : 1.0);
  const paintClearcoatRough =
    team.clearcoatRoughness ?? (isMattePaint ? 0.42 : team.paintFinish === 'satin' ? 0.16 : 0.02);
  const paintMetallic = isMattePaint ? Math.max(0.24, team.metallic) : Math.max(0.46, team.metallic);
  const paintRoughness = isMattePaint ? Math.max(0.38, team.roughness) : Math.min(0.24, team.roughness);
  const paintEnvIntensity = isMattePaint
    ? Math.max(0.95, getFinishEnvIntensity(team.paintFinish))
    : Math.max(1.42, getFinishEnvIntensity(team.paintFinish));

  const paintMat = makeCarMat({
    color: new THREE.Color(team.primary),
    roughness: paintRoughness,
    metalness: paintMetallic,
    clearcoat: isMattePaint ? paintClearcoat : Math.max(0.95, paintClearcoat),
    clearcoatRoughness: isMattePaint ? paintClearcoatRough : Math.min(0.04, paintClearcoatRough),
    envMapIntensity: paintEnvIntensity,
  });

  // Split black/white hull material for Cadillac MAC-26
  const leftHullMat = isCadillac
    ? makeCarMat({
        color: new THREE.Color(team.secondary),
        roughness: 0.26,
        metalness: 0.36,
        clearcoat: 0.72,
        clearcoatRoughness: 0.12,
        envMapIntensity: 1.05,
      })
    : paintMat;

  // Nose wrap uses per-pixel roughnessMap (roughness=1.0 multiplies the map values directly!)
  const noseWrapMat = makeCarMat({
    color: 0xffffff,
    map: texBundle.noseMap,
    roughness: 1.0,
    roughnessMap: texBundle.noseRoughMap,
    metalness: isCadillac ? 0.35 : team.metallic * 0.78,
    clearcoat: paintClearcoat,
    clearcoatRoughness: paintClearcoatRough,
    envMapIntensity: paintEnvIntensity,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const sidepodMatRight = makeCarMat({
    color: 0xffffff,
    map: texBundle.sidepodRight,
    roughness: 1.0,
    roughnessMap: texBundle.sidepodRoughRight,
    metalness: team.metallic * 0.75,
    clearcoat: paintClearcoat * 0.96,
    clearcoatRoughness: paintClearcoatRough,
    envMapIntensity: paintEnvIntensity,
    side: THREE.FrontSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const sidepodMatLeft = makeCarMat({
    color: 0xffffff,
    map: texBundle.sidepodLeft,
    roughness: 1.0,
    roughnessMap: texBundle.sidepodRoughLeft,
    metalness: team.metallic * 0.75,
    clearcoat: paintClearcoat * 0.96,
    clearcoatRoughness: paintClearcoatRough,
    envMapIntensity: paintEnvIntensity,
    side: THREE.FrontSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const engineCoverMatRight = makeCarMat({
    color: 0xffffff,
    map: texBundle.engineRight,
    roughness: Math.max(0.14, team.roughness),
    metalness: team.metallic * 0.68,
    clearcoat: paintClearcoat,
    clearcoatRoughness: paintClearcoatRough,
    envMapIntensity: paintEnvIntensity,
    side: THREE.FrontSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const engineCoverMatLeft = makeCarMat({
    color: 0xffffff,
    map: texBundle.engineLeft,
    roughness: Math.max(0.14, team.roughness),
    metalness: team.metallic * 0.68,
    clearcoat: paintClearcoat,
    clearcoatRoughness: paintClearcoatRough,
    envMapIntensity: paintEnvIntensity,
    side: THREE.FrontSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const finNumMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: texBundle.finNumber,
      roughness: Math.max(0.2, team.roughness * 0.85),
      metalness: team.metallic * 0.45,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );

  const rwFlapDecalMat = makeCarMat({
    color: 0xffffff,
    map: texBundle.rearWingFlap,
    roughness: Math.max(0.18, team.roughness * 0.85),
    metalness: team.metallic * 0.4,
    clearcoat: Math.min(0.85, paintClearcoat + 0.1),
    clearcoatRoughness: paintClearcoatRough,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const rwEpMatRight = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: texBundle.rearWingEndplateRight,
      roughness: Math.max(0.22, team.roughness * 0.9),
      metalness: team.metallic * 0.35,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );

  const rwEpMatLeft = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: texBundle.rearWingEndplateLeft,
      roughness: Math.max(0.22, team.roughness * 0.9),
      metalness: team.metallic * 0.35,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );

  const louverMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: louverTex,
      roughness: 0.52,
      metalness: 0.34,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );

  const secondaryMat = makeCarMat({
    color: new THREE.Color(team.secondary),
    roughness: Math.max(0.18, team.roughness * 0.95),
    metalness: Math.min(0.65, team.metallic * 0.8 + 0.08),
    clearcoat: Math.max(0.12, paintClearcoat * 0.72),
    clearcoatRoughness: paintClearcoatRough,
  });

  const accentMat = makeCarMat({
    color: new THREE.Color(team.accent),
    roughness: Math.max(0.16, team.roughness * 0.7),
    metalness: 0.32,
    clearcoat: Math.max(0.35, paintClearcoat * 0.88),
    clearcoatRoughness: Math.max(0.06, paintClearcoatRough * 0.7),
  });

  const rearWingAccentMat = makeCarMat({
    color: new THREE.Color(rwAccentHex),
    roughness: 0.2,
    metalness: 0.32,
    clearcoat: 0.88,
    clearcoatRoughness: 0.07,
  });

  const wingBaseColor = new THREE.Color(team.wing);
  const wingLum = wingBaseColor.r * 0.299 + wingBaseColor.g * 0.587 + wingBaseColor.b * 0.114;
  if (wingLum < 0.14) {
    wingBaseColor.set('#3f4654');
  }
  const wingMat = makeCarMat({
    color: wingBaseColor,
    map: assets.carbonTex,
    normalMap: assets.carbonNormalTex,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughness: 0.3,
    metalness: 0.36,
    clearcoat: 0.82,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.32,
  });

  const haloMat = team.haloMetal
    ? makeCarMat({
        color: new THREE.Color(team.haloColor ?? '#e8edf2'),
        roughness: 0.05,
        metalness: 0.99,
        clearcoat: 1.0,
        clearcoatRoughness: 0.02,
        envMapIntensity: 1.5,
      })
    : team.haloColor
      ? makeCarMat({
          color: new THREE.Color(team.haloColor),
          roughness: Math.max(0.16, team.roughness),
          metalness: team.metallic * 0.75,
          clearcoat: paintClearcoat,
          clearcoatRoughness: paintClearcoatRough,
        })
      : assets.titaniumMat;

  const mirrorHousingMat = team.mirrorColor
    ? makeCarMat({
        color: new THREE.Color(team.mirrorColor),
        roughness: Math.max(0.16, team.roughness),
        metalness: team.metallic * 0.75,
        clearcoat: paintClearcoat,
        clearcoatRoughness: paintClearcoatRough,
      })
    : paintMat;

  const wheelCoverMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: texBundle.wheelCover,
      roughness: isMcLaren ? 0.14 : team.wheelCoverStyle === 'aero' ? 0.28 : 0.44,
      metalness: isMcLaren ? 0.96 : team.wheelCoverStyle === 'aero' ? 0.78 : 0.46,
    })
  );

  const spokeAlloyMat = trackD(
    new THREE.MeshStandardMaterial({
      color: isMcLaren ? 0xeef2f6 : team.wheelCoverStyle === 'dark' ? 0x64748b : 0xdbe3ec,
      roughness: isMcLaren ? 0.12 : 0.24,
      metalness: isMcLaren ? 0.98 : 0.88,
    })
  );

  const compoundMat = trackD(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(COMPOUND_META[compound].color),
      roughness: 0.42,
      metalness: 0.1,
    })
  );

  const rainLightMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0x3b0000,
      emissive: 0xff1a1a,
      emissiveIntensity: 1.5,
      roughness: 0.14,
    })
  );

  const rearLedMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0x550808,
      emissive: 0xff1a1a,
      emissiveIntensity: 2.2,
      roughness: 0.14,
    })
  );

  const ledHeadlightMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0xe0f2fe,
      emissiveIntensity: 2.2,
      roughness: 0.08,
      metalness: 0.15,
    })
  );

  const w17TealGlowMat = isMercedes
    ? trackD(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(team.accent),
          emissive: new THREE.Color(team.accent),
          emissiveIntensity: 0.9,
          roughness: 0.18,
          metalness: 0.35,
        })
      )
    : null;

  const helmetMat = makeCarMat({
    color: new THREE.Color(team.helmet),
    roughness: 0.1,
    metalness: 0.3,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
  });

  const visorMat = makeCarMat({
    color: new THREE.Color(team.visor),
    roughness: 0.04,
    metalness: 0.96,
    clearcoat: 1.0,
  });

  const numMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: texBundle.noseNumber,
      transparent: true,
      alphaTest: 0.02,
      depthWrite: false,
      roughness: Math.max(0.18, team.roughness * 0.85),
      metalness: team.metallic * 0.25,
      side: THREE.FrontSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );

  const caliperMat = trackD(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(team.accent),
      roughness: 0.3,
      metalness: 0.65,
    })
  );

  const darkIntakeMat = assets.darkIntakeMat;

  const setShadow = (mesh: THREE.Mesh) => {
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    return mesh;
  };

  const makeSideExtrude = (shape: THREE.Shape, width: number, bevel = 0.025, curveSegments = 20) => {
    const geo = trackD(
      new THREE.ExtrudeGeometry(shape, {
        depth: width,
        bevelEnabled: bevel > 0,
        bevelThickness: bevel,
        bevelSize: bevel * 0.65,
        bevelSegments: 3,
        curveSegments,
      })
    );
    geo.rotateY(-Math.PI / 2);
    geo.translate(width * 0.5, 0, 0);
    return geo;
  };

  const makeTopExtrude = (shape: THREE.Shape, thickness: number, bevel = 0.008) => {
    const geo = trackD(
      new THREE.ExtrudeGeometry(shape, {
        depth: thickness,
        bevelEnabled: bevel > 0,
        bevelThickness: bevel,
        bevelSize: bevel * 0.6,
        bevelSegments: 2,
        curveSegments: 18,
      })
    );
    geo.rotateX(Math.PI / 2);
    geo.translate(0, thickness, 0);
    return geo;
  };

  // =====================================================================
  // 1. SCULPTED TEARDROP GROUND-EFFECT UNDERFLOOR, VENTURI FENCES & DIFFUSER
  // =====================================================================
  const floorShape = new THREE.Shape();
  floorShape.moveTo(-0.76, 1.02);
  floorShape.quadraticCurveTo(-0.2, 1.08, 0, 1.08);
  floorShape.quadraticCurveTo(0.2, 1.08, 0.76, 1.02);
  floorShape.quadraticCurveTo(0.98, 0.92, 0.98, 0.56);
  floorShape.bezierCurveTo(1.0, -0.1, 0.98, -0.78, 0.88, -1.18);
  floorShape.quadraticCurveTo(0.74, -1.62, 0.64, -1.84);
  floorShape.lineTo(-0.64, -1.84);
  floorShape.quadraticCurveTo(-0.74, -1.62, -0.88, -1.18);
  floorShape.bezierCurveTo(-0.98, -0.78, -1.0, -0.1, -0.98, 0.56);
  floorShape.quadraticCurveTo(-0.98, 0.92, -0.76, 1.02);
  const floor = setShadow(new THREE.Mesh(makeTopExtrude(floorShape, 0.036, 0.008), assets.carbonMat));
  floor.position.set(0, 0.074, 0);
  bodyGroup.add(floor);

  for (const s of [-1, 1]) {
    // Upturned sculpted floor edge wing blade (Concept 1 accent line!)
    const edgeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.97, 0.115, 0.72),
      new THREE.Vector3(s * 0.99, 0.125, -0.12),
      new THREE.Vector3(s * 0.96, 0.135, -0.82),
      new THREE.Vector3(s * 0.86, 0.125, -1.2),
    ]);
    const edgeBlade = setShadow(
      new THREE.Mesh(
        trackD(new THREE.TubeGeometry(edgeCurve, 20, 0.017, 6, false)),
        isRedBull ? assets.carbonMat : accentMat
      )
    );
    bodyGroup.add(edgeBlade);

    // 3 sleek vertical Venturi floor inlet fences resting flush on the floor deck (y = 0.095..0.185)
    for (let k = 0; k < 3; k++) {
      const fShape = new THREE.Shape();
      const zStart = 1.0 - k * 0.03;
      const zEnd = 0.66 - k * 0.02;
      fShape.moveTo(zStart, 0.095);
      fShape.lineTo(zStart, 0.165 + k * 0.014);
      fShape.quadraticCurveTo(0.84, 0.175 + k * 0.014, zEnd, 0.125);
      fShape.lineTo(zEnd, 0.095);
      fShape.closePath();
      const fence = setShadow(
        new THREE.Mesh(
          makeSideExtrude(fShape, 0.014, 0.002, 8),
          k === 2 && !isRedBull ? accentMat : assets.carbonMat
        )
      );
      fence.position.set(s * (0.44 + k * 0.17), 0, 0);
      fence.rotation.y = s * -0.14;
      bodyGroup.add(fence);
    }

    // Rear tire-squirt curled floor vane
    const rearVane = setShadow(
      new THREE.Mesh(trackD(new THREE.BoxGeometry(0.022, 0.095, 0.36)), isRedBull ? assets.carbonMat : secondaryMat)
    );
    rearVane.position.set(s * 0.78, 0.135, -1.04);
    rearVane.rotation.y = s * 0.28;
    bodyGroup.add(rearVane);
  }

  // Sculpted tapered rear diffuser tunnel + 4 dark carbon vertical aero strakes
  const diff = setShadow(new THREE.Mesh(trackD(new THREE.BoxGeometry(1.16, 0.25, 0.56)), assets.carbonMat));
  diff.position.set(0, 0.19, -1.82);
  diff.rotation.x = 0.3;
  bodyGroup.add(diff);

  const diffLip = new THREE.Mesh(
    trackD(new THREE.BoxGeometry(1.18, 0.018, 0.045)),
    isMercedes ? assets.carbonMat : rearWingAccentMat
  );
  diffLip.position.set(0, 0.295, -2.04);
  bodyGroup.add(diffLip);

  const strakeGeo = trackD(new THREE.BoxGeometry(0.018, 0.185, 0.4));
  const strakeBoltGeo = trackD(new THREE.CylinderGeometry(0.008, 0.008, 0.022, 6));
  for (const xPos of [-0.42, -0.15, 0.15, 0.42]) {
    const st = new THREE.Mesh(strakeGeo, assets.carbonMat);
    st.position.set(xPos, 0.185, -1.96);
    bodyGroup.add(st);
    const rivet = new THREE.Mesh(strakeBoltGeo, assets.titaniumMat);
    rivet.rotation.x = Math.PI / 2;
    rivet.position.set(xPos, 0.295, -2.065);
    bodyGroup.add(rivet);
  }

  // Brushed titanium underfloor plank skid-block wear plate & outer edge fasteners
  const skidBlock = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.32, 0.014, 2.35)), assets.titaniumMat);
  skidBlock.position.set(0, 0.068, -0.35);
  bodyGroup.add(skidBlock);
  const skidBoltGeo = trackD(new THREE.CylinderGeometry(0.011, 0.011, 0.016, 6));
  for (const zBolt of [0.65, 0.12, -0.45, -1.05]) {
    for (const s of [-1, 1]) {
      const bolt = new THREE.Mesh(skidBoltGeo, assets.chromeMat);
      bolt.position.set(s * 0.88, 0.116, zBolt);
      bodyGroup.add(bolt);
    }
  }

  // =====================================================================
  // 2. PARAMETRIC LOFTED MONOCOQUE, SLENDER NEEDLE NOSE & COKE-BOTTLE SPINE
  //    (Directly matching Concept 1's organic sinuous fuselage!)
  // =====================================================================
  const monoStations: LoftStation[] = [
    { z: 2.52, yCenter: 0.155, halfW: 0.045, halfHTop: 0.022, halfHBot: 0.018, expTop: 2.0, expBot: 2.2 },
    { z: 2.38, yCenter: 0.195, halfW: 0.115, halfHTop: 0.058, halfHBot: 0.042, expTop: 2.2, expBot: 2.4 },
    { z: 2.02, yCenter: 0.255, halfW: 0.155, halfHTop: 0.095, halfHBot: 0.068, expTop: 2.4, expBot: 2.6 },
    { z: 1.56, yCenter: 0.315, halfW: 0.195, halfHTop: 0.135, halfHBot: 0.095, expTop: 2.5, expBot: 2.7 },
    { z: 1.12, yCenter: 0.36, halfW: 0.255, halfHTop: 0.185, halfHBot: 0.135, expTop: 2.6, expBot: 2.8 },
    { z: 0.72, yCenter: 0.37, halfW: 0.315, halfHTop: 0.215, halfHBot: 0.175, expTop: 2.7, expBot: 2.9 },
    { z: 0.22, yCenter: 0.36, halfW: 0.325, halfHTop: 0.225, halfHBot: 0.185, expTop: 2.7, expBot: 2.9 },
    { z: -0.35, yCenter: 0.345, halfW: 0.29, halfHTop: 0.23, halfHBot: 0.175, expTop: 2.5, expBot: 2.8 },
    { z: -0.95, yCenter: 0.32, halfW: 0.225, halfHTop: 0.205, halfHBot: 0.155, expTop: 2.3, expBot: 2.6 },
    { z: -1.48, yCenter: 0.295, halfW: 0.155, halfHTop: 0.145, halfHBot: 0.115, expTop: 2.1, expBot: 2.3 },
    { z: -1.86, yCenter: 0.28, halfW: 0.092, halfHTop: 0.088, halfHBot: 0.08, expTop: 2.0, expBot: 2.0 },
  ];
  const monoGeo = trackD(buildLoftedHull(monoStations, 24, true));
  bodyGroup.add(setShadow(new THREE.Mesh(monoGeo, paintMat)));

  // Cadillac MAC-26 signature half-and-half split nose band cleanly conforming to the lofted hull
  if (isCadillac) {
    const cadSplitStations: LoftStation[] = [
      { z: 2.48, xCenter: -0.024, yCenter: 0.16, halfW: 0.026, halfHTop: 0.026, halfHBot: 0.022, expTop: 2.0, expBot: 2.0 },
      { z: 2.02, xCenter: -0.08, yCenter: 0.258, halfW: 0.082, halfHTop: 0.099, halfHBot: 0.072, expTop: 2.4, expBot: 2.6 },
      { z: 1.56, xCenter: -0.1, yCenter: 0.318, halfW: 0.102, halfHTop: 0.14, halfHBot: 0.099, expTop: 2.5, expBot: 2.7 },
      { z: 1.12, xCenter: -0.13, yCenter: 0.362, halfW: 0.132, halfHTop: 0.19, halfHBot: 0.14, expTop: 2.6, expBot: 2.8 },
      { z: 0.72, xCenter: -0.16, yCenter: 0.372, halfW: 0.162, halfHTop: 0.22, halfHBot: 0.18, expTop: 2.7, expBot: 2.9 },
      { z: 0.22, xCenter: -0.165, yCenter: 0.362, halfW: 0.168, halfHTop: 0.23, halfHBot: 0.19, expTop: 2.7, expBot: 2.9 },
      { z: -0.35, xCenter: -0.148, yCenter: 0.347, halfW: 0.15, halfHTop: 0.235, halfHBot: 0.18, expTop: 2.5, expBot: 2.8 },
      { z: -0.95, xCenter: -0.115, yCenter: 0.322, halfW: 0.116, halfHTop: 0.21, halfHBot: 0.16, expTop: 2.3, expBot: 2.6 },
    ];
    bodyGroup.add(setShadow(new THREE.Mesh(trackD(buildLoftedHull(cadSplitStations, 20, true)), leftHullMat)));
  }

  // Conforming UV-mapped upper nose & monocoque wrap (replaces flat box stripe for all 12 teams!)
  const noseWrapStations = monoStations.slice(0, 7);
  const noseWrapGeo = trackD(buildUpperHullWrapShell(noseWrapStations, 20, 0.006));
  bodyGroup.add(setShadow(new THREE.Mesh(noseWrapGeo, noseWrapMat)));

  // Polished chrome centerline spine divider for Cadillac MAC-26
  if (isCadillac) {
    const spine = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.015, 0.014, 1.46)), assets.chromeMat);
    spine.position.set(0, 0.402, 1.68);
    spine.rotation.x = 0.228;
    bodyGroup.add(spine);
  }

  // Racing number patch contoured directly onto the curved upper nosecone (zero floating corners)
  const nosePlateGeo = trackD(buildNoseNumberPatch(noseWrapStations, 1.69, 1.43, 0.132, 0.0085, 10, 14));
  const nosePlate = new THREE.Mesh(nosePlateGeo, numMat);
  bodyGroup.add(nosePlate);

  // Micro pitot aero sensor mast + twin nose camera pods
  const pitot = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.012, 0.095, 0.016)), assets.chromeMat);
  pitot.position.set(0, 0.575, 0.82);
  bodyGroup.add(pitot);

  for (const s of [-1, 1]) {
    const camPod = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.11, 0.028, 0.055)), assets.carbonMat);
    camPod.position.set(s * 0.19, 0.27, 1.9);
    bodyGroup.add(camPod);
  }

  // =====================================================================
  // 3. SCULPTED MULTI-ELEMENT ACTIVE-AERO FRONT WING & CURVED ENDPLATES
  // =====================================================================
  const wingSpec = team.wingSpec ?? 'modern-2026';
  const isClassicWing = wingSpec === 'classic-2020';
  const fwSpan = isClassicWing ? 1.03 : 1.0;

  // Element 1: Broad swept gull-wing carbon mainplane dipping under the nose
  const fwMainGeo = trackD(
    buildGullWingElement(fwSpan, 0.43, 0.29, 0.022, 2.39, isClassicWing ? -0.22 : -0.35, 0.116, 0.026, 0.144, 0.055, 32)
  );
  bodyGroup.add(setShadow(new THREE.Mesh(fwMainGeo, wingMat)));

  // Element 2: Primary sculpted mid-flap cascading above mainplane
  const fwFlap1Geo = trackD(
    buildGullWingElement(fwSpan - 0.015, 0.29, 0.23, 0.019, 2.21, isClassicWing ? -0.18 : -0.30, 0.156, 0.038, 0.182, 0.15, 30)
  );
  bodyGroup.add(setShadow(new THREE.Mesh(fwFlap1Geo, isAlpine ? accentMat : paintMat)));

  // Element 3: Intermediate slot-gap flap
  const fwFlapMidGeo = trackD(
    buildGullWingElement(fwSpan - 0.025, 0.21, 0.17, 0.016, 2.08, isClassicWing ? -0.15 : -0.26, 0.194, 0.044, 0.218, 0.22, 28)
  );
  bodyGroup.add(setShadow(new THREE.Mesh(fwFlapMidGeo, isRedBull ? paintMat : isFerrari ? paintMat : secondaryMat)));

  // Element 4: Upper trailing-edge Gurney flap trim
  const fwFlap2Geo = trackD(
    buildGullWingElement(fwSpan - 0.038, 0.145, 0.125, 0.013, 1.96, isClassicWing ? -0.13 : -0.22, 0.232, 0.046, 0.254, 0.29, 28)
  );
  bodyGroup.add(setShadow(new THREE.Mesh(fwFlap2Geo, isRedBull ? wingMat : isFerrari ? secondaryMat : accentMat)));

  // Swept curved front wing endplates (flared outward active-aero profile for 2026/ground-effect; crisper vertical for 2020)
  const fwEndShape = new THREE.Shape();
  if (isClassicWing) {
    fwEndShape.moveTo(2.34, 0.108);
    fwEndShape.lineTo(2.26, 0.27);
    fwEndShape.lineTo(1.77, 0.285);
    fwEndShape.lineTo(1.74, 0.108);
  } else {
    fwEndShape.moveTo(2.28, 0.106);
    fwEndShape.quadraticCurveTo(2.24, 0.258, 2.01, 0.282);
    fwEndShape.lineTo(1.75, 0.268);
    fwEndShape.quadraticCurveTo(1.70, 0.175, 1.77, 0.106);
  }
  fwEndShape.closePath();
  const fwEndGeo = makeSideExtrude(fwEndShape, 0.022, 0.007, 18);

  for (const s of [-1, 1]) {
    const epMat = isCadillac && s < 0 ? leftHullMat : paintMat;
    const fwEndPivot = new THREE.Group();
    fwEndPivot.position.set(s * (fwSpan - 0.004), 0.19, 0);
    fwEndPivot.rotation.y = s * (isClassicWing ? -0.02 : -0.055);
    fwEndPivot.rotation.z = s * (isClassicWing ? 0.0 : -0.065);
    bodyGroup.add(fwEndPivot);

    const ep = setShadow(new THREE.Mesh(fwEndGeo, epMat));
    ep.position.set(0, -0.19, 0);
    fwEndPivot.add(ep);

    // Rolled outer footplate lip hugging lower outer edge of the endplate
    const footCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.012, -0.072, 2.25),
      new THREE.Vector3(s * 0.024, -0.075, 2.02),
      new THREE.Vector3(s * 0.028, -0.062, 1.78),
    ]);
    fwEndPivot.add(
      new THREE.Mesh(trackD(new THREE.TubeGeometry(footCurve, 14, 0.012, 6, false)), assets.carbonMat)
    );

    // Sculpted diveplane fins attached flush to outer endplate face
    const diveCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.014, 0.004, 2.13),
      new THREE.Vector3(s * 0.042, 0.020, 1.98),
      new THREE.Vector3(s * 0.026, 0.036, 1.82),
    ]);
    fwEndPivot.add(
      new THREE.Mesh(
        trackD(new THREE.TubeGeometry(diveCurve, 12, 0.011, 6, false)),
        isRedBull ? secondaryMat : accentMat
      )
    );
    if (!isClassicWing) {
      const diveUpper = new THREE.Mesh(
        trackD(new THREE.BoxGeometry(0.042, 0.01, 0.21)),
        assets.carbonMat
      );
      diveUpper.position.set(s * 0.022, 0.052, 1.95);
      diveUpper.rotation.z = s * 0.22;
      diveUpper.rotation.x = 0.14;
      fwEndPivot.add(diveUpper);
    }

    // Twin sculpted wing-to-nose mounting pylons with swept trailing edge
    const pylonShape = new THREE.Shape();
    pylonShape.moveTo(2.34, 0.12);
    pylonShape.lineTo(2.32, 0.235);
    pylonShape.lineTo(2.08, 0.25);
    pylonShape.lineTo(2.14, 0.12);
    pylonShape.closePath();
    const pylon = setShadow(new THREE.Mesh(makeSideExtrude(pylonShape, 0.02, 0.004, 8), assets.carbonMat));
    pylon.position.set(s * 0.095, 0, 0);
    bodyGroup.add(pylon);

    // Machined titanium front-wing slot-gap separators & flap adjuster stays (3 per side)
    for (const bx of [0.28, 0.54, 0.78]) {
      const adj = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.011, 0.132, 0.036)), assets.titaniumMat);
      adj.position.set(s * bx, 0.184, 2.2 - bx * 0.19);
      adj.rotation.x = 0.28;
      bodyGroup.add(adj);
    }
    const fwFastener = new THREE.Mesh(trackD(new THREE.CylinderGeometry(0.008, 0.008, 0.03, 6)), assets.chromeMat);
    fwFastener.rotation.z = Math.PI / 2;
    fwFastener.position.set(s * (fwSpan + 0.006), 0.23, 2.01);
    bodyGroup.add(fwFastener);

    // Sleek flush-mounted twin front LED headlight blade
    const ledHousing = new THREE.Mesh(
      trackD(new THREE.BoxGeometry(0.068, 0.022, 0.14)),
      assets.carbonMat
    );
    ledHousing.position.set(s * 0.21, 0.292, 1.9);
    ledHousing.rotation.y = s * -0.14;
    ledHousing.rotation.x = 0.08;
    bodyGroup.add(ledHousing);

    const ledBlade = new THREE.Mesh(
      trackD(new THREE.BoxGeometry(0.056, 0.013, 0.032)),
      ledHeadlightMat
    );
    ledBlade.position.set(s * 0.21, 0.294, 1.968);
    ledBlade.rotation.y = s * -0.14;
    ledBlade.rotation.x = 0.08;
    bodyGroup.add(ledBlade);
  }

  // Subtle soft-feathered forward LED road-beam cone (toggled on at night/dusk/wet)
  const beamCanvas = document.createElement('canvas');
  beamCanvas.width = 128;
  beamCanvas.height = 256;
  const bCtx = beamCanvas.getContext('2d')!;
  const bGrad = bCtx.createLinearGradient(0, 256, 0, 0);
  bGrad.addColorStop(0.0, 'rgba(224,242,254,0.65)');
  bGrad.addColorStop(0.28, 'rgba(224,242,254,0.34)');
  bGrad.addColorStop(0.72, 'rgba(186,230,253,0.1)');
  bGrad.addColorStop(1.0, 'rgba(186,230,253,0)');
  bCtx.fillStyle = bGrad;
  bCtx.beginPath();
  bCtx.moveTo(46, 256);
  bCtx.lineTo(82, 256);
  bCtx.lineTo(126, 0);
  bCtx.lineTo(2, 0);
  bCtx.closePath();
  bCtx.fill();
  const beamTex = trackD(new THREE.CanvasTexture(beamCanvas));
  beamTex.colorSpace = THREE.SRGBColorSpace;
  const headlightBeamGeo = trackD(new THREE.PlaneGeometry(5.6, 15.5));
  headlightBeamGeo.rotateX(-Math.PI / 2);
  headlightBeamGeo.rotateY(Math.PI);
  const headlightBeamMat = trackD(
    new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      map: beamTex,
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    })
  );
  const headlightBeam = new THREE.Mesh(headlightBeamGeo, headlightBeamMat);
  headlightBeam.name = 'ledHeadlightBeam';
  headlightBeam.position.set(0, 0.06, 9.75);
  headlightBeam.visible = false;
  root.add(headlightBeam);

  // Front over-wheel eyebrow aero deflectors, cascade fins & sculpted inner brake ducts
  for (const s of [-1, 1]) {
    const browCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.72, 0.42, 1.56),
      new THREE.Vector3(s * 0.73, 0.65, 1.38),
      new THREE.Vector3(s * 0.76, 0.56, 1.15),
    ]);
    bodyGroup.add(setShadow(new THREE.Mesh(trackD(new THREE.TubeGeometry(browCurve, 14, 0.02, 6, false)), assets.carbonMat)));

    const duct = new THREE.Mesh(trackD(new THREE.CylinderGeometry(0.145, 0.145, 0.09, 14)), assets.carbonMat);
    duct.rotation.z = Math.PI / 2;
    duct.position.set(s * 0.74, 0.355, 1.38);
    bodyGroup.add(duct);

    // Metallic brake-duct cascade aero fins
    for (let cf = 0; cf < 2; cf++) {
      const fin = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.068, 0.01, 0.12)), assets.titaniumMat);
      fin.position.set(s * 0.725, 0.305 + cf * 0.09, 1.48);
      fin.rotation.y = s * -0.18;
      bodyGroup.add(fin);
    }
  }

  // =====================================================================
  // 4. PARAMETRIC SCULPTED DOWNWASH SIDEPODS (Concept 1 Teardrop Waist!)
  // =====================================================================
  for (const s of [-1, 1]) {
    const spStations: LoftStation[] = [
      { z: 0.72, xCenter: s * 0.56, yCenter: 0.315, halfW: 0.26, halfHTop: 0.145, halfHBot: 0.19, expTop: 3.4, expBot: 3.0 },
      { z: 0.42, xCenter: s * 0.59, yCenter: 0.315, halfW: 0.33, halfHTop: 0.175, halfHBot: 0.2, expTop: 3.2, expBot: 3.4 },
      { z: -0.05, xCenter: s * 0.56, yCenter: 0.295, halfW: 0.33, halfHTop: 0.17, halfHBot: 0.185, expTop: 3.0, expBot: 3.2 },
      { z: -0.58, xCenter: s * 0.45, yCenter: 0.25, halfW: 0.265, halfHTop: 0.145, halfHBot: 0.145, expTop: 2.8, expBot: 2.8 },
      { z: -1.08, xCenter: s * 0.3, yCenter: 0.205, halfW: 0.165, halfHTop: 0.11, halfHBot: 0.105, expTop: 2.4, expBot: 2.4 },
      { z: -1.52, xCenter: s * 0.16, yCenter: 0.175, halfW: 0.085, halfHTop: 0.072, halfHBot: 0.068, expTop: 2.1, expBot: 2.1 },
    ];
    const spGeo = trackD(buildLoftedHull(spStations, 24, true));
    const spMat = isCadillac && s < 0 ? leftHullMat : paintMat;
    bodyGroup.add(setShadow(new THREE.Mesh(spGeo, spMat)));

    // Exact loft-conforming UV-mapped livery shell wrapping tightly around the sculpted sidepod flank
    const shellGeo = trackD(buildSidepodLiveryShell(spStations, s > 0 ? 1 : -1, 18, 0.0055));
    const decalMat = s > 0 ? sidepodMatRight : sidepodMatLeft;
    const decal = new THREE.Mesh(shellGeo, decalMat);
    bodyGroup.add(decal);

    // Flush recessed shark-gill cooling louvers seated directly on the broad sidepod top shoulder
    const louvers = new THREE.Mesh(trackD(new THREE.PlaneGeometry(0.145, 0.56)), louverMat);
    louvers.position.set(s * 0.54, 0.472, 0.06);
    louvers.rotation.order = 'YXZ';
    louvers.rotation.x = -Math.PI / 2 + 0.06;
    louvers.rotation.z = s * -0.06;
    bodyGroup.add(louvers);

    // Sculpted dark overbite sidepod cooling inlet + upper aero lip
    const intake = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.42, 0.145, 0.095)), darkIntakeMat);
    intake.position.set(s * 0.56, 0.32, 0.708);
    bodyGroup.add(intake);
    const intakeLip = new THREE.Mesh(
      trackD(new THREE.BoxGeometry(0.49, 0.022, 0.15)),
      isRedBull ? paintMat : secondaryMat
    );
    intakeLip.position.set(s * 0.56, 0.425, 0.715);
    bodyGroup.add(intakeLip);

    // Sleek sculpted teardrop aero wing mirrors with reflective glass & lower aero vane
    const mirrorGeo = trackD(new THREE.SphereGeometry(0.06, 12, 10));
    const mMat = isCadillac && s < 0 ? leftHullMat : mirrorHousingMat;
    const mirrorHousing = setShadow(new THREE.Mesh(mirrorGeo, mMat));
    mirrorHousing.scale.set(1.65, 0.56, 0.85);
    mirrorHousing.position.set(s * 0.58, 0.625, 0.46);
    bodyGroup.add(mirrorHousing);
    const mirrorGlass = new THREE.Mesh(
      trackD(new THREE.PlaneGeometry(0.118, 0.048)),
      assets.chromeMat
    );
    mirrorGlass.position.set(s * 0.58, 0.625, 0.408);
    mirrorGlass.rotation.y = Math.PI;
    bodyGroup.add(mirrorGlass);
    const mirrorAccent = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.15, 0.015, 0.06)), accentMat);
    mirrorAccent.position.set(s * 0.58, 0.652, 0.46);
    bodyGroup.add(mirrorAccent);
    const mirrorStalk = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.24, 0.016, 0.028)), assets.carbonMat);
    mirrorStalk.position.set(s * 0.42, 0.585, 0.46);
    bodyGroup.add(mirrorStalk);
    const mirrorOuterVane = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.018, 0.052, 0.06)), assets.carbonMat);
    mirrorOuterVane.position.set(s * 0.665, 0.605, 0.465);
    bodyGroup.add(mirrorOuterVane);
  }

  // =====================================================================
  // 5. SCULPTED FASTBACK ENGINE COVER, ROLL-HOOP AIRBOX & SHARK FIN
  // =====================================================================
  const ecStations: LoftStation[] = [
    { z: 0.08, yCenter: 0.7, halfW: 0.15, halfHTop: 0.255, halfHBot: 0.2, expTop: 1.9, expBot: 2.2 },
    { z: -0.18, yCenter: 0.66, halfW: 0.175, halfHTop: 0.28, halfHBot: 0.2, expTop: 1.8, expBot: 2.2 },
    { z: -0.68, yCenter: 0.56, halfW: 0.15, halfHTop: 0.25, halfHBot: 0.18, expTop: 1.7, expBot: 2.2 },
    { z: -1.18, yCenter: 0.45, halfW: 0.105, halfHTop: 0.18, halfHBot: 0.14, expTop: 1.6, expBot: 2.0 },
    { z: -1.62, yCenter: 0.36, halfW: 0.062, halfHTop: 0.1, halfHBot: 0.09, expTop: 1.6, expBot: 2.0 },
  ];
  const ecGeo = trackD(buildLoftedHull(ecStations, 20, true));
  bodyGroup.add(setShadow(new THREE.Mesh(ecGeo, isMercedes ? secondaryMat : paintMat)));

  // Conforming UV-mapped livery wrap shells on both engine cover flanks!
  for (const s of [-1, 1]) {
    const ecWrapGeo = trackD(buildSidepodLiveryShell(ecStations, s > 0 ? 1 : -1, 16, 0.006));
    bodyGroup.add(new THREE.Mesh(ecWrapGeo, s > 0 ? engineCoverMatRight : engineCoverMatLeft));
  }

  // Tapered dorsal shark fin + dual-sided readable driver number & code
  const finShape = new THREE.Shape();
  finShape.moveTo(-0.18, 0.93);
  finShape.lineTo(-1.46, 0.77);
  finShape.lineTo(-1.58, 0.44);
  finShape.lineTo(-0.22, 0.56);
  finShape.closePath();
  bodyGroup.add(setShadow(new THREE.Mesh(makeSideExtrude(finShape, 0.02, 0.004, 10), isRedBull ? paintMat : secondaryMat)));

  const finDecalGeo = trackD(new THREE.PlaneGeometry(0.56, 0.175));
  for (const s of [-1, 1]) {
    const finDecal = new THREE.Mesh(finDecalGeo, finNumMat);
    finDecal.position.set(s * 0.017, isMercedes ? 0.715 : 0.695, isMercedes ? -1.16 : -1.04);
    finDecal.rotation.order = 'YXZ';
    finDecal.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
    finDecal.rotation.z = 0;
    bodyGroup.add(finDecal);
  }

  // Roll-hoop airbox intake styled per 2026 constructor
  if (airboxStyle === 'duracell') {
    const blackCellMat = trackD(new THREE.MeshPhysicalMaterial({ color: 0x111318, roughness: 0.22, metalness: 0.3, clearcoat: 0.9 }));
    const copperTopMat = trackD(new THREE.MeshPhysicalMaterial({ color: 0xc87d32, roughness: 0.2, metalness: 0.9, clearcoat: 0.92 }));
    const airboxBody = new THREE.Mesh(trackD(new THREE.CylinderGeometry(0.118, 0.125, 0.22, 20)), blackCellMat);
    airboxBody.rotation.x = Math.PI / 2;
    airboxBody.position.set(0, 0.875, -0.06);
    bodyGroup.add(airboxBody);
    const copperBand = new THREE.Mesh(trackD(new THREE.CylinderGeometry(0.121, 0.121, 0.085, 20)), copperTopMat);
    copperBand.rotation.x = Math.PI / 2;
    copperBand.position.set(0, 0.875, 0.015);
    bodyGroup.add(copperBand);
  } else if (airboxStyle === 'yellow') {
    const airboxRing = new THREE.Mesh(trackD(new THREE.CylinderGeometry(0.118, 0.122, 0.16, 20)), accentMat);
    airboxRing.rotation.x = Math.PI / 2;
    airboxRing.position.set(0, 0.875, -0.02);
    bodyGroup.add(airboxRing);
    if (isRedBull) {
      const collar = new THREE.Mesh(trackD(new THREE.CylinderGeometry(0.124, 0.124, 0.032, 20)), assets.carbonMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, 0.875, -0.095);
      bodyGroup.add(collar);
    }
  } else if (airboxStyle === 'white_band') {
    const airboxRing = new THREE.Mesh(trackD(new THREE.CylinderGeometry(0.118, 0.122, 0.16, 20)), secondaryMat);
    airboxRing.rotation.x = Math.PI / 2;
    airboxRing.position.set(0, 0.875, -0.02);
    bodyGroup.add(airboxRing);
  } else if (airboxStyle === 'split') {
    const rightHalf = new THREE.Mesh(
      trackD(new THREE.CylinderGeometry(0.118, 0.12, 0.16, 16, 1, false, 0, Math.PI)),
      paintMat
    );
    rightHalf.rotation.x = Math.PI / 2;
    rightHalf.position.set(0, 0.875, -0.02);
    bodyGroup.add(rightHalf);
    const leftHalf = new THREE.Mesh(
      trackD(new THREE.CylinderGeometry(0.118, 0.12, 0.16, 16, 1, false, Math.PI, Math.PI)),
      leftHullMat
    );
    leftHalf.rotation.x = Math.PI / 2;
    leftHalf.position.set(0, 0.875, -0.02);
    bodyGroup.add(leftHalf);
  } else if (airboxStyle === 'carbon') {
    const airboxRing = new THREE.Mesh(trackD(new THREE.CylinderGeometry(0.116, 0.12, 0.15, 18)), assets.carbonMat);
    airboxRing.rotation.x = Math.PI / 2;
    airboxRing.position.set(0, 0.875, -0.02);
    bodyGroup.add(airboxRing);
  } else {
    const airboxRing = new THREE.Mesh(trackD(new THREE.CylinderGeometry(0.115, 0.118, 0.14, 18)), secondaryMat);
    airboxRing.rotation.x = Math.PI / 2;
    airboxRing.position.set(0, 0.875, -0.02);
    bodyGroup.add(airboxRing);
  }
  const airboxVoid = new THREE.Mesh(trackD(new THREE.CylinderGeometry(0.084, 0.084, 0.15, 16)), darkIntakeMat);
  airboxVoid.rotation.x = Math.PI / 2;
  airboxVoid.position.set(0, 0.875, 0.018);
  bodyGroup.add(airboxVoid);

  // Classic Yellow Broadcast T-Cam pod
  const tcamStem = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.052, 0.12, 0.13)), assets.carbonMat);
  tcamStem.position.set(0, 1.005, -0.09);
  bodyGroup.add(tcamStem);
  const tcamPod = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.32, 0.042, 0.068)), assets.tcamYellowMat);
  tcamPod.position.set(0, 1.065, -0.09);
  bodyGroup.add(tcamPod);

  // =====================================================================
  // 6. COCKPIT TUB, SCULPTED HEADREST, HALO (Chrome on Cadillac!) & HELMET
  // =====================================================================
  const cockpitWell = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.45, 0.14, 0.86)), darkIntakeMat);
  cockpitWell.position.set(0, 0.515, 0.2);
  bodyGroup.add(cockpitWell);

  // Machined cockpit safety rim collar + shoulder harnesses + interactive butterfly F1 steering wheel
  const cockpitRimGeo = trackD(new THREE.TorusGeometry(0.245, 0.015, 8, 28));
  const cockpitRim = new THREE.Mesh(cockpitRimGeo, assets.titaniumMat);
  cockpitRim.rotation.x = Math.PI / 2;
  cockpitRim.scale.set(0.95, 1.62, 1.0);
  cockpitRim.position.set(0, 0.585, 0.22);
  bodyGroup.add(cockpitRim);

  // Subtle racing harness straps flanking driver shoulders inside cockpit tub
  const harnessMat = trackD(new THREE.MeshStandardMaterial({ color: team.accent, roughness: 0.72 }));
  for (const s of [-1, 1]) {
    const strap = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.036, 0.016, 0.28)), harnessMat);
    strap.position.set(s * 0.095, 0.568, 0.09);
    strap.rotation.x = 0.24;
    bodyGroup.add(strap);
  }

  // Sculpted telemetry steering-wheel display canvas
  const dashCanvas = document.createElement('canvas');
  dashCanvas.width = 256;
  dashCanvas.height = 128;
  const dCtx = dashCanvas.getContext('2d')!;
  dCtx.fillStyle = '#070b12';
  dCtx.fillRect(0, 0, 256, 128);
  dCtx.fillStyle = '#0ea5e9';
  dCtx.fillRect(10, 10, 236, 10);
  dCtx.fillStyle = '#22c55e';
  dCtx.fillRect(10, 108, 170, 10);
  dCtx.fillStyle = '#f8fafc';
  dCtx.font = 'bold 46px monospace';
  dCtx.textAlign = 'center';
  dCtx.fillText(team.code, 128, 72);
  dCtx.fillStyle = '#facc15';
  dCtx.font = 'bold 18px monospace';
  dCtx.fillText('ERS 100%  DRS', 128, 98);
  const dashTex = trackD(new THREE.CanvasTexture(dashCanvas));
  dashTex.colorSpace = THREE.SRGBColorSpace;

  const steeringWheelGroup = new THREE.Group();
  steeringWheelGroup.position.set(0, 0.59, 0.48);
  steeringWheelGroup.rotation.x = -0.34;
  bodyGroup.add(steeringWheelGroup);

  const wheelShell = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.22, 0.118, 0.028)), assets.carbonMat);
  steeringWheelGroup.add(wheelShell);

  // Side butterfly grip handles + suede wrap rings
  for (const s of [-1, 1]) {
    const grip = new THREE.Mesh(trackD(new THREE.CylinderGeometry(0.019, 0.019, 0.125, 10)), assets.rubberMat);
    grip.position.set(s * 0.115, -0.002, -0.002);
    steeringWheelGroup.add(grip);
    const paddle = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.055, 0.024, 0.006)), assets.titaniumMat);
    paddle.position.set(s * 0.088, 0.015, 0.022);
    steeringWheelGroup.add(paddle);
  }
  // Color-coded rotary dial knobs (DIFF / ERS / BIAS / STRAT)
  const knobCols = [0xef4444, 0xfacc15, 0x38bdf8, 0x22c55e];
  const knobGeo = trackD(new THREE.CylinderGeometry(0.011, 0.011, 0.012, 8));
  knobCols.forEach((kc, idx) => {
    const knob = new THREE.Mesh(
      knobGeo,
      trackD(new THREE.MeshStandardMaterial({ color: kc, roughness: 0.35, metalness: 0.4 }))
    );
    knob.rotation.x = Math.PI / 2;
    knob.position.set(-0.072 + idx * 0.048, -0.036, -0.016);
    steeringWheelGroup.add(knob);
  });

  const wheelScreen = new THREE.Mesh(
    trackD(new THREE.PlaneGeometry(0.118, 0.058)),
    trackD(new THREE.MeshBasicMaterial({ map: dashTex }))
  );
  wheelScreen.position.set(0, 0.008, -0.016);
  wheelScreen.rotation.y = Math.PI;
  steeringWheelGroup.add(wheelScreen);

  // 7-LED individual shift light strip across upper wheel brow
  const shiftLedMats: THREE.MeshBasicMaterial[] = [];
  const ledGeo = trackD(new THREE.BoxGeometry(0.011, 0.008, 0.008));
  for (let l = 0; l < 7; l++) {
    const lMat = trackD(new THREE.MeshBasicMaterial({ color: l < 2 ? 0x22c55e : l < 5 ? 0xef4444 : 0x38bdf8 }));
    shiftLedMats.push(lMat);
    const led = new THREE.Mesh(ledGeo, lMat);
    led.position.set(-0.048 + l * 0.016, 0.048, -0.016);
    steeringWheelGroup.add(led);
  }

  const headrest = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.43, 0.115, 0.26)), isRedBull ? paintMat : secondaryMat);
  headrest.position.set(0, 0.59, -0.06);
  bodyGroup.add(headrest);

  const haloCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.265, 0.585, -0.09),
    new THREE.Vector3(-0.28, 0.73, 0.29),
    new THREE.Vector3(0, 0.755, 0.66),
    new THREE.Vector3(0.28, 0.73, 0.29),
    new THREE.Vector3(0.265, 0.585, -0.09),
  ]);
  bodyGroup.add(setShadow(new THREE.Mesh(trackD(new THREE.TubeGeometry(haloCurve, 28, 0.029, 10, false)), haloMat)));

  const haloPillar = setShadow(new THREE.Mesh(trackD(new THREE.BoxGeometry(0.036, 0.25, 0.068)), haloMat));
  haloPillar.position.set(0, 0.63, 0.68);
  haloPillar.rotation.x = -0.3;
  bodyGroup.add(haloPillar);

  const helmet = setShadow(new THREE.Mesh(trackD(new THREE.SphereGeometry(0.15, 18, 16)), helmetMat));
  helmet.scale.set(0.92, 0.96, 1.09);
  helmet.position.set(0, 0.665, 0.1);
  bodyGroup.add(helmet);

  const visor = new THREE.Mesh(
    trackD(new THREE.SphereGeometry(0.137, 16, 12, -Math.PI * 0.36, Math.PI * 0.72, Math.PI * 0.32, Math.PI * 0.28)),
    visorMat
  );
  visor.position.set(0, 0.67, 0.125);
  bodyGroup.add(visor);

  const browStrip = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.21, 0.022, 0.038)), accentMat);
  browStrip.position.set(0, 0.725, 0.225);
  bodyGroup.add(browStrip);

  // =====================================================================
  // 7. ROLLED-TIP SCULPTED DRS REAR WING, GULL BEAM WING & CURVED ENDPLATES
  // =====================================================================
  const rwMainMat = isRedBull ? wingMat : team.rearWingAccent ? rearWingAccentMat : secondaryMat;
  for (const s of [-1, 1]) {
    const pylonCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.078, 0.34, -1.78),
      new THREE.Vector3(s * 0.096, 0.64, -1.89),
      new THREE.Vector3(s * 0.105, 0.85, -1.97),
      new THREE.Vector3(s * 0.105, 0.76, -2.04),
    ]);
    bodyGroup.add(setShadow(new THREE.Mesh(trackD(new THREE.TubeGeometry(pylonCurve, 16, 0.02, 8, false)), assets.carbonMat)));
  }

  const drsPod = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.068, 0.078, 0.22)), isRedBull ? assets.carbonMat : secondaryMat);
  drsPod.position.set(0, 0.865, -2.03);
  bodyGroup.add(drsPod);

  // Articulated metallic DRS actuator pushrod & twin flap pivot hinges
  const drsRod = new THREE.Mesh(trackD(new THREE.CylinderGeometry(0.01, 0.01, 0.13, 10)), assets.chromeMat);
  drsRod.position.set(0, 0.916, -2.08);
  drsRod.rotation.x = -0.22;
  bodyGroup.add(drsRod);
  for (const s of [-1, 1]) {
    const hinge = new THREE.Mesh(trackD(new THREE.CylinderGeometry(0.016, 0.016, 0.022, 10)), assets.titaniumMat);
    hinge.rotation.z = Math.PI / 2;
    hinge.position.set(s * 0.532, 0.905, -2.09);
    bodyGroup.add(hinge);
  }

  // Deep spoon-curved mainplane (modern-2026 / ground-effect dips gracefully at center like reference rear shots)
  const rwMainGeo = trackD(
    buildGullWingElement(
      isClassicWing ? 0.548 : 0.555,
      isClassicWing ? 0.27 : 0.30,
      isClassicWing ? 0.26 : 0.23,
      0.026,
      -1.99,
      isClassicWing ? -0.02 : -0.065,
      isClassicWing ? 0.765 : 0.728,
      isClassicWing ? 0.008 : -0.032,
      isClassicWing ? 0.768 : 0.79,
      -0.17,
      26
    )
  );
  bodyGroup.add(setShadow(new THREE.Mesh(rwMainGeo, rwMainMat)));

  // Twin-element sculpted gull-wing rear beam wing flaring out cleanly to endplates
  const beamLowGeo = trackD(
    buildGullWingElement(0.515, 0.155, 0.125, 0.017, -1.94, -0.045, 0.382, 0.016, 0.425, -0.15, 22)
  );
  bodyGroup.add(setShadow(new THREE.Mesh(beamLowGeo, assets.carbonMat)));

  const beamHiGeo = trackD(
    buildGullWingElement(0.535, 0.165, 0.135, 0.017, -2.03, -0.055, 0.435, 0.022, 0.492, -0.22, 22)
  );
  bodyGroup.add(setShadow(new THREE.Mesh(beamHiGeo, isRedBull ? assets.carbonMat : rwMainMat)));

  // Hinged airfoil DRS upper flap spanning flush into both curved endplates
  const drsFlap = new THREE.Group();
  drsFlap.position.set(0, 0.905, -2.09);
  const flapGeo = trackD(
    buildGullWingElement(0.552, 0.22, 0.20, 0.02, 0.04, isClassicWing ? -0.01 : -0.028, 0.0, 0.008, 0.014, -0.08, 24)
  );
  drsFlap.add(setShadow(new THREE.Mesh(flapGeo, isMercedes || isRedBull ? wingMat : paintMat)));
  const flapAccent = new THREE.Mesh(
    trackD(new THREE.BoxGeometry(1.09, 0.014, 0.022)),
    isMercedes && w17TealGlowMat ? w17TealGlowMat : isRedBull ? secondaryMat : rearWingAccentMat
  );
  flapAccent.position.set(0, 0.109, -0.132);
  flapAccent.rotation.x = 0.14;
  drsFlap.add(flapAccent);
  const flapBanner = new THREE.Mesh(trackD(new THREE.PlaneGeometry(1.04, 0.172)), rwFlapDecalMat);
  flapBanner.position.set(0, 0.02, -0.144);
  flapBanner.rotation.set(-0.14, Math.PI, 0);
  drsFlap.add(flapBanner);
  drsFlap.rotation.x = -0.26;
  bodyGroup.add(drsFlap);

  // Continuous rolled-tip curved rear wing frame / endplates pivoted right around the wing plane (zero gap!)
  const rwEndShape = new THREE.Shape();
  if (isClassicWing) {
    rwEndShape.moveTo(-1.82, 0.99);
    rwEndShape.lineTo(-2.27, 0.99);
    rwEndShape.lineTo(-2.28, 0.44);
    rwEndShape.lineTo(-1.90, 0.44);
    rwEndShape.lineTo(-1.82, 0.56);
  } else {
    rwEndShape.moveTo(-1.84, 0.975);
    rwEndShape.quadraticCurveTo(-2.14, 1.0, -2.27, 0.89);
    rwEndShape.bezierCurveTo(-2.31, 0.72, -2.24, 0.52, -2.06, 0.44);
    rwEndShape.quadraticCurveTo(-1.88, 0.41, -1.82, 0.58);
  }
  rwEndShape.closePath();
  const rwEndGeo = makeSideExtrude(rwEndShape, 0.022, 0.008, 18);
  const rwEpDecalGeo = trackD(new THREE.PlaneGeometry(0.40, 0.40));

  for (const s of [-1, 1]) {
    const rwEpMat = isCadillac && s < 0 ? leftHullMat : wingMat;
    const rwEndPivot = new THREE.Group();
    rwEndPivot.position.set(s * 0.545, 0.72, 0);
    if (!isClassicWing) {
      rwEndPivot.rotation.z = s * -0.045;
    }
    bodyGroup.add(rwEndPivot);

    const rwEnd = setShadow(new THREE.Mesh(rwEndGeo, rwEpMat));
    rwEnd.position.set(0, -0.72, 0);
    rwEndPivot.add(rwEnd);

    // Sculpted rolled-tip continuous outer shoulder rim hugging endplate edge cleanly into upper mainplane
    if (!isClassicWing) {
      const rolledTipCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.004, -0.26, -2.05),
        new THREE.Vector3(s * 0.012, -0.04, -2.14),
        new THREE.Vector3(s * 0.014, 0.16, -2.17),
        new THREE.Vector3(s * -0.01, 0.24, -2.06),
        new THREE.Vector3(s * -0.18, 0.215, -2.02),
      ]);
      const rolledTipMat = isMercedes && w17TealGlowMat ? w17TealGlowMat : rwEpMat;
      rwEndPivot.add(
        setShadow(new THREE.Mesh(trackD(new THREE.TubeGeometry(rolledTipCurve, 22, 0.018, 8, false)), rolledTipMat))
      );

      // Diagonal aero footplate louvers attached cleanly inside lower endplate bay
      for (let li = 0; li < 3; li++) {
        const louver = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.036, 0.012, 0.14)), assets.titaniumMat);
        louver.position.set(s * -0.012, -0.22 + li * 0.046, -2.14 + li * 0.025);
        louver.rotation.x = 0.28;
        louver.rotation.z = s * -0.14;
        rwEndPivot.add(louver);
      }
    } else {
      for (let li = 0; li < 4; li++) {
        const strake = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.032, 0.01, 0.18)), assets.carbonMat);
        strake.position.set(s * 0.004, -0.26 + li * 0.04, -2.12);
        strake.rotation.x = 0.12;
        rwEndPivot.add(strake);
      }
    }

    const epDecal = new THREE.Mesh(rwEpDecalGeo, s > 0 ? rwEpMatRight : rwEpMatLeft);
    epDecal.position.set(s * 0.02, 0.0, -2.055);
    epDecal.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
    rwEndPivot.add(epDecal);

    if (isMercedes || isRedBull) {
      const epInner = new THREE.Mesh(rwEpDecalGeo, s > 0 ? rwEpMatLeft : rwEpMatRight);
      epInner.position.set(s * -0.02, 0.0, -2.055);
      epInner.rotation.y = s > 0 ? -Math.PI / 2 : Math.PI / 2;
      rwEndPivot.add(epInner);
    }

    const stripe = new THREE.Mesh(
      trackD(new THREE.BoxGeometry(0.028, 0.024, 0.34)),
      isMercedes && w17TealGlowMat ? w17TealGlowMat : isRedBull ? secondaryMat : rearWingAccentMat
    );
    stripe.position.set(s * 0.012, 0.215, -2.03);
    rwEndPivot.add(stripe);

    if (isMercedes && w17TealGlowMat) {
      const lowRail = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.03, 0.02, 0.35)), w17TealGlowMat);
      lowRail.position.set(s * 0.004, -0.25, -2.06);
      rwEndPivot.add(lowRail);
    }

    const ledStrip = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.018, 0.28, 0.022)), rearLedMat);
    ledStrip.position.set(s * 0.0, -0.04, -2.275);
    rwEndPivot.add(ledStrip);
  }

  // Sculpted twin rear coke-bottle cooling cannon fairings flanking the exhaust bay
  const cannonGeo = trackD(new THREE.CylinderGeometry(0.056, 0.088, 0.48, 14));
  cannonGeo.rotateX(Math.PI / 2);
  for (const s of [-1, 1]) {
    const cannon = setShadow(new THREE.Mesh(cannonGeo, isMercedes ? secondaryMat : assets.carbonMat));
    cannon.scale.set(1.25, 0.85, 1.0);
    cannon.position.set(s * 0.145, 0.425, -1.66);
    cannon.rotation.y = s * 0.12;
    bodyGroup.add(cannon);
  }

  // Crash structure housing, glowing rain light with dark bezel, hollow titanium exhaust & twin wastegates
  const tailHousing = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.118, 0.172, 0.095)), assets.carbonMat);
  tailHousing.position.set(0, 0.34, -2.055);
  bodyGroup.add(tailHousing);
  const rainLight = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.068, 0.118, 0.022)), rainLightMat);
  rainLight.position.set(0, 0.34, -2.104);
  bodyGroup.add(rainLight);

  // Heat-cycled burnt titanium exhaust gradient (raw alloy -> gold -> violet -> cobalt blue tip)
  const tiCanvas = document.createElement('canvas');
  tiCanvas.width = 64;
  tiCanvas.height = 128;
  const tiCtx = tiCanvas.getContext('2d')!;
  const tiGrad = tiCtx.createLinearGradient(0, 0, 0, 128);
  tiGrad.addColorStop(0.0, '#1e3a8a'); // heat-blued tip facing -Z
  tiGrad.addColorStop(0.18, '#6d28d9');
  tiGrad.addColorStop(0.36, '#b45309');
  tiGrad.addColorStop(0.55, '#d6b68a');
  tiGrad.addColorStop(1.0, '#9ca3af');
  tiCtx.fillStyle = tiGrad;
  tiCtx.fillRect(0, 0, 64, 128);
  const tiTex = trackD(new THREE.CanvasTexture(tiCanvas));
  tiTex.colorSpace = THREE.SRGBColorSpace;
  const burntTitaniumMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tiTex,
      metalness: 0.92,
      roughness: 0.24,
    })
  );

  // Main central flanged exhaust pipe + recessed soot-black inner bore
  const exhaustGeo = trackD(new THREE.CylinderGeometry(0.052, 0.056, 0.31, 18));
  exhaustGeo.rotateX(Math.PI / 2);
  const exhaust = new THREE.Mesh(exhaustGeo, burntTitaniumMat);
  exhaust.position.set(0, 0.465, -1.925);
  bodyGroup.add(exhaust);

  const exhaustRim = new THREE.Mesh(
    trackD(new THREE.TorusGeometry(0.048, 0.0085, 10, 20)),
    burntTitaniumMat
  );
  exhaustRim.position.set(0, 0.465, -2.076);
  bodyGroup.add(exhaustRim);

  const exhaustBoreGeo = trackD(new THREE.CircleGeometry(0.044, 18));
  exhaustBoreGeo.rotateY(Math.PI);
  const exhaustBore = new THREE.Mesh(exhaustBoreGeo, darkIntakeMat);
  exhaustBore.position.set(0, 0.465, -2.078);
  bodyGroup.add(exhaustBore);

  // Inner glowing molten manifold core (heats up with sustained RPM & throttle load)
  const exhaustGlowMat = trackD(
    new THREE.MeshBasicMaterial({
      color: 0xff4500,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
  );
  const exhaustCoreGeo = trackD(new THREE.CircleGeometry(0.036, 16));
  exhaustCoreGeo.rotateY(Math.PI);
  const exhaustCore = new THREE.Mesh(exhaustCoreGeo, exhaustGlowMat);
  exhaustCore.position.set(0, 0.465, -2.081);
  bodyGroup.add(exhaustCore);

  // Twin flanking wastegate exits with recessed dark bores (classic modern F1 triple-exit cluster)
  const wgGeo = trackD(new THREE.CylinderGeometry(0.022, 0.024, 0.24, 12));
  wgGeo.rotateX(Math.PI / 2);
  const wgBoreGeo = trackD(new THREE.CircleGeometry(0.017, 12));
  wgBoreGeo.rotateY(Math.PI);
  for (const s of [-1, 1]) {
    const wg = new THREE.Mesh(wgGeo, burntTitaniumMat);
    wg.position.set(s * 0.092, 0.445, -1.93);
    bodyGroup.add(wg);
    const wgBore = new THREE.Mesh(wgBoreGeo, darkIntakeMat);
    wgBore.position.set(s * 0.092, 0.445, -2.052);
    bodyGroup.add(wgBore);
  }

  // Dynamic additive afterfire flame cluster (fires realistically on upshifts, downshifts & lift-off pops!)
  const exhaustFlameGroup = new THREE.Group();
  exhaustFlameGroup.position.set(0, 0.465, -2.08);
  exhaustFlameGroup.visible = false;

  const flameOuterGeo = trackD(new THREE.ConeGeometry(0.068, 0.62, 12, 1, true));
  flameOuterGeo.rotateX(-Math.PI / 2);
  flameOuterGeo.translate(0, 0, -0.3);
  const flameOuterMat = trackD(
    new THREE.MeshBasicMaterial({
      color: 0xff6b1a,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    })
  );
  exhaustFlameGroup.add(new THREE.Mesh(flameOuterGeo, flameOuterMat));

  const flameInnerGeo = trackD(new THREE.ConeGeometry(0.036, 0.36, 10, 1, true));
  flameInnerGeo.rotateX(-Math.PI / 2);
  flameInnerGeo.translate(0, 0, -0.17);
  const flameInnerMat = trackD(
    new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    })
  );
  exhaustFlameGroup.add(new THREE.Mesh(flameInnerGeo, flameInnerMat));

  // Twin petite wastegate flame jets flanking main exhaust cone
  const wgFlameGeo = trackD(new THREE.ConeGeometry(0.022, 0.24, 8, 1, true));
  wgFlameGeo.rotateX(-Math.PI / 2);
  wgFlameGeo.translate(0, 0, -0.12);
  for (const s of [-1, 1]) {
    const wf = new THREE.Mesh(wgFlameGeo, flameOuterMat);
    wf.position.set(s * 0.092, -0.02, 0.025);
    exhaustFlameGroup.add(wf);
  }
  bodyGroup.add(exhaustFlameGroup);

  // Translucent exhaust heat-shimmer puff cone fading back from tailpipe at high load
  const heatPlumeGeo = trackD(new THREE.ConeGeometry(0.18, 1.35, 10, 1, true));
  heatPlumeGeo.rotateX(-Math.PI / 2);
  heatPlumeGeo.translate(0, 0, -0.68);
  const exhaustHeatMat = trackD(
    new THREE.MeshBasicMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const heatPlume = new THREE.Mesh(heatPlumeGeo, exhaustHeatMat);
  heatPlume.position.set(0, 0.465, -2.08);
  bodyGroup.add(heatPlume);

  // =====================================================================
  // 8. TAPERED CARBON PUSH-ROD / PULL-ROD SUSPENSION WISHBONES
  // =====================================================================
  const clevisGeo = trackD(new THREE.CylinderGeometry(0.019, 0.019, 0.032, 8));
  const addWishbone = (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number) => {
    const len = Math.hypot(x2 - x1, y2 - y1, z2 - z1);
    const mesh = setShadow(new THREE.Mesh(trackD(new THREE.BoxGeometry(0.032, 0.015, len)), assets.carbonMat));
    mesh.position.set((x1 + x2) * 0.5, (y1 + y2) * 0.5, (z1 + z2) * 0.5);
    mesh.lookAt(x2, y2, z2);
    bodyGroup.add(mesh);

    // Machined titanium inboard clevis joint collar
    const joint = new THREE.Mesh(clevisGeo, assets.titaniumMat);
    joint.position.set(x1, y1, z1);
    joint.rotation.z = Math.PI / 2;
    bodyGroup.add(joint);
  };
  for (const s of [-1, 1]) {
    addWishbone(s * 0.19, 0.425, 1.5, s * 0.85, 0.38, 1.38);
    addWishbone(s * 0.18, 0.225, 1.58, s * 0.85, 0.27, 1.38);
    addWishbone(s * 0.22, 0.225, 1.24, s * 0.85, 0.27, 1.38);
    addWishbone(s * 0.2, 0.39, 1.36, s * 0.84, 0.28, 1.38);
    addWishbone(s * 0.21, 0.39, -1.32, s * 0.82, 0.39, -1.48);
    addWishbone(s * 0.21, 0.22, -1.42, s * 0.82, 0.27, -1.48);
    addWishbone(s * 0.21, 0.22, -1.68, s * 0.82, 0.27, -1.48);
  }

  // =====================================================================
  // 9. CONCEPT 1 18-INCH WHEELS WITH 3D MULTI-SPOKE ALLOY RIMS & CALIPERS
  // =====================================================================
  const frontWheels: THREE.Group[] = [];
  const allWheelRolls: THREE.Mesh[] = [];
  const wheelDefs = [
    { x: -0.92, y: 0.355, z: 1.38, isFront: true },
    { x: 0.92, y: 0.355, z: 1.38, isFront: true },
    { x: -0.9, y: 0.36, z: -1.48, isFront: false },
    { x: 0.9, y: 0.36, z: -1.48, isFront: false },
  ];

  const brakeGlowMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xff5a1f,
      emissive: new THREE.Color(0xff4500),
      emissiveIntensity: 0.0,
      roughness: 0.4,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const brakeGlowGeo = trackD(new THREE.RingGeometry(0.085, 0.175, 24));
  const spokeGeo = trackD(new THREE.BoxGeometry(0.016, 0.013, 0.175));
  const rimLipGeo = trackD(new THREE.TorusGeometry(0.205, 0.012, 8, 28));
  const caliperGeo = trackD(new THREE.BoxGeometry(0.055, 0.09, 0.065));

  for (const wd of wheelDefs) {
    const steerPivot = new THREE.Group();
    steerPivot.position.set(wd.x, wd.y, wd.z);
    root.add(steerPivot);

    const tire = setShadow(new THREE.Mesh(wd.isFront ? assets.wheelFrontGeo : assets.wheelRearGeo, assets.rubberMat));
    steerPivot.add(tire);

    const rim = new THREE.Mesh(wd.isFront ? assets.rimFrontGeo : assets.rimRearGeo, assets.brakeMat);
    rim.rotation.z = Math.PI / 2;
    tire.add(rim);

    const outerSign = Math.sign(wd.x);
    const halfW = wd.isFront ? 0.162 : 0.222;

    // Per-team sculpted aero wheel cover (mirror chrome on McLaren MCL40, split chevron on Cadillac!)
    const cover = new THREE.Mesh(assets.wheelCoverGeo, wheelCoverMat);
    cover.rotation.y = outerSign > 0 ? Math.PI / 2 : -Math.PI / 2;
    cover.position.x = outerSign * (halfW - (isMcLaren ? 0.015 : 0.036));
    tire.add(cover);

    // Drilled & slotted carbon-ceramic brake rotor disc + dynamic heat-glow ring
    const rotor = new THREE.Mesh(assets.brakeRotorGeo, assets.brakeRotorMat);
    rotor.rotation.y = outerSign > 0 ? Math.PI / 2 : -Math.PI / 2;
    rotor.position.x = outerSign * (halfW - 0.068);
    tire.add(rotor);

    const glowRing = new THREE.Mesh(brakeGlowGeo, brakeGlowMat);
    glowRing.rotation.y = outerSign > 0 ? Math.PI / 2 : -Math.PI / 2;
    glowRing.position.x = outerSign * (halfW - 0.062);
    steerPivot.add(glowRing);

    // Subtle colored brake caliper peeking behind the spokes (static on steerPivot!)
    const caliper = new THREE.Mesh(caliperGeo, caliperMat);
    caliper.position.set(outerSign * (halfW - 0.056), 0.05, wd.isFront ? -0.09 : 0.09);
    steerPivot.add(caliper);

    // Sculpted 3D metallic outer lip ring + 10 true radial machined alloy spokes (Concept 1 look!)
    const lip = new THREE.Mesh(rimLipGeo, spokeAlloyMat);
    lip.rotation.y = Math.PI / 2;
    lip.position.x = outerSign * (halfW - 0.014);
    tire.add(lip);

    const spokeGroup = new THREE.Group();
    spokeGroup.position.x = outerSign * (halfW - 0.022);
    for (let spIdx = 0; spIdx < 10; spIdx++) {
      const a = (spIdx / 10) * Math.PI * 2;
      const spoke = new THREE.Mesh(spokeGeo, spokeAlloyMat);
      spoke.rotation.x = -a;
      spoke.position.set(0, Math.sin(a) * 0.112, Math.cos(a) * 0.112);
      spokeGroup.add(spoke);
    }
    tire.add(spokeGroup);

    const stripe = new THREE.Mesh(wd.isFront ? assets.stripeFrontGeo : assets.stripeRearGeo, compoundMat);
    stripe.rotation.y = Math.PI / 2;
    stripe.position.x = outerSign * (halfW - 0.003);
    tire.add(stripe);

    // Machined titanium wheel-nut locking collar + hex center-lock nut
    const nutCollar = new THREE.Mesh(assets.nutCollarGeo, assets.titaniumMat);
    nutCollar.rotation.z = Math.PI / 2;
    nutCollar.position.x = outerSign * (halfW - 0.016);
    tire.add(nutCollar);

    const nut = new THREE.Mesh(assets.nutGeo, accentMat);
    nut.rotation.z = Math.PI / 2;
    nut.position.x = outerSign * (halfW - 0.004);
    tire.add(nut);

    if (wd.isFront) frontWheels.push(steerPivot);
    allWheelRolls.push(tire);
  }

  // 10. Grounded reactive contact shadow + secondary floodlight penumbra shadow
  const shadowMat = assets.shadowMat.clone();
  shadowMat.polygonOffset = true;
  shadowMat.polygonOffsetFactor = -2;
  disposables.push(shadowMat);
  const shadowMesh = new THREE.Mesh(assets.shadowPlaneGeo, shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.set(0, 0.032, 0.08);
  root.add(shadowMesh);

  const secondaryShadowMat = assets.shadowMat.clone();
  secondaryShadowMat.opacity = 0;
  secondaryShadowMat.polygonOffset = true;
  secondaryShadowMat.polygonOffsetFactor = -1;
  disposables.push(secondaryShadowMat);
  const secondaryShadowMesh = new THREE.Mesh(assets.shadowPlaneGeo, secondaryShadowMat);
  secondaryShadowMesh.rotation.x = -Math.PI / 2;
  secondaryShadowMesh.position.set(0, 0.028, 0.08);
  secondaryShadowMesh.visible = false;
  root.add(secondaryShadowMesh);

  return {
    root,
    bodyGroup,
    frontWheels,
    allWheelRolls,
    drsFlap,
    rainLightMat,
    compoundMat,
    exhaustGlowMat,
    exhaustFlameGroup,
    exhaustHeatMat,
    shadowMesh,
    shadowMat,
    secondaryShadowMesh,
    secondaryShadowMat,
    steeringWheelGroup,
    shiftLedMats,
    brakeGlowMat,
    headlightBeam,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Converts a built F1 car rig into a translucent cyan holographic Ghost Car
 * (zero shadows, zero depth write fights, unmistakable at high speed).
 */
export function applyGhostHologramStyle(rig: CarMeshRig): () => void {
  const ghostMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    toneMapped: false,
  });
  const wireEdgeMat = new THREE.MeshBasicMaterial({
    color: 0x67e8f9,
    transparent: true,
    opacity: 0.16,
    wireframe: true,
    depthWrite: false,
  });
  rig.shadowMesh.visible = false;
  rig.secondaryShadowMesh.visible = false;
  rig.exhaustFlameGroup.visible = false;
  if (rig.headlightBeam) rig.headlightBeam.visible = false;
  rig.root.traverse((obj) => {
    if (
      obj instanceof THREE.Mesh &&
      obj !== rig.shadowMesh &&
      obj !== rig.secondaryShadowMesh &&
      obj !== rig.headlightBeam
    ) {
      obj.material = obj === rig.allWheelRolls[0] ? wireEdgeMat : ghostMat;
      obj.castShadow = false;
      obj.receiveShadow = false;
      obj.renderOrder = 10;
    }
  });
  return () => {
    ghostMat.dispose();
    wireEdgeMat.dispose();
  };
}
