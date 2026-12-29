import * as THREE from 'three';
import { sampleAtT, TrackData, TracksidePlacement } from './trackMath';
import { WeatherMode } from './types';
import { createCornerSignTexture, createSponsorBoardTexture } from './textures';

export interface SingaporeEnvOptions {
  track: TrackData;
  group: THREE.Group;
  wallDist: number;
  maxAniso: number;
  weather: WeatherMode;
  isNight?: boolean;
  receiveShadow: boolean;
  pitPlacement: TracksidePlacement;
  groundY: number;
  trackD: <T extends { dispose: () => void }>(d: T) => T;
  isTooCloseToTrack: (x: number, z: number, minClearance: number) => boolean;
  isInsideBuildingFootprint: (x: number, z: number, pad?: number) => boolean;
  rand: () => number;
}

function createSkylineFacadeTexture(
  baseHex: string,
  litA: string,
  litB: string,
  isNight: boolean,
  maxAniso: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = isNight ? baseHex : '#334a66';
  ctx.fillRect(0, 0, c.width, c.height);

  const cols = 12;
  const rows = 32;
  const padX = 4;
  const padY = 5;
  const cw = (c.width - padX * (cols + 1)) / cols;
  const rh = (c.height - padY * (rows + 1)) / rows;

  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const h = Math.sin(r * 91.7 + col * 197.3) * 43758.5453;
      const f = h - Math.floor(h);
      if (isNight) {
        ctx.fillStyle = f > 0.78 ? litA : f > 0.56 ? litB : f > 0.3 ? '#1a2742' : '#080e1c';
      } else {
        ctx.fillStyle = f > 0.65 ? '#7ea8cc' : f > 0.35 ? '#5c84a8' : '#3d6082';
      }
      ctx.fillRect(padX + col * (cw + padX), padY + r * (rh + padY), cw, rh);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

function createBayWaterTexture(isNight: boolean, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = isNight ? '#061a33' : '#0f4c75';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 160; i++) {
    const x = (i * 73) % 256;
    const y = (i * 41) % 256;
    const w = 18 + (i % 5) * 9;
    ctx.fillStyle = isNight
      ? i % 3 === 0
        ? 'rgba(56,189,248,0.12)'
        : 'rgba(148,163,184,0.07)'
      : 'rgba(224,242,254,0.15)';
    ctx.fillRect(x, y, w, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 7);
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

/**
 * Marina Bay Street Circuit — High-Performance Instanced Singapore Environment
 * Adapts seamlessly between Night, Sunset, Evening, Morning, and Sunrise.
 * Heavy repeated props (floodlight gantries, LED barrier trims, Flyer spokes/pods,
 * crowd spectators, neon bay reflections, skyscrapers) are all batched into InstancedMeshes
 * to keep draw calls minimal and frame rate buttery-smooth.
 */
export function buildSingaporeEnvironment(opts: SingaporeEnvOptions): void {
  const {
    track,
    group,
    wallDist,
    maxAniso,
    isNight = true,
    receiveShadow,
    pitPlacement,
    groundY,
    trackD,
    isTooCloseToTrack,
    isInsideBuildingFootprint,
    rand,
  } = opts;
  const samples = track.samples;
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();

  // 1. Marina Bay Water Basin (fast MeshStandardMaterial with procedural shimmer texture)
  const bayTex = trackD(createBayWaterTexture(isNight, maxAniso));
  const waterGeo = trackD(new THREE.PlaneGeometry(420, 420));
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: bayTex,
      emissive: new THREE.Color(isNight ? 0x061529 : 0x0a2e4d),
      emissiveIntensity: isNight ? 0.55 : 0.16,
      roughness: 0.28,
      metalness: 0.35,
    })
  );
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.position.set(302, groundY + 0.24, 42);
  group.add(water);

  // Sleek waterfront promenade seawall separating Bayfront dry land from Marina Bay
  const seawall = new THREE.Mesh(
    trackD(new THREE.BoxGeometry(3.2, 0.9, 420)),
    trackD(new THREE.MeshStandardMaterial({ color: isNight ? 0x334155 : 0x94a3b8, roughness: 0.78 }))
  );
  seawall.position.set(92, groundY + 0.44, 42);
  group.add(seawall);

  // Subtle Marina Bay neon reflections (1 single InstancedMesh draw call, night-only!)
  if (isNight) {
    const reflGeo = trackD(new THREE.PlaneGeometry(14, 78));
    reflGeo.rotateX(-Math.PI / 2);
    const reflMat = trackD(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const reflCount = 12;
    const reflMesh = new THREE.InstancedMesh(reflGeo, reflMat, reflCount);
    const reflColors = [0x38bdf8, 0xfbbf24, 0xf472b6, 0x22d3ee];
    for (let i = 0; i < reflCount; i++) {
      dummy.position.set(
        118 + (i % 3) * 44 + (rand() - 0.5) * 14,
        groundY + 0.3,
        -24 + Math.floor(i / 3) * 42
      );
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(0.75 + rand() * 0.7, 1, 0.8 + rand() * 0.5);
      dummy.updateMatrix();
      reflMesh.setMatrixAt(i, dummy.matrix);
      cTmp.setHex(reflColors[i % reflColors.length]);
      reflMesh.setColorAt(i, cTmp);
    }
    reflMesh.instanceMatrix.needsUpdate = true;
    if (reflMesh.instanceColor) reflMesh.instanceColor.needsUpdate = true;
    reflMesh.computeBoundingSphere();
    group.add(reflMesh);
  }

  // Harbor luxury yachts anchored cleanly along Marina Bay waterfront (1 small group)
  const hullMat = trackD(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35, metalness: 0.1 }));
  const deckMat = trackD(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 }));
  const yachtSpots = [
    [118, 22, 0.4],
    [136, -18, -0.2],
    [112, 62, 0.8],
    [146, 56, 0.1],
  ];
  for (const [yx, yz, yr] of yachtSpots) {
    const y = new THREE.Group();
    y.position.set(yx, groundY + 0.1, yz);
    y.rotation.y = yr;
    const hull = new THREE.Mesh(trackD(new THREE.BoxGeometry(5.5, 2.2, 16)), hullMat);
    hull.position.set(0, 1.0, 0);
    const cabin = new THREE.Mesh(trackD(new THREE.BoxGeometry(3.8, 2.0, 8.2)), deckMat);
    cabin.position.set(0, 2.8, -0.6);
    y.add(hull, cabin);
    group.add(y);
  }

  // 2. Iconic Marina Bay Sands Triple-Tower + Curved Cantilever SkyPark
  const mbsGroup = new THREE.Group();
  mbsGroup.position.set(228, groundY, 20);
  mbsGroup.rotation.y = -0.35;
  const towerTex = trackD(createSkylineFacadeTexture('#0d1628', '#fde68a', '#7dd3fc', isNight, maxAniso));
  const roofMat = trackD(
    new THREE.MeshStandardMaterial({
      color: isNight ? 0x162235 : 0x3f4f63,
      roughness: 0.78,
      metalness: 0.25,
    })
  );
  const mbsTowerMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: towerTex,
      emissive: new THREE.Color(isNight ? 0xffffff : 0x000000),
      emissiveMap: isNight ? towerTex : null,
      emissiveIntensity: isNight ? 0.82 : 0,
      roughness: 0.3,
      metalness: 0.55,
    })
  );
  const mbsLegMats = [mbsTowerMat, mbsTowerMat, roofMat, roofMat, mbsTowerMat, mbsTowerMat];
  const skyParkMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xdce4ee,
      emissive: new THREE.Color(isNight ? 0x38bdf8 : 0x000000),
      emissiveIntensity: isNight ? 0.32 : 0,
      roughness: 0.28,
      metalness: 0.72,
    })
  );
  for (let t = -1; t <= 1; t++) {
    const legA = new THREE.Mesh(trackD(new THREE.BoxGeometry(15, 118, 13)), mbsLegMats);
    legA.position.set(t * 42, 59, -6);
    legA.rotation.x = 0.08;
    const legB = new THREE.Mesh(trackD(new THREE.BoxGeometry(15, 118, 13)), mbsLegMats);
    legB.position.set(t * 42, 59, 6);
    legB.rotation.x = -0.08;
    mbsGroup.add(legA, legB);
  }
  const skyPark = new THREE.Mesh(trackD(new THREE.BoxGeometry(162, 7.6, 25)), skyParkMat);
  skyPark.position.set(6, 121, 0);
  // Signature cantilevered boat-prow deck jutting over bay
  const prow = new THREE.Mesh(trackD(new THREE.CylinderGeometry(11.5, 12.5, 7.2, 16)), skyParkMat);
  prow.scale.set(2.4, 1, 1.0);
  prow.position.set(-76, 121.2, 0);
  const poolStrip = new THREE.Mesh(
    trackD(new THREE.BoxGeometry(142, 1.4, 25.6)),
    trackD(new THREE.MeshBasicMaterial({ color: isNight ? 0x38bdf8 : 0x7dd3fc }))
  );
  poolStrip.position.set(2, 124.4, 0);
  mbsGroup.add(skyPark, prow, poolStrip);
  group.add(mbsGroup);

  // 3. Singapore Flyer Giant Observation Wheel (instanced spokes & pods -> 4 draw calls!)
  const flyerGroup = new THREE.Group();
  flyerGroup.position.set(140, groundY, -138);
  flyerGroup.rotation.y = 0.48;
  const wheelRimMat = trackD(new THREE.MeshBasicMaterial({ color: isNight ? 0x67e8f9 : 0xe2e8f0 }));
  const wheelAccentMat = trackD(new THREE.MeshBasicMaterial({ color: isNight ? 0xf472b6 : 0x94a3b8 }));
  const strutMat = trackD(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.42, metalness: 0.75 }));
  const rimOuter = new THREE.Mesh(trackD(new THREE.TorusGeometry(54, 1.35, 8, 40)), wheelRimMat);
  rimOuter.position.set(0, 62, 0);
  const rimInner = new THREE.Mesh(trackD(new THREE.TorusGeometry(49, 0.75, 6, 36)), wheelAccentMat);
  rimInner.position.set(0, 62, 0);
  flyerGroup.add(rimOuter, rimInner);

  const spokeCount = 16;
  const spokes = new THREE.InstancedMesh(trackD(new THREE.BoxGeometry(0.45, 54, 0.45)), strutMat, spokeCount);
  const pods = new THREE.InstancedMesh(trackD(new THREE.BoxGeometry(3.2, 2.8, 3.6)), wheelRimMat, spokeCount);
  for (let sp = 0; sp < spokeCount; sp++) {
    const a = (sp / spokeCount) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * 27, 62 + Math.sin(a) * 27, 0);
    dummy.rotation.set(0, 0, a - Math.PI / 2);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    spokes.setMatrixAt(sp, dummy.matrix);

    dummy.position.set(Math.cos(a) * 54, 62 + Math.sin(a) * 54, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    pods.setMatrixAt(sp, dummy.matrix);
  }
  spokes.instanceMatrix.needsUpdate = true;
  pods.instanceMatrix.needsUpdate = true;
  flyerGroup.add(spokes, pods);
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(trackD(new THREE.CylinderGeometry(1.1, 2.0, 68, 6)), strutMat);
    leg.position.set(s * 18, 31, 0);
    leg.rotation.z = s * 0.28;
    flyerGroup.add(leg);
  }
  group.add(flyerGroup);

  // 4. ArtScience Museum Glowing Lotus & Double-Helix Bridge
  const lotusGroup = new THREE.Group();
  lotusGroup.position.set(170, groundY, 96);
  const petalMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: new THREE.Color(isNight ? 0x93c5fd : 0x000000),
      emissiveIntensity: isNight ? 0.28 : 0,
      roughness: 0.24,
    })
  );
  const petalMesh = new THREE.InstancedMesh(trackD(new THREE.ConeGeometry(8, 28, 6)), petalMat, 8);
  for (let p = 0; p < 8; p++) {
    const ang = (p / 8) * Math.PI * 2;
    dummy.position.set(Math.cos(ang) * 11, 12, Math.sin(ang) * 11);
    dummy.rotation.set(Math.sin(ang) * 0.58, 0, -Math.cos(ang) * 0.58);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    petalMesh.setMatrixAt(p, dummy.matrix);
  }
  petalMesh.instanceMatrix.needsUpdate = true;
  lotusGroup.add(petalMesh);
  group.add(lotusGroup);

  const helixGroup = new THREE.Group();
  helixGroup.position.set(112, groundY + 1.5, 92);
  helixGroup.rotation.y = 0.62;
  const helixCyan = trackD(new THREE.MeshBasicMaterial({ color: isNight ? 0x22d3ee : 0x94a3b8 }));
  const helixDeck = trackD(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 }));
  helixGroup.add(new THREE.Mesh(trackD(new THREE.BoxGeometry(6.5, 0.9, 64)), helixDeck));
  const archMesh = new THREE.InstancedMesh(trackD(new THREE.TorusGeometry(6.2, 0.32, 6, 16, Math.PI)), helixCyan, 6);
  for (let i = 0; i < 6; i++) {
    dummy.position.set(0, 0, -24 + i * 9.5);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    archMesh.setMatrixAt(i, dummy.matrix);
  }
  archMesh.instanceMatrix.needsUpdate = true;
  helixGroup.add(archMesh);
  group.add(helixGroup);

  // 5. Lush Green Padang Lawn & Illuminated National Gallery / City Hall Colonnade Dome (infield landmark!)
  const padangGeo = trackD(new THREE.PlaneGeometry(82, 118));
  padangGeo.rotateX(-Math.PI / 2);
  const padangMat = trackD(
    new THREE.MeshStandardMaterial({
      color: isNight ? 0x1a3a2a : 0x3a7a3e,
      roughness: 0.92,
      metalness: 0,
    })
  );
  const padang = new THREE.Mesh(padangGeo, padangMat);
  padang.position.set(-122, groundY + 0.22, 48);
  padang.receiveShadow = receiveShadow;
  group.add(padang);

  const hallGroup = new THREE.Group();
  hallGroup.position.set(-122, groundY, -20);
  const stoneMat = trackD(new THREE.MeshStandardMaterial({ color: isNight ? 0x9ca3af : 0xe5e0d6, roughness: 0.68 }));
  const domeMat = trackD(new THREE.MeshStandardMaterial({ color: isNight ? 0x34d399 : 0x2f8f72, roughness: 0.38, metalness: 0.45 }));
  const hallBase = new THREE.Mesh(trackD(new THREE.BoxGeometry(58, 13, 24)), stoneMat);
  hallBase.position.set(0, 6.5, 0);
  const dome = new THREE.Mesh(trackD(new THREE.SphereGeometry(9.5, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2)), domeMat);
  dome.position.set(0, 13, 0);
  hallGroup.add(hallBase, dome);
  group.add(hallGroup);

  // 6. Signature Singapore Floodlight Gantries — ALL batched into 3-4 InstancedMeshes (112 -> 4 draw calls!)
  const floodStep = 22;
  const floodCount = Math.ceil(samples.length / floodStep);
  const poleMat = trackD(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.7 }));
  const lampHeadMat = trackD(new THREE.MeshBasicMaterial({ color: isNight ? 0xfff7ed : 0xcbd5e1 }));

  const polesInst = new THREE.InstancedMesh(trackD(new THREE.CylinderGeometry(0.16, 0.22, 10.5, 6)), poleMat, floodCount);
  const armsInst = new THREE.InstancedMesh(trackD(new THREE.BoxGeometry(3.8, 0.24, 0.35)), poleMat, floodCount);
  const bulbsInst = new THREE.InstancedMesh(trackD(new THREE.BoxGeometry(2.8, 0.26, 0.7)), lampHeadMat, floodCount);
  const conesInst = isNight
    ? new THREE.InstancedMesh(
        trackD(new THREE.ConeGeometry(5.6, 11.2, 6, 1, true)),
        trackD(
          new THREE.MeshBasicMaterial({
            color: 0xbae6fd,
            transparent: true,
            opacity: 0.042,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
          })
        ),
        floodCount
      )
    : null;

  let fIdx = 0;
  for (let i = 0; i < samples.length && fIdx < floodCount; i += floodStep) {
    const s = samples[i];
    const side = (i / floodStep) % 2 === 0 ? 1 : -1;
    const fx = s.x + s.rx * side * (wallDist + 1.4);
    const fz = s.z + s.rz * side * (wallDist + 1.4);
    const ry = s.heading + (side > 0 ? Math.PI : 0);
    const cosY = Math.cos(ry);
    const sinY = Math.sin(ry);

    dummy.rotation.set(0, ry, 0);
    dummy.scale.set(1, 1, 1);

    dummy.position.set(fx, s.y + 5.25, fz);
    dummy.updateMatrix();
    polesInst.setMatrixAt(fIdx, dummy.matrix);

    dummy.position.set(fx + cosY * 1.85, s.y + 10.4, fz - sinY * 1.85);
    dummy.updateMatrix();
    armsInst.setMatrixAt(fIdx, dummy.matrix);

    dummy.position.set(fx + cosY * 2.8, s.y + 10.22, fz - sinY * 2.8);
    dummy.updateMatrix();
    bulbsInst.setMatrixAt(fIdx, dummy.matrix);

    if (conesInst) {
      dummy.position.set(fx + cosY * 3.1, s.y + 4.8, fz - sinY * 3.1);
      dummy.updateMatrix();
      conesInst.setMatrixAt(fIdx, dummy.matrix);
    }
    fIdx++;
  }
  polesInst.count = fIdx;
  armsInst.count = fIdx;
  bulbsInst.count = fIdx;
  polesInst.instanceMatrix.needsUpdate = true;
  armsInst.instanceMatrix.needsUpdate = true;
  bulbsInst.instanceMatrix.needsUpdate = true;
  polesInst.computeBoundingSphere();
  armsInst.computeBoundingSphere();
  bulbsInst.computeBoundingSphere();
  group.add(polesInst, armsInst, bulbsInst);
  if (conesInst) {
    conesInst.count = fIdx;
    conesInst.instanceMatrix.needsUpdate = true;
    conesInst.computeBoundingSphere();
    group.add(conesInst);
  }

  // 7. LED Barrier Trim Strips — ALL batched into 2 InstancedMeshes (208 -> 2 draw calls!)
  const ledGeo = trackD(new THREE.BoxGeometry(0.18, 0.22, 5.2));
  const ledCyanMat = trackD(new THREE.MeshBasicMaterial({ color: isNight ? 0x0ea5e9 : 0x0284c7 }));
  const ledRedMat = trackD(new THREE.MeshBasicMaterial({ color: isNight ? 0xef4444 : 0xdc2626 }));
  const cyanPts: Array<{ x: number; y: number; z: number; ry: number }> = [];
  const redPts: Array<{ x: number; y: number; z: number; ry: number }> = [];

  for (let i = 0; i < samples.length; i += 6) {
    const s = samples[i];
    const target = Math.abs(s.curvature) > 0.024 ? redPts : cyanPts;
    for (const side of [-1, 1]) {
      target.push({
        x: s.x + s.rx * side * (wallDist - 0.14),
        y: s.y + 1.24,
        z: s.z + s.rz * side * (wallDist - 0.14),
        ry: s.heading,
      });
    }
  }
  const addLedBatch = (pts: typeof cyanPts, mat: THREE.Material) => {
    if (pts.length === 0) return;
    const inst = new THREE.InstancedMesh(ledGeo, mat, pts.length);
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.ry, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    group.add(inst);
  };
  addLedBatch(cyanPts, ledCyanMat);
  addLedBatch(redPts, ledRedMat);

  // 8. Corner Signboards for Marina Bay landmarks (T1, T7, T12, T17)
  const cornerMarks = [
    { t: 0.14, label: 'T1 SHEARES' },
    { t: 0.34, label: 'T7 MEMORIAL' },
    { t: 0.61, label: 'T12 ANDERSON' },
    { t: 0.84, label: 'T17 BAYFRONT' },
  ];
  for (const cm of cornerMarks) {
    const cs = sampleAtT(track, cm.t);
    const side = cs.curvature >= 0 ? -1 : 1;
    const tex = trackD(createCornerSignTexture(cm.label, '#020617', '#38bdf8', maxAniso));
    const signMat = trackD(new THREE.MeshBasicMaterial({ map: tex }));
    const sign = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.28, 1.5, 4.6)), signMat);
    sign.position.set(
      cs.x + cs.rx * side * (wallDist + 2.4),
      cs.y + 3.2,
      cs.z + cs.rz * side * (wallDist + 2.4)
    );
    sign.rotation.y = cs.heading;
    group.add(sign);
  }

  // 9. CBD Skyscraper Skyline (with flat architectural roofs & open aerial camera corridor!)
  const facadeTexA = trackD(createSkylineFacadeTexture('#0b1323', '#7dd3fc', '#fde68a', isNight, maxAniso));
  const facadeTexB = trackD(createSkylineFacadeTexture('#111827', '#f472b6', '#bae6fd', isNight, maxAniso));
  const bldgMatA = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: facadeTexA,
      emissive: new THREE.Color(isNight ? 0xffffff : 0x000000),
      emissiveMap: isNight ? facadeTexA : null,
      emissiveIntensity: isNight ? 0.68 : 0,
      roughness: 0.35,
      metalness: 0.45,
    })
  );
  const bldgMatB = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: facadeTexB,
      emissive: new THREE.Color(isNight ? 0xffffff : 0x000000),
      emissiveMap: isNight ? facadeTexB : null,
      emissiveIntensity: isNight ? 0.64 : 0,
      roughness: 0.35,
      metalness: 0.45,
    })
  );
  const boxGeo = trackD(new THREE.BoxGeometry(1, 1, 1));
  const matsA = [bldgMatA, bldgMatA, roofMat, roofMat, bldgMatA, bldgMatA];
  const matsB = [bldgMatB, bldgMatB, roofMat, roofMat, bldgMatB, bldgMatB];
  const towerCount = 52;
  const towersA = new THREE.InstancedMesh(boxGeo, matsA, towerCount);
  const towersB = new THREE.InstancedMesh(boxGeo, matsB, towerCount);
  let ta = 0;
  let tb = 0;
  for (let attempt = 0; attempt < 460 && (ta < towerCount || tb < towerCount); attempt++) {
    const ang = rand() * Math.PI * 2;
    const rad = 225 + rand() * 230;
    const bx = -105 + Math.cos(ang) * rad;
    const bz = -20 + Math.sin(ang) * rad;
    if (bx > 68 && bx < 310 && bz > -105 && bz < 165) continue; // Keep bay water unobstructed!
    if (bz > 155 && bx > -240 && bx < 180) continue; // Keep southern aerial overview corridor crystal clear!
    if (isTooCloseToTrack(bx, bz, wallDist + 32)) continue;
    if (isInsideBuildingFootprint(bx, bz, 8)) continue;
    const h = 36 + rand() * 98;
    const w = 16 + rand() * 24;
    const d = 16 + rand() * 24;
    dummy.position.set(bx, groundY + h * 0.5, bz);
    dummy.rotation.set(0, rand() * Math.PI, 0);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    if (attempt % 2 === 0 && ta < towerCount) {
      towersA.setMatrixAt(ta++, dummy.matrix);
    } else if (tb < towerCount) {
      towersB.setMatrixAt(tb++, dummy.matrix);
    }
  }
  towersA.count = ta;
  towersB.count = tb;
  towersA.instanceMatrix.needsUpdate = true;
  towersB.instanceMatrix.needsUpdate = true;
  towersA.computeBoundingSphere();
  towersB.computeBoundingSphere();
  group.add(towersA, towersB);

  // 10. Waterfront Grandstand with instanced 3D spectators + Singapore GP fascia
  const gsPt = sampleAtT(track, 0.96);
  const pitSp = sampleAtT(track, pitPlacement.t);
  const pitSide: 1 | -1 =
    (pitPlacement.x - pitSp.x) * pitSp.rx + (pitPlacement.z - pitSp.z) * pitSp.rz >= 0 ? 1 : -1;
  const gsSide = -pitSide;
  const gsx = gsPt.x + gsPt.rx * gsSide * (wallDist + 13);
  const gsz = gsPt.z + gsPt.rz * gsSide * (wallDist + 13);
  if (!isTooCloseToTrack(gsx, gsz, wallDist + 8)) {
    const gs = new THREE.Group();
    gs.position.set(gsx, gsPt.y, gsz);
    gs.rotation.y = gsPt.heading + (gsSide > 0 ? Math.PI : 0);
    const body = new THREE.Mesh(
      trackD(new THREE.BoxGeometry(10, 10.5, 86)),
      trackD(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72 }))
    );
    body.position.set(0, 5.25, 0);
    body.receiveShadow = receiveShadow;
    gs.add(body);
    const sgTex = trackD(createSponsorBoardTexture('SINGAPORE GP', '#020617', '#38bdf8', '#ef4444', maxAniso));
    const fascia = new THREE.Mesh(
      trackD(new THREE.BoxGeometry(0.45, 2.2, 82)),
      trackD(new THREE.MeshBasicMaterial({ map: sgTex }))
    );
    fascia.position.set(5.2, 9.8, 0);
    gs.add(fascia);

    // Compact instanced cheering crowd along grandstand terrace
    const specGeo = trackD(new THREE.BoxGeometry(0.7, 1.1, 0.6));
    const specMat = trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }));
    const specCount = 96;
    const specs = new THREE.InstancedMesh(specGeo, specMat, specCount);
    const pal = [0xef4444, 0x38bdf8, 0xfacc15, 0xf8fafc, 0xf472b6, 0x22c55e];
    for (let k = 0; k < specCount; k++) {
      const row = Math.floor(k / 32);
      const col = k % 32;
      dummy.position.set(4.5 - row * 1.4, 2.8 + row * 1.8, -38 + col * 2.45);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 0.9 + (k % 3) * 0.1, 1);
      dummy.updateMatrix();
      specs.setMatrixAt(k, dummy.matrix);
      cTmp.setHex(pal[(k + row) % pal.length]);
      specs.setColorAt(k, cTmp);
    }
    specs.instanceMatrix.needsUpdate = true;
    if (specs.instanceColor) specs.instanceColor.needsUpdate = true;
    gs.add(specs);
    group.add(gs);
  }
}
