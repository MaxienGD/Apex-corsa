import * as THREE from 'three';
import { getRacingLineColor, RacingLinePoint } from './raceControl';
import { TrackData } from './trackMath';

export interface RacingLineRig {
  mesh: THREE.Mesh;
  colorAttr: THREE.BufferAttribute;
  sampleCount: number;
  dispose: () => void;
}

/**
 * Builds a single low-draw-call dynamic racing line ribbon mesh hugging the asphalt surface.
 */
export function buildRacingLineMesh(trackData: TrackData): RacingLineRig {
  const n = trackData.samples.length;
  const halfW = 0.82;
  const positions = new Float32Array(n * 2 * 3);
  const colors = new Float32Array(n * 2 * 3);
  const indices: number[] = [];

  for (let i = 0; i < n; i++) {
    const s = trackData.samples[i];
    const rx = s.rx;
    const rz = s.rz;
    const y = s.y + 0.055;

    const baseV = i * 2;
    positions[baseV * 3] = s.x - rx * halfW;
    positions[baseV * 3 + 1] = y;
    positions[baseV * 3 + 2] = s.z - rz * halfW;

    positions[(baseV + 1) * 3] = s.x + rx * halfW;
    positions[(baseV + 1) * 3 + 1] = y;
    positions[(baseV + 1) * 3 + 2] = s.z + rz * halfW;

    // Default translucent emerald
    for (let k = 0; k < 2; k++) {
      colors[(baseV + k) * 3] = 0.1;
      colors[(baseV + k) * 3 + 1] = 0.88;
      colors[(baseV + k) * 3 + 2] = 0.42;
    }

    const next = (i + 1) % n;
    const a = i * 2;
    const b = i * 2 + 1;
    const c = next * 2;
    const d = next * 2 + 1;
    indices.push(a, c, b, b, c, d);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const colorAttr = new THREE.BufferAttribute(colors, 3);
  geo.setAttribute('color', colorAttr);
  geo.setIndex(indices);

  const mat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;

  return {
    mesh,
    colorAttr,
    sampleCount: n,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}

/**
 * Updates vertex colors on the racing line ribbon around the player's current speed vs corner speed.
 */
export function updateRacingLineColors(
  rig: RacingLineRig,
  profile: RacingLinePoint[],
  playerSpeedMs: number
): void {
  const n = Math.min(rig.sampleCount, profile.length);
  const arr = rig.colorAttr.array as Float32Array;
  for (let i = 0; i < n; i++) {
    const [r, g, b] = getRacingLineColor(playerSpeedMs, profile[i].targetSpeedMs);
    const idx = i * 6;
    arr[idx] = r;
    arr[idx + 1] = g;
    arr[idx + 2] = b;
    arr[idx + 3] = r;
    arr[idx + 4] = g;
    arr[idx + 5] = b;
  }
  rig.colorAttr.needsUpdate = true;
}

export interface SafetyCarRig {
  root: THREE.Group;
  beaconLeft: THREE.MeshStandardMaterial;
  beaconRight: THREE.MeshStandardMaterial;
  updateStrobe: (timeSec: number) => void;
  dispose: () => void;
}

/**
 * Builds a sleek silver-white GT Safety Car with alternating amber roof strobe lightbar.
 */
export function buildSafetyCarMesh(): SafetyCarRig {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  const bodyMat = track(
    new THREE.MeshStandardMaterial({ color: 0xdbe2ea, metalness: 0.78, roughness: 0.22 })
  );
  const glassMat = track(
    new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.9, roughness: 0.12 })
  );
  const wheelMat = track(new THREE.MeshStandardMaterial({ color: 0x16191f, roughness: 0.85 }));
  const wingMat = track(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.5 }));
  const headMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xf8fbff,
      emissiveIntensity: 3.0,
      toneMapped: false,
    })
  );
  const tailMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xff2a24,
      emissive: 0xff2a24,
      emissiveIntensity: 2.6,
      toneMapped: false,
    })
  );
  const beaconLeft = track(
    new THREE.MeshStandardMaterial({
      color: 0xff9f00,
      emissive: 0xffa600,
      emissiveIntensity: 4.0,
      toneMapped: false,
    })
  );
  const beaconRight = track(
    new THREE.MeshStandardMaterial({
      color: 0xff9f00,
      emissive: 0xffa600,
      emissiveIntensity: 0.4,
      toneMapped: false,
    })
  );

  // Chassis + GT cabin
  const lower = new THREE.Mesh(track(new THREE.BoxGeometry(1.92, 0.58, 4.55)), bodyMat);
  lower.position.y = 0.56;
  root.add(lower);

  const cabin = new THREE.Mesh(track(new THREE.BoxGeometry(1.56, 0.46, 2.0)), glassMat);
  cabin.position.set(0, 1.02, -0.22);
  root.add(cabin);

  const roof = new THREE.Mesh(track(new THREE.BoxGeometry(1.48, 0.08, 1.38)), bodyMat);
  roof.position.set(0, 1.28, -0.24);
  root.add(roof);

  // Amber roof lightbar
  const barBase = new THREE.Mesh(track(new THREE.BoxGeometry(1.06, 0.08, 0.24)), wingMat);
  barBase.position.set(0, 1.36, -0.15);
  root.add(barBase);

  const lightGeo = track(new THREE.BoxGeometry(0.42, 0.1, 0.2));
  const lMesh = new THREE.Mesh(lightGeo, beaconLeft);
  lMesh.position.set(-0.28, 1.39, -0.15);
  root.add(lMesh);
  const rMesh = new THREE.Mesh(lightGeo, beaconRight);
  rMesh.position.set(0.28, 1.39, -0.15);
  root.add(rMesh);

  // Rear wing
  const rw = new THREE.Mesh(track(new THREE.BoxGeometry(1.78, 0.06, 0.28)), wingMat);
  rw.position.set(0, 1.05, -2.14);
  root.add(rw);

  // Headlights & taillights (+Z forward matches carModel convention)
  const hlGeo = track(new THREE.BoxGeometry(0.42, 0.12, 0.06));
  for (const sx of [-0.66, 0.66]) {
    const hl = new THREE.Mesh(hlGeo, headMat);
    hl.position.set(sx, 0.62, 2.28);
    root.add(hl);
    const tl = new THREE.Mesh(hlGeo, tailMat);
    tl.position.set(sx, 0.64, -2.28);
    root.add(tl);
  }

  // Wheels
  const wheelGeo = track(new THREE.CylinderGeometry(0.35, 0.35, 0.28, 14));
  wheelGeo.rotateZ(Math.PI / 2);
  for (const sx of [-0.96, 0.96]) {
    for (const sz of [-1.42, 1.42]) {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(sx, 0.35, sz);
      root.add(w);
    }
  }

  return {
    root,
    beaconLeft,
    beaconRight,
    updateStrobe: (timeSec: number) => {
      const onLeft = Math.floor(timeSec * 6.5) % 2 === 0;
      beaconLeft.emissiveIntensity = onLeft ? 4.8 : 0.35;
      beaconRight.emissiveIntensity = onLeft ? 0.35 : 4.8;
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
      disposables.length = 0;
    },
  };
}
