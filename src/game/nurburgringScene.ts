import * as THREE from 'three';
import { sampleAtT, TrackData, TracksidePlacement } from './trackMath';
import { WeatherMode } from './types';
import { createSponsorBoardTexture } from './textures';

export interface NurburgringEnvOptions {
  circuitId: string;
  track: TrackData;
  group: THREE.Group;
  wallDist: number;
  maxAniso: number;
  weather: WeatherMode;
  isNight: boolean;
  receiveShadow: boolean;
  pitPlacement: TracksidePlacement;
  groundY: number;
  trackD: <T extends { dispose: () => void }>(d: T) => T;
  isTooCloseToTrack: (x: number, z: number, minClearance: number) => boolean;
  isInsideBuildingFootprint: (x: number, z: number, pad?: number) => boolean;
  rand: () => number;
}

function createEifelHillTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#334d2c';
  ctx.fillRect(0, 0, 512, 512);
  // Subtle pine-moss, slate scree, and misty meadow patchwork across the Eifel hills
  const patches = [
    { x: 40, y: 60, w: 180, h: 120, col: '#2c4627' },
    { x: 260, y: 30, w: 220, h: 150, col: '#3c5a32' },
    { x: 100, y: 220, w: 200, h: 140, col: '#4a6437' },
    { x: 320, y: 240, w: 170, h: 180, col: '#284124' },
    { x: 20, y: 370, w: 240, h: 130, col: '#3a5430' },
  ];
  for (const p of patches) {
    ctx.fillStyle = p.col;
    ctx.fillRect(p.x, p.y, p.w, p.h);
  }
  for (let i = 0; i < 650; i++) {
    const px = ((i * 73) % 512);
    const py = ((i * 151) % 512);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(20,35,18,0.22)' : 'rgba(90,115,65,0.14)';
    ctx.fillRect(px, py, 10 + (i % 14), 8 + (i % 10));
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  return tex;
}

function buildEifelEmbankments(opts: NurburgringEnvOptions): void {
  const { track, group, wallDist, groundY, receiveShadow, trackD } = opts;
  const samples = track.samples;
  const n = samples.length;
  const edgeOff = wallDist + 1.1;
  const skirtOuter = edgeOff + 22.0;

  const verts: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const skirtMat = trackD(
    new THREE.MeshStandardMaterial({ color: 0x35502d, roughness: 0.96, side: THREE.DoubleSide })
  );

  for (const side of [-1, 1] as const) {
    const base = verts.length / 3;
    for (let i = 0; i < n; i++) {
      const s = samples[i];
      const yIn = s.y - 0.14;
      const yOut = Math.min(groundY + 0.08, s.y - 2.6);
      verts.push(s.x + s.rx * side * edgeOff, yIn, s.z + s.rz * side * edgeOff);
      verts.push(s.x + s.rx * side * skirtOuter, yOut, s.z + s.rz * side * skirtOuter);
      const vCoord = i / 8;
      uvs.push(0, vCoord, 1, vCoord);
    }
    for (let i = 0; i < n; i++) {
      const a = base + i * 2;
      const b = base + ((i + 1) % n) * 2;
      if (side > 0) indices.push(a, a + 1, b, b, a + 1, b + 1);
      else indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(trackD(geo), skirtMat);
  mesh.receiveShadow = receiveShadow;
  group.add(mesh);
}

function buildRingRaceControlTower(opts: NurburgringEnvOptions): void {
  const { group, pitPlacement, maxAniso, isNight, trackD } = opts;

  const tower = new THREE.Group();
  tower.position.set(pitPlacement.x, pitPlacement.y - 0.1, pitPlacement.z);
  tower.rotation.y = pitPlacement.rotationY;

  const concreteMat = trackD(new THREE.MeshStandardMaterial({ color: 0x262d38, roughness: 0.72, metalness: 0.18 }));
  const steelMat = trackD(new THREE.MeshStandardMaterial({ color: 0x161b22, roughness: 0.36, metalness: 0.72 }));
  const glassMat = trackD(
    new THREE.MeshStandardMaterial({
      color: isNight ? 0x1e3a5f : 0x3b82a6,
      emissive: isNight ? 0x0c4a6e : 0x000000,
      emissiveIntensity: isNight ? 0.5 : 0,
      roughness: 0.1,
      metalness: 0.68,
    })
  );
  // German flag tricolor fascia (Black · Red · Gold)
  const blkMat = trackD(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.45 }));
  const redMat = trackD(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42 }));
  const gldMat = trackD(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.38 }));

  const shaft = new THREE.Mesh(trackD(new THREE.BoxGeometry(7.6, 18.0, 9.6)), concreteMat);
  shaft.position.set(-2.4, 9.0, 36);
  const deck = new THREE.Mesh(trackD(new THREE.BoxGeometry(10.4, 4.2, 14.6)), glassMat);
  deck.position.set(-0.9, 17.2, 36);
  const frameTop = new THREE.Mesh(trackD(new THREE.BoxGeometry(11.4, 0.75, 15.6)), steelMat);
  frameTop.position.set(-0.9, 19.6, 36);
  const stripeB = new THREE.Mesh(trackD(new THREE.BoxGeometry(11.5, 0.36, 5.2)), blkMat);
  stripeB.position.set(-0.9, 14.8, 30.8);
  const stripeR = new THREE.Mesh(trackD(new THREE.BoxGeometry(11.5, 0.36, 5.2)), redMat);
  stripeR.position.set(-0.9, 14.8, 36.0);
  const stripeG = new THREE.Mesh(trackD(new THREE.BoxGeometry(11.5, 0.36, 5.2)), gldMat);
  stripeG.position.set(-0.9, 14.8, 41.2);

  const ringSignTex = trackD(
    createSponsorBoardTexture('NÜRBURGRING', '#0f172a', '#f8fafc', '#dc2626', maxAniso, 'EIFEL · GERMANY')
  );
  const signMesh = new THREE.Mesh(
    trackD(new THREE.PlaneGeometry(13.6, 1.85)),
    trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, map: ringSignTex, roughness: 0.36 }))
  );
  signMesh.position.set(4.85, 19.6, 36);
  signMesh.rotation.y = Math.PI / 2;

  tower.add(shaft, deck, frameTop, stripeB, stripeR, stripeG, signMesh);
  group.add(tower);
}

