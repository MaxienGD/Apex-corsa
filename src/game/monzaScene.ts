import * as THREE from 'three';
import { sampleAtT, TrackData, TracksidePlacement } from './trackMath';
import { WeatherMode } from './types';
import {
  createCornerSignTexture,
  createGroundTexture,
  createRunoffTexture,
  createSponsorBoardTexture,
} from './textures';

export interface MonzaEnvOptions {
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

function createMonzaTifosiBannerTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  // Italian tricolor banner framing Monza Temple of Speed text
  ctx.fillStyle = '#008c45';
  ctx.fillRect(0, 0, 260, 192);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(260, 0, 504, 192);
  ctx.fillStyle = '#cd212a';
  ctx.fillRect(764, 0, 260, 192);

  ctx.fillStyle = '#111827';
  ctx.font = '900 58px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MONZA', 512, 74);
  ctx.fillStyle = '#cd212a';
  ctx.font = '800 28px system-ui, sans-serif';
  ctx.fillText('TEMPIO DELLA VELOCITÀ', 512, 134);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

/**
 * Autodromo Nazionale Monza — Parco di Monza ("Temple of Speed")
 * Builds the historic banked Sopraelevata arches, iconic Tifosi crimson grandstands,
 * raked gravel runoff traps, umbrella pines, Italian tricolor portals & stone park walls.
 */