function buildBurgNurburgCastle(opts: NurburgringEnvOptions): void {
  const { track, group, groundY, isNight, trackD } = opts;

  // Compute bounding box center to place Burg Nürburg on its signature forested basalt hill
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const s of track.samples) {
    if (s.x < minX) minX = s.x;
    if (s.x > maxX) maxX = s.x;
    if (s.z < minZ) minZ = s.z;
    if (s.z > maxZ) maxZ = s.z;
  }
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const span = Math.max(maxX - minX, maxZ - minZ);
  // Offset slightly north/inside the loop for dramatic skyline sightlines on GP and Nordschleife
  let castleX = cx;
  let castleZ = cz;
  if (opts.isTooCloseToTrack(castleX, castleZ, 75)) {
    castleX = maxX + 120;
    castleZ = minZ + span * 0.35;
  }

  const castle = new THREE.Group();
  castle.position.set(castleX, groundY, castleZ);

  const hillMat = trackD(new THREE.MeshStandardMaterial({ color: 0x364f2f, roughness: 0.96 }));
  const stoneMat = trackD(new THREE.MeshStandardMaterial({ color: 0x7c766d, roughness: 0.88, metalness: 0.04 }));
  const slateMat = trackD(new THREE.MeshStandardMaterial({ color: 0x2f3640, roughness: 0.62, metalness: 0.25 }));
  const lampMat = trackD(
    new THREE.MeshStandardMaterial({
      color: isNight ? 0xfbbf24 : 0x475569,
      emissive: isNight ? 0xf59e0b : 0x000000,
      emissiveIntensity: isNight ? 1.4 : 0,
      roughness: 0.4,
    })
  );

  // Basalt hill mound (3-part natural knoll)
  const moundH = span > 1200 ? 64 : 42;
  const moundR = span > 1200 ? 115 : 72;
  const mound = new THREE.Mesh(trackD(new THREE.ConeGeometry(moundR, moundH, 18)), hillMat);
  mound.position.y = moundH * 0.5 - 2;
  castle.add(mound);

  const keepY = moundH - 6;
  const scale = span > 1200 ? 1.45 : 1.0;

  // Outer bailey curtain wall
  const bailey = new THREE.Mesh(trackD(new THREE.CylinderGeometry(16 * scale, 18 * scale, 8 * scale, 8)), stoneMat);
  bailey.position.y = keepY + 3 * scale;
  // Tall iconic cylindrical Bergfried keep
  const bergfried = new THREE.Mesh(trackD(new THREE.CylinderGeometry(5.2 * scale, 5.8 * scale, 28 * scale, 12)), stoneMat);
  bergfried.position.set(0, keepY + 14 * scale, 0);
  // Conical dark slate spire roof
  const spire = new THREE.Mesh(trackD(new THREE.ConeGeometry(6.3 * scale, 10 * scale, 12)), slateMat);
  spire.position.set(0, keepY + 33 * scale, 0);
  // Flanking residential hall wing
  const hall = new THREE.Mesh(trackD(new THREE.BoxGeometry(18 * scale, 11 * scale, 9 * scale)), stoneMat);
  hall.position.set(10 * scale, keepY + 7 * scale, 5 * scale);
  const hallRoof = new THREE.Mesh(trackD(new THREE.ConeGeometry(8.5 * scale, 6 * scale, 4)), slateMat);
  hallRoof.position.set(10 * scale, keepY + 15.2 * scale, 5 * scale);
  hallRoof.rotation.y = Math.PI * 0.25;
  // Secondary corner turret
  const turret = new THREE.Mesh(trackD(new THREE.CylinderGeometry(3.2 * scale, 3.6 * scale, 16 * scale, 10)), stoneMat);
  turret.position.set(-11 * scale, keepY + 8 * scale, -7 * scale);
  const turretCap = new THREE.Mesh(trackD(new THREE.ConeGeometry(4.0 * scale, 6 * scale, 10)), slateMat);
  turretCap.position.set(-11 * scale, keepY + 19 * scale, -7 * scale);
  // Summit watch lantern
  const lantern = new THREE.Mesh(trackD(new THREE.SphereGeometry(1.1 * scale, 8, 8)), lampMat);
  lantern.position.set(0, keepY + 38.6 * scale, 0);

  castle.add(bailey, bergfried, spire, hall, hallRoof, turret, turretCap, lantern);
  group.add(castle);
}