export function buildMonzaEnvironment(opts: MonzaEnvOptions): void {
  const {
    track,
    group,
    wallDist,
    maxAniso,
    isNight,
    receiveShadow,
    pitPlacement,
    groundY,
    trackD,
    isTooCloseToTrack,
    isInsideBuildingFootprint,
    rand,
  } = opts;
  const samples = track.samples;
  const halfW = track.circuit.trackWidth * 0.5;
  const dummy = new THREE.Object3D();

  const concreteMat = trackD(new THREE.MeshStandardMaterial({ color: 0xbab4a8, roughness: 0.92 }));
  const brickArchMat = trackD(new THREE.MeshStandardMaterial({ color: 0x9c6e58, roughness: 0.9 }));
  const crimsonMat = trackD(new THREE.MeshStandardMaterial({ color: 0xc8102e, roughness: 0.5 }));
  const greenTriMat = trackD(new THREE.MeshStandardMaterial({ color: 0x008c45, roughness: 0.55 }));
  const whiteMat = trackD(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.48 }));
  const darkRoofMat = trackD(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.35 }));
  const glassMat = trackD(new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.16, metalness: 0.65 }));
  const steelMat = trackD(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.4, metalness: 0.72 }));

  // 1. Historic Monza Gravel Runoff Traps at Rettifilo (T1), Roggia (T4), Lesmos, Ascari & Parabolica
  const gravelTex = trackD(createRunoffTexture('#cbbba0', maxAniso));
  gravelTex.repeat.set(6, 2);
  const gravelMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: gravelTex,
      roughness: 0.98,
      metalness: 0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  const gravelZones: Array<{ startT: number; endT: number; side: 1 | -1; extraW: number }> = [
    { startT: 0.10, endT: 0.18, side: -1, extraW: 11 }, // Rettifilo outside
    { startT: 0.31, endT: 0.39, side: -1, extraW: 12 }, // Roggia
    { startT: 0.41, endT: 0.50, side: -1, extraW: 10 }, // Lesmo 1 & 2
    { startT: 0.65, endT: 0.74, side: 1, extraW: 13 },  // Ascari
    { startT: 0.78, endT: 0.88, side: -1, extraW: 14 }, // Parabolica (Curva Alboreto)
  ];
  for (const gz of gravelZones) {
    const startIdx = Math.floor(gz.startT * samples.length);
    const endIdx = Math.floor(gz.endT * samples.length);
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    let count = 0;
    for (let i = startIdx; i <= endIdx; i++) {
      const s = samples[i % samples.length];
      const dIn = halfW + 1.8;
      const dOut = wallDist + gz.extraW;
      positions.push(s.x + s.rx * gz.side * dIn, s.y - 0.05, s.z + s.rz * gz.side * dIn);
      uvs.push(0, count * 0.14);
      positions.push(s.x + s.rx * gz.side * dOut, s.y - 0.05, s.z + s.rz * gz.side * dOut);
      uvs.push(1, count * 0.14);
      count++;
    }
    for (let k = 0; k < count - 1; k++) {
      const b = k * 2;
      if (gz.side > 0) {
        indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      } else {
        indices.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
      }
    }
    const gGeo = new THREE.BufferGeometry();
    gGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    gGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    gGeo.setIndex(indices);
    gGeo.computeVertexNormals();
    trackD(gGeo);
    const gMesh = new THREE.Mesh(gGeo, gravelMat);
    gMesh.receiveShadow = receiveShadow;
    group.add(gMesh);
  }

  // 2. Iconic Monza Historic Brick-Arch Old Banking (Sopraelevata) Monument
  const bankingGroup = new THREE.Group();
  const bankBase = sampleAtT(track, 0.87);
  const bankDist = wallDist + 36;
  const bx = bankBase.x + bankBase.rx * bankDist;
  const bz = bankBase.z + bankBase.rz * bankDist;
  if (!isTooCloseToTrack(bx, bz, wallDist + 20)) {
    bankingGroup.position.set(bx, groundY, bz);
    bankingGroup.rotation.y = bankBase.heading + 0.28;
    const deckGeo = trackD(new THREE.BoxGeometry(11, 2.2, 118));
    const deck = new THREE.Mesh(deckGeo, concreteMat);
    deck.position.set(0, 12.5, 0);
    deck.rotation.z = 0.56; // steep iconic banking angle!
    deck.castShadow = true;
    deck.receiveShadow = receiveShadow;
    bankingGroup.add(deck);

    // Tall concrete & brick support piers matching Monza's iconic viaduct arches
    const pierGeo = trackD(new THREE.BoxGeometry(3.2, 16, 4.4));
    for (let z = -50; z <= 50; z += 20) {
      const pier = new THREE.Mesh(pierGeo, brickArchMat);
      pier.position.set(2.4, 7.6, z);
      pier.castShadow = true;
      bankingGroup.add(pier);
      const colLow = new THREE.Mesh(trackD(new THREE.BoxGeometry(2.6, 10, 3.8)), concreteMat);
      colLow.position.set(-3.4, 4.8, z);
      bankingGroup.add(colLow);
    }
    group.add(bankingGroup);
  }

  // 3. Tifosi Crimson & Tricolor Covered Grandstands along Rettifilo & Pit Straight
  const pitSp = sampleAtT(track, pitPlacement.t);
  const pitSide: 1 | -1 =
    (pitPlacement.x - pitSp.x) * pitSp.rx + (pitPlacement.z - pitSp.z) * pitSp.rz >= 0 ? 1 : -1;
  const standDefs = [
    { t: 0.96, side: -pitSide as 1 | -1, len: 92 },
    { t: 0.04, side: -pitSide as 1 | -1, len: 80 },
    { t: 0.14, side: -1 as 1 | -1, len: 56 },
    { t: 0.69, side: -1 as 1 | -1, len: 64 },
    { t: 0.84, side: 1 as 1 | -1, len: 58 },
  ];
  const crowdColors = [0xdc2626, 0xef4444, 0xf8fafc, 0x008c45, 0xfacc15, 0x1e293b];
  const specGeo = trackD(new THREE.BoxGeometry(0.65, 1.05, 0.55));
  const specMat = trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }));
  const crowdList: Array<{ x: number; y: number; z: number; ry: number; c: number }> = [];

  for (const sd of standDefs) {
    const sp = sampleAtT(track, sd.t);
    const sx = sp.x + sp.rx * sd.side * (wallDist + 13.5);
    const sz = sp.z + sp.rz * sd.side * (wallDist + 13.5);
    if (isTooCloseToTrack(sx, sz, wallDist + 8) || isInsideBuildingFootprint(sx, sz, 2)) continue;
    const sg = new THREE.Group();
    sg.position.set(sx, sp.y, sz);
    sg.rotation.y = sp.heading + (sd.side > 0 ? Math.PI : 0);

    // Base plinth + stepped seating bowl + crimson fascia canopy
    const base = new THREE.Mesh(trackD(new THREE.BoxGeometry(11, 1.8, sd.len)), concreteMat);
    base.position.set(0, 0.9, 0);
    base.receiveShadow = receiveShadow;
    sg.add(base);

    for (let tier = 0; tier < 5; tier++) {
      const step = new THREE.Mesh(trackD(new THREE.BoxGeometry(2.1, 1.2 + tier * 0.95, sd.len - 2)), concreteMat);
      step.position.set(3.8 - tier * 1.9, (1.2 + tier * 0.95) * 0.5 + 1.4, 0);
      sg.add(step);
      const count = Math.floor(sd.len / 2.6);
      for (let k = 0; k < count; k++) {
        if (rand() < 0.14) continue;
        const localZ = -sd.len * 0.45 + (k / Math.max(1, count - 1)) * sd.len * 0.9;
        const localX = 3.8 - tier * 1.9;
        const worldPt = new THREE.Vector3(localX, 1.4 + 1.2 + tier * 0.95 + 0.5, localZ);
        worldPt.applyAxisAngle(new THREE.Vector3(0, 1, 0), sg.rotation.y);
        crowdList.push({
          x: sg.position.x + worldPt.x,
          y: sg.position.y + worldPt.y,
          z: sg.position.z + worldPt.z,
          ry: sg.rotation.y,
          c: crowdColors[Math.floor(rand() * crowdColors.length)],
        });
      }
    }

    const roof = new THREE.Mesh(trackD(new THREE.BoxGeometry(13.5, 0.65, sd.len + 2)), darkRoofMat);
    roof.position.set(-0.6, 10.6, 0);
    roof.rotation.z = -0.14;
    roof.castShadow = true;
    sg.add(roof);

    const fascia = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.45, 1.35, sd.len + 2)), crimsonMat);
    fascia.position.set(6.0, 9.85, 0);
    sg.add(fascia);

    // Steel columns supporting Monza grandstand canopy
    for (let pz = -sd.len * 0.46; pz <= sd.len * 0.46; pz += 14) {
      const col = new THREE.Mesh(trackD(new THREE.CylinderGeometry(0.24, 0.28, 10.5, 8)), steelMat);
      col.position.set(-4.8, 5.25, pz);
      sg.add(col);
    }

    // Tricolor strip across front wall
    const wallTri = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.35, 1.4, sd.len - 2)), greenTriMat);
    wallTri.position.set(5.45, 1.4, 0);
    sg.add(wallTri);
    group.add(sg);
  }

  if (crowdList.length > 0) {
    const inst = new THREE.InstancedMesh(specGeo, specMat, crowdList.length);
    const colTmp = new THREE.Color();
    crowdList.forEach((p, idx) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.ry, 0);
      dummy.scale.set(1, 0.9 + (idx % 3) * 0.08, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
      colTmp.setHex(p.c);
      inst.setColorAt(idx, colTmp);
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    group.add(inst);
  }

  // 4. Overhead Italian Tricolor Monza Bridge Banner & Corner Signposts
  const bannerTex = trackD(createMonzaTifosiBannerTexture(maxAniso));
  const bannerMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: bannerTex,
      roughness: 0.42,
      emissive: isNight ? new THREE.Color(0x221111) : new THREE.Color(0x000000),
    })
  );
  for (const tBridge of [0.22, 0.56]) {
    const bs = sampleAtT(track, tBridge);
    const bridge = new THREE.Group();
    bridge.position.set(bs.x, bs.y, bs.z);
    bridge.rotation.y = bs.heading;
    const spanW = wallDist * 2 + 5;
    for (const s of [-1, 1]) {
      const tower = new THREE.Mesh(trackD(new THREE.BoxGeometry(2.2, 8.8, 3.2)), whiteMat);
      tower.position.set(s * (spanW * 0.5), 4.4, 0);
      bridge.add(tower);
    }
    const deck = new THREE.Mesh(trackD(new THREE.BoxGeometry(spanW, 2.1, 3.4)), bannerMat);
    deck.position.set(0, 7.6, 0);
    bridge.add(deck);
    group.add(bridge);
  }

  // Monza Glass VIP Paddock Hospitality Pavilion behind pits
  const vipPt = sampleAtT(track, 0.01);
  const vx = vipPt.x + vipPt.rx * pitSide * (wallDist + 32);
  const vz = vipPt.z + vipPt.rz * pitSide * (wallDist + 32);
  if (!isTooCloseToTrack(vx, vz, wallDist + 18)) {
    const vip = new THREE.Group();
    vip.position.set(vx, groundY, vz);
    vip.rotation.y = vipPt.heading;
    const body = new THREE.Mesh(trackD(new THREE.BoxGeometry(16, 12, 46)), whiteMat);
    body.position.set(0, 6, 0);
    vip.add(body);
    const glass = new THREE.Mesh(trackD(new THREE.BoxGeometry(16.4, 5.2, 42)), glassMat);
    glass.position.set(0, 8.2, 0);
    vip.add(glass);
    const trim = new THREE.Mesh(trackD(new THREE.BoxGeometry(17.2, 0.9, 47)), crimsonMat);
    trim.position.set(0, 12.1, 0);
    vip.add(trim);
    group.add(vip);
  }

  // Corner sponsor/sector signboards for Parco di Monza identity
  const boardTexA = trackD(createSponsorBoardTexture('MONZA · ITALIA', '#008c45', '#ffffff', '#cd212a', maxAniso));
  const boardTexB = trackD(createSponsorBoardTexture('PARCO DI MONZA', '#cd212a', '#ffffff', '#008c45', maxAniso));
  const boardGeo = trackD(new THREE.BoxGeometry(0.4, 2.1, 10.5));
  const cornerMarks: Array<{ t: number; label: string }> = [
    { t: 0.12, label: 'T1 RETTIFILO' },
    { t: 0.34, label: 'T4 ROGGIA' },
    { t: 0.44, label: 'LESMO' },
    { t: 0.67, label: 'ASCARI' },
    { t: 0.82, label: 'PARABOLICA' },
  ];
  for (let idx = 0; idx < cornerMarks.length; idx++) {
    const cm = cornerMarks[idx];
    const cs = sampleAtT(track, cm.t);
    const side = cs.curvature >= 0 ? -1 : 1;
    const signTex = trackD(createCornerSignTexture(cm.label, '#cd212a', '#ffffff', maxAniso));
    const signMat = trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, map: signTex, roughness: 0.4 }));
    const board = new THREE.Mesh(
      boardGeo,
      idx % 2 === 0
        ? trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, map: boardTexA, roughness: 0.45 }))
        : trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, map: boardTexB, roughness: 0.45 }))
    );
    board.position.set(cs.x + cs.rx * side * (wallDist + 2.8), cs.y + 1.5, cs.z + cs.rz * side * (wallDist + 2.8));
    board.rotation.y = cs.heading;
    group.add(board);

    const cornerSign = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.25, 1.4, 4.2)), signMat);
    cornerSign.position.set(cs.x + cs.rx * side * (wallDist + 3.0), cs.y + 3.6, cs.z + cs.rz * side * (wallDist + 3.0));
    cornerSign.rotation.y = cs.heading;
    group.add(cornerSign);
  }

  // 5. Lush Italian Umbrella Pines (Pinus pinea) giving Monza its unmistakable aerial skyline
  const pineTrunkGeo = trackD(new THREE.CylinderGeometry(0.32, 0.48, 12.5, 7));
  pineTrunkGeo.translate(0, 6.25, 0);
  const pineCrownGeo = trackD(new THREE.SphereGeometry(5.6, 12, 8));
  pineCrownGeo.scale(1.2, 0.34, 1.2);
  pineCrownGeo.translate(0, 13.0, 0);

  const barkTex = trackD(createGroundTexture(maxAniso, '#5c4033', '#3e2723'));
  const pineTrunkMat = trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, map: barkTex, roughness: 0.96 }));
  const pineCrownMat = trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86 }));

  const pineCount = 95;
  const pineTrunks = new THREE.InstancedMesh(pineTrunkGeo, pineTrunkMat, pineCount);
  const pineCrowns = new THREE.InstancedMesh(pineCrownGeo, pineCrownMat, pineCount);
  let placed = 0;
  const cTmp = new THREE.Color();
  for (let attempt = 0; attempt < pineCount * 5 && placed < pineCount; attempt++) {
    const s = samples[Math.floor(rand() * samples.length)];
    const side = rand() > 0.5 ? 1 : -1;
    const dist = wallDist + 16 + rand() * 88;
    const px = s.x + s.rx * side * dist;
    const pz = s.z + s.rz * side * dist;
    if (isTooCloseToTrack(px, pz, wallDist + 13)) continue;
    if (isInsideBuildingFootprint(px, pz, 12)) continue;
    dummy.position.set(px, groundY, pz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    const sc = 0.85 + rand() * 0.55;
    dummy.scale.set(sc, sc * (0.9 + rand() * 0.3), sc);
    dummy.updateMatrix();
    pineTrunks.setMatrixAt(placed, dummy.matrix);
    pineCrowns.setMatrixAt(placed, dummy.matrix);
    cTmp.setHex([0x3b7038, 0x467e3e, 0x315f30, 0x528840][placed % 4]);
    pineCrowns.setColorAt(placed, cTmp);
    placed++;
  }
  pineTrunks.count = placed;
  pineCrowns.count = placed;
  pineTrunks.instanceMatrix.needsUpdate = true;
  pineCrowns.instanceMatrix.needsUpdate = true;
  if (pineCrowns.instanceColor) pineCrowns.instanceColor.needsUpdate = true;
  pineTrunks.computeBoundingSphere();
  pineCrowns.computeBoundingSphere();
  group.add(pineTrunks, pineCrowns);
}