function buildNurburgringGantriesAndBoards(opts: NurburgringEnvOptions): void {
  const { circuitId, track, group, wallDist, maxAniso, trackD } = opts;
  const isLong =
    circuitId === 'nurburgring_nordschleife' ||
    circuitId === 'nurburgring_combined' ||
    circuitId === 'nurburgring_gesamtstrecke';

  const steelMat = trackD(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.7 }));
  const postGeo = trackD(new THREE.BoxGeometry(0.12, 1.85, 0.12));
  const boardGeo = trackD(new THREE.BoxGeometry(1.55, 0.92, 0.14));

  const makeDistMat = (dist: string) =>
    trackD(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: trackD(createSponsorBoardTexture(dist, '#0f172a', '#ffffff', '#facc15', maxAniso, 'M')),
        roughness: 0.38,
      })
    );
  const distMats = [makeDistMat('150'), makeDistMat('100'), makeDistMat('50')];

  const brakeZones: Array<{ t: number; side: 1 | -1 }> = isLong
    ? [
        { t: 0.15, side: -1 },
        { t: 0.33, side: 1 },
        { t: 0.50, side: -1 },
        { t: 0.68, side: 1 },
        { t: 0.93, side: -1 },
      ]
    : [
        { t: 0.10, side: -1 },
        { t: 0.46, side: 1 },
        { t: 0.76, side: -1 },
      ];

  for (const z of brakeZones) {
    for (let k = 0; k < 3; k++) {
      const distBack = (3 - k) * (isLong ? 0.0028 : 0.0085);
      const s = sampleAtT(track, (z.t - distBack + 1) % 1);
      const off = wallDist + 1.05;
      const mg = new THREE.Group();
      mg.position.set(s.x + s.rx * z.side * off, s.y, s.z + s.rz * z.side * off);
      mg.rotation.y = s.heading + (z.side > 0 ? -0.14 : 0.14);
      const pL = new THREE.Mesh(postGeo, steelMat);
      pL.position.set(-0.46, 0.92, 0);
      const pR = new THREE.Mesh(postGeo, steelMat);
      pR.position.set(0.46, 0.92, 0);
      const board = new THREE.Mesh(boardGeo, distMats[k]);
      board.position.set(0, 1.5, 0);
      mg.add(pL, pR, board);
      group.add(mg);
    }
  }

  // Iconic overhead sector gantries (Bilstein / ADAC / Grüne Hölle / Karussell)
  const arches: Array<{ t: number; title: string; sub: string; bg: string; ac: string }> = isLong
    ? [
        { t: 0.22, title: 'ADENAUER FORST', sub: 'GRÜNE HÖLLE · NORDSCHLEIFE', bg: '#064e3b', ac: '#facc15' },
        { t: 0.56, title: 'CARACCIOLA KARUSSELL', sub: 'HOHE ACHT · 620M', bg: '#1e293b', ac: '#dc2626' },
        { t: 0.85, title: 'DÖTTINGER HÖHE', sub: 'BILSTEIN · FULL THROTTLE', bg: '#0c2340', ac: '#38bdf8' },
      ]
    : [
        { t: 0.24, title: 'MERCEDES ARENA', sub: 'NÜRBURGRING GP', bg: '#0f172a', ac: '#e2e8f0' },
        { t: 0.62, title: 'NGK-SCHIKANE', sub: 'ADAC · EIFEL', bg: '#111827', ac: '#facc15' },
      ];

  const archSpan = track.circuit.trackWidth + 5.6;
  const colGeo = trackD(new THREE.BoxGeometry(0.85, 7.6, 1.1));
  const beamGeo = trackD(new THREE.BoxGeometry(archSpan + 1.0, 1.65, 1.25));
  const faceGeo = trackD(new THREE.PlaneGeometry(archSpan - 1.0, 1.45));

  for (const a of arches) {
    const s = sampleAtT(track, a.t);
    const ag = new THREE.Group();
    ag.position.set(s.x, s.y, s.z);
    ag.rotation.y = s.heading;
    for (const side of [-1, 1]) {
      const col = new THREE.Mesh(colGeo, steelMat);
      col.position.set(side * archSpan * 0.5, 3.8, 0);
      ag.add(col);
    }
    const beam = new THREE.Mesh(beamGeo, steelMat);
    beam.position.set(0, 7.1, 0);
    const tex = trackD(createSponsorBoardTexture(a.title, a.bg, '#ffffff', a.ac, maxAniso, a.sub));
    const faceMat = trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex, roughness: 0.36 }));
    const f1 = new THREE.Mesh(faceGeo, faceMat);
    f1.position.set(0, 7.1, -0.65);
    f1.rotation.y = Math.PI;
    const f2 = new THREE.Mesh(faceGeo, faceMat);
    f2.position.set(0, 7.1, 0.65);
    ag.add(beam, f1, f2);
    group.add(ag);
  }
}

function buildEifelHillsAndSpruceForest(opts: NurburgringEnvOptions): void {
  const { track, group, groundY, maxAniso, isTooCloseToTrack, isInsideBuildingFootprint, rand, trackD } = opts;

  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const s of track.samples) {
    if (s.x < minX) minX = s.x;
    if (s.x > maxX) maxX = s.x;
    if (s.z < minZ) minZ = s.z;
    if (s.z > maxZ) maxZ = s.z;
  }
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const radius = Math.hypot(maxX - minX, maxZ - minZ) * 0.5 + 140;

  // Rolling Eifel mountain horizon ring
  const hillTex = trackD(createEifelHillTexture(maxAniso));
  const hillMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: hillTex,
      roughness: 0.96,
      side: THREE.DoubleSide,
    })
  );
  const segs = 64;
  const verts: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const innerR = radius + 60;
  const outerR = radius + 520;
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const ridgeH = 42 + 34 * Math.sin(a * 5 + 0.6) + 22 * Math.cos(a * 9 - 0.8);
    verts.push(cx + Math.cos(a) * innerR, groundY - 2, cz + Math.sin(a) * innerR);
    verts.push(cx + Math.cos(a) * (innerR + 220), groundY + ridgeH, cz + Math.sin(a) * (innerR + 220));
    verts.push(cx + Math.cos(a) * outerR, groundY - 4, cz + Math.sin(a) * outerR);
    const u = i / 8;
    uvs.push(u, 0, u, 0.5, u, 1);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 3;
    const b = (i + 1) * 3;
    indices.push(a, a + 1, b, b, a + 1, b + 1);
    indices.push(a + 1, a + 2, b + 1, b + 1, a + 2, b + 2);
  }
  const hillGeo = new THREE.BufferGeometry();
  hillGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  hillGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  hillGeo.setIndex(indices);
  hillGeo.computeVertexNormals();
  group.add(new THREE.Mesh(trackD(hillGeo), hillMat));

  // Dense Eifel spruce forest ("The Green Hell") via InstancedMesh for silky-smooth frame rates
  const maxTrees = opts.circuitId.includes('nordschleife') || opts.circuitId.includes('combined') || opts.circuitId.includes('gesamtstrecke')
    ? 480
    : 280;
  const trunkGeo = trackD(new THREE.CylinderGeometry(0.32, 0.52, 4.2, 6));
  const crownGeo1 = trackD(new THREE.ConeGeometry(3.4, 7.6, 7));
  const crownGeo2 = trackD(new THREE.ConeGeometry(2.5, 6.2, 7));
  const trunkMat = trackD(new THREE.MeshStandardMaterial({ color: 0x4a3525, roughness: 0.94 }));
  const pineMat = trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 }));

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, maxTrees);
  const crowns1 = new THREE.InstancedMesh(crownGeo1, pineMat, maxTrees);
  const crowns2 = new THREE.InstancedMesh(crownGeo2, pineMat, maxTrees);
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  let placed = 0;

  for (let i = 0; i < maxTrees * 4 && placed < maxTrees; i++) {
    const s = track.samples[Math.floor(rand() * track.samples.length)];
    const side = rand() > 0.5 ? 1 : -1;
    const dist = opts.wallDist + 16 + rand() * 58;
    const x = s.x + s.rx * side * dist;
    const z = s.z + s.rz * side * dist;
    if (isTooCloseToTrack(x, z, opts.wallDist + 12) || isInsideBuildingFootprint(x, z, 8)) continue;
    const sc = 0.85 + rand() * 0.42;
    const ty = Math.min(groundY, s.y - 2.2);

    dummy.position.set(x, ty + 2.1 * sc, z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    trunks.setMatrixAt(placed, dummy.matrix);

    dummy.position.set(x, ty + 6.4 * sc, z);
    dummy.updateMatrix();
    crowns1.setMatrixAt(placed, dummy.matrix);

    dummy.position.set(x, ty + 10.6 * sc, z);
    dummy.updateMatrix();
    crowns2.setMatrixAt(placed, dummy.matrix);

    col.setRGB(
      0.13 + rand() * 0.08,
      0.24 + rand() * 0.12,
      0.12 + rand() * 0.06
    );
    crowns1.setColorAt(placed, col);
    crowns2.setColorAt(placed, col.clone().multiplyScalar(1.12));
    placed++;
  }
  trunks.count = crowns1.count = crowns2.count = placed;
  trunks.instanceMatrix.needsUpdate = true;
  crowns1.instanceMatrix.needsUpdate = true;
  crowns2.instanceMatrix.needsUpdate = true;
  if (crowns1.instanceColor) crowns1.instanceColor.needsUpdate = true;
  if (crowns2.instanceColor) crowns2.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  crowns1.computeBoundingSphere();
  crowns2.computeBoundingSphere();
  group.add(trunks, crowns1, crowns2);
}

export function buildNurburgringEnvironment(opts: NurburgringEnvOptions): void {
  buildEifelEmbankments(opts);
  buildRingRaceControlTower(opts);
  buildBurgNurburgCastle(opts);
  buildNurburgringGantriesAndBoards(opts);
  buildEifelHillsAndSpruceForest(opts);
}
