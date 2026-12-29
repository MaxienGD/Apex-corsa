import * as THREE from 'three';
import { sampleAtT, TrackData, TracksidePlacement } from './trackMath';
import { WeatherMode } from './types';
import {
  createCornerSignTexture,
  createGroundTexture,
  createRunoffTexture,
  createSponsorBoardTexture,
} from './textures';

export interface MontrealEnvOptions {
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

/**
 * Generates a crisp procedural office-tower glass facade texture with mullions,
 * varied sunlit sky reflections, and glowing interior windows at night.
 */
function createSkylineFacadeTexture(
  baseHex: string,
  glassHex: string,
  litHex: string,
  isNight: boolean,
  maxAniso: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, c.width, c.height);

  const cols = 16;
  const rows = 44;
  const padX = 3;
  const padY = 3;
  const cw = (c.width - padX * (cols + 1)) / cols;
  const rh = (c.height - padY * (rows + 1)) / rows;

  for (let r = 0; r < rows; r++) {
    if (r === 12 || r === 26 || r === 38) {
      ctx.fillStyle = '#182230';
      ctx.fillRect(0, padY + r * (rh + padY) - 1, c.width, rh + 2);
      continue;
    }
    for (let col = 0; col < cols; col++) {
      const hash = Math.sin(r * 127.1 + col * 311.7) * 43758.5453;
      const f = hash - Math.floor(hash);
      const x = padX + col * (cw + padX);
      const y = padY + r * (rh + padY);
      if (isNight) {
        ctx.fillStyle = f > 0.6 ? litHex : f > 0.34 ? '#1e324a' : '#0c1626';
      } else {
        ctx.fillStyle = f > 0.78 ? '#94bad4' : f > 0.28 ? glassHex : '#2a4158';
      }
      ctx.fillRect(x, y, cw, rh);
      if (!isNight && f > 0.5) {
        ctx.fillStyle = 'rgba(255,255,255,0.09)';
        ctx.fillRect(x, y, cw, 1.5);
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

/**
 * Generates the iconic white painted "WELCOME TO QUÉBEC / MUR DES CHAMPIONS" concrete wall texture
 * complete with maple-leaf accents, subtle concrete joints, and weathered lower tire rub marks.
 */
function createWallOfChampionsTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 192;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical concrete block panel joints
  ctx.strokeStyle = 'rgba(100,116,139,0.28)';
  ctx.lineWidth = 3;
  for (let x = 128; x < w; x += 128) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }

  // Crimson Québec / Canadian top coping band & subtle bottom road-scuff wear
  ctx.fillStyle = '#d91f26';
  ctx.fillRect(0, 0, w, 24);
  const scuff = ctx.createLinearGradient(0, h * 0.62, 0, h);
  scuff.addColorStop(0, 'rgba(30,41,59,0)');
  scuff.addColorStop(1, 'rgba(30,41,59,0.34)');
  ctx.fillStyle = scuff;
  ctx.fillRect(0, h * 0.62, w, h * 0.38);

  // Québec blue lower accent trim stripe
  ctx.fillStyle = '#003da5';
  ctx.fillRect(0, h - 22, w, 12);

  // Stylized Canadian maple leaf emblem flanking both sides of the message
  const drawLeaf = (cx: number, cy: number, s: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = '#d91f26';
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.lineTo(s * 0.22, -s * 0.32);
    ctx.lineTo(s * 0.68, -s * 0.52);
    ctx.lineTo(s * 0.45, -s * 0.05);
    ctx.lineTo(s * 0.78, s * 0.14);
    ctx.lineTo(s * 0.28, s * 0.38);
    ctx.lineTo(s * 0.1, s * 0.42);
    ctx.lineTo(s * 0.08, s * 0.85);
    ctx.lineTo(-s * 0.08, s * 0.85);
    ctx.lineTo(-s * 0.1, s * 0.42);
    ctx.lineTo(-s * 0.28, s * 0.38);
    ctx.lineTo(-s * 0.78, s * 0.14);
    ctx.lineTo(-s * 0.45, -s * 0.05);
    ctx.lineTo(-s * 0.68, -s * 0.52);
    ctx.lineTo(-s * 0.22, -s * 0.32);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  drawLeaf(82, h * 0.54, 42);
  drawLeaf(w - 82, h * 0.54, 42);

  ctx.fillStyle = '#0f172a';
  ctx.font = '800 58px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('WELCOME TO QUÉBEC', w * 0.5, h * 0.48);

  ctx.fillStyle = '#b91c1c';
  ctx.font = '700 22px "Chakra Petch", sans-serif';
  ctx.fillText('MUR DES CHAMPIONS  ·  WALL OF CHAMPIONS', w * 0.5, h * 0.77);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

/** Smooth deterministic ridge erosion displacement for Mont Royal & South Shore hills. */
function erosionHeight(x: number, z: number): number {
  const w1 = Math.sin(x * 0.008 + Math.cos(z * 0.007) * 1.4);
  const w2 = Math.cos(z * 0.01 - Math.sin(x * 0.009) * 1.2);
  const w3 = Math.sin((x + z) * 0.017 + 0.7) * 0.42;
  const ridge = 1.0 - Math.abs(w1 * 0.5 + w2 * 0.5);
  return Math.max(0, ridge * ridge * 0.9 + w3 * 0.22);
}

/** Helper to turn a 2D closed list of [x, z] world points into an extruded horizontal landmass. */
function buildLandmassGeo(
  pts: Array<[number, number]>,
  depth: number,
  bevelSize: number,
  holes?: Array<Array<[number, number]>>
): THREE.ExtrudeGeometry {
  // Shape uses (sx = x, sy = -z) so after rotateX(-Math.PI / 2), world (x, z) matches directly!
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], -pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    shape.lineTo(pts[i][0], -pts[i][1]);
  }
  shape.closePath();

  if (holes) {
    for (const holePts of holes) {
      const hole = new THREE.Path();
      hole.moveTo(holePts[0][0], -holePts[0][1]);
      for (let i = 1; i < holePts.length; i++) {
        hole.lineTo(holePts[i][0], -holePts[i][1]);
      }
      hole.closePath();
      shape.holes.push(hole);
    }
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevelSize > 0,
    bevelThickness: Math.min(0.45, bevelSize * 0.2),
    bevelSize,
    bevelSegments: 2,
    curveSegments: 12,
  });
  geo.rotateX(-Math.PI / 2);

  // Shift geometry vertically so its exact top face sits cleanly at local y = 0!
  geo.computeBoundingBox();
  if (geo.boundingBox) {
    geo.translate(0, -geo.boundingBox.max.y, 0);
  }

  // Normalize world-scaled UVs on top faces (1x1 repeat on texture gives lush organic grass, zero grid plaid!)
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) * 0.008, pos.getZ(i) * 0.008);
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a spline-conforming horizontal ribbon following `track.samples` from `tStart` to `tEnd`,
 * so gravel beds and asphalt aprons hug curved braking zones smoothly without boxy protruding corners.
 */
function buildCurvedOffsetRibbon(
  track: TrackData,
  tStart: number,
  tEnd: number,
  side: 1 | -1,
  innerOff: number,
  outerOff: number,
  yOffset: number,
  segs: number
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const f = i / segs;
    const t = (tStart + (tEnd - tStart) * f + 1) % 1;
    const s = sampleAtT(track, t);
    const x0 = s.x + s.rx * side * innerOff;
    const z0 = s.z + s.rz * side * innerOff;
    const x1 = s.x + s.rx * side * outerOff;
    const z1 = s.z + s.rz * side * outerOff;
    const y = s.y + yOffset;
    positions.push(x0, y, z0, x1, y, z1);
    uvs.push(0, f * 6, 1, f * 6);
    if (i < segs) {
      const b = i * 2;
      if (side > 0) {
        indices.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
      } else {
        indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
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

/** Island shoreline polygon around Île Notre-Dame enclosing Circuit Gilles-Villeneuve, Basin & Casino. */
const ILE_NOTRE_DAME_PTS: Array<[number, number]> = [
  [-338, 52],
  [-332, 18],
  [-294, -22],
  [-232, -68],
  [-168, -102],
  [-92, -138],
  [8, -158],
  [118, -168],
  [218, -148],
  [292, -106],
  [352, -48],
  [418, 2],
  [468, 42],
  [482, 86],
  [456, 134],
  [398, 208],
  [296, 232],
  [168, 236],
  [48, 224],
  [-32, 162],
  [-116, 128],
  [-212, 138],
  [-288, 132],
  [-326, 98],
];

/** Carved straight Bassin Olympique hole matching the real rowing basin parallel to Droit du Casino. */
const BASSIN_OLYMPIQUE_HOLE: Array<[number, number]> = [
  [54, 136],
  [372, 136],
  [372, 184],
  [54, 184],
];

/** Carved organic infield lagoon inside Île Notre-Dame parkland. */
const INFIELD_LAGOON_HOLE: Array<[number, number]> = [
  [-118, -6],
  [-86, -24],
  [-42, -22],
  [-12, -2],
  [-20, 22],
  [-68, 28],
  [-112, 16],
];

/** Neighboring wooded Île Sainte-Hélène holding the Biosphère museum across the north channel. */
const ILE_SAINTE_HELENE_PTS: Array<[number, number]> = [
  [-410, -252],
  [-295, -238],
  [-120, -246],
  [85, -238],
  [225, -248],
  [295, -288],
  [255, -365],
  [90, -392],
  [-140, -388],
  [-345, -372],
  [-435, -312],
];

/**
 * Replaces blocky floating slabs with a continuous shimmering Saint Lawrence River,
 * raised beveled Île Notre-Dame with carved Bassin Olympique & infield lagoon holes,
 * Île Sainte-Hélène, South Shore waterfront embankment, and North Shore city waterfront.
 */
function buildMontrealIslandAndWaterways(opts: MontrealEnvOptions): void {
  const { group, groundY, weather, isNight, receiveShadow, maxAniso, trackD } = opts;
  const isWet = weather === 'wet';

  // 1. Continuous Saint Lawrence River surface below all island banks
  const waterY = groundY - 1.35;
  const waterMat = trackD(
    new THREE.MeshPhysicalMaterial({
      color: isNight ? 0x07233b : isWet ? 0x163d52 : 0x0e618f,
      roughness: 0.22,
      metalness: 0.16,
      clearcoat: 0.65,
      clearcoatRoughness: 0.18,
    })
  );
  const river = new THREE.Mesh(trackD(new THREE.PlaneGeometry(3800, 3800)), waterMat);
  river.rotation.x = -Math.PI / 2;
  river.position.set(80, waterY, 0);
  group.add(river);

  // Riprap stone seawall & lush island turf materials (repeat 1x1 because buildLandmassGeo already scales UVs!)
  const turfTex = trackD(createGroundTexture(maxAniso, '#3f7337', '#2e5829'));
  turfTex.repeat.set(1, 1);
  const islandTopMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: turfTex,
      roughness: 0.94,
      metalness: 0.0,
    })
  );
  const seawallMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0x767f8a,
      roughness: 0.92,
      metalness: 0.04,
    })
  );

  // Exact top elevation sits at groundY + 0.06 (-0.59m), safely BELOW track runoff (+0.12m) & asphalt (+0.20m)!
  const islandTopY = groundY + 0.06;
  const islandDepth = 2.4;

  // 2. Main Île Notre-Dame landmass (with carved Bassin Olympique & infield lagoon holes!)
  const notreDameGeo = trackD(
    buildLandmassGeo(ILE_NOTRE_DAME_PTS, islandDepth, 3.6, [BASSIN_OLYMPIQUE_HOLE, INFIELD_LAGOON_HOLE])
  );
  const notreDame = new THREE.Mesh(notreDameGeo, [islandTopMat, seawallMat]);
  notreDame.position.y = islandTopY;
  notreDame.receiveShadow = receiveShadow;
  group.add(notreDame);

  // 3. Île Sainte-Hélène across the north Saint Lawrence channel
  const steHeleneGeo = trackD(buildLandmassGeo(ILE_SAINTE_HELENE_PTS, islandDepth + 0.5, 4.0));
  const steHelene = new THREE.Mesh(steHeleneGeo, [islandTopMat, seawallMat]);
  steHelene.position.y = islandTopY + 0.35;
  steHelene.receiveShadow = receiveShadow;
  group.add(steHelene);

  // 4. Solid continuous South Shore waterfront deck (Saint-Lambert / Highway 20 corridor)
  const southDeck = new THREE.Mesh(
    trackD(new THREE.BoxGeometry(3600, 3.4, 1180)),
    islandTopMat
  );
  southDeck.position.set(100, waterY - 0.15, 910);
  group.add(southDeck);
  const southWall = new THREE.Mesh(trackD(new THREE.BoxGeometry(3600, 2.2, 6)), seawallMat);
  southWall.position.set(100, waterY + 0.5, 320);
  group.add(southWall);

  // Subtle Highway 20 twin asphalt ribbon along the South Shore
  const hwyMat = trackD(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.88 }));
  const hwy = new THREE.Mesh(trackD(new THREE.PlaneGeometry(2400, 18)), hwyMat);
  hwy.rotation.x = -Math.PI / 2;
  hwy.position.set(100, waterY + 1.59, 348);
  group.add(hwy);
  const median = new THREE.Mesh(
    trackD(new THREE.PlaneGeometry(2400, 2.0)),
    trackD(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 }))
  );
  median.rotation.x = -Math.PI / 2;
  median.position.set(100, waterY + 1.62, 348);
  group.add(median);

  // 5. Solid continuous North Shore Downtown Montréal waterfront deck (zero floating towers!)
  const cityPaveMat = trackD(new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.9 }));
  const northDeck = new THREE.Mesh(trackD(new THREE.BoxGeometry(4600, 6.0, 1600)), cityPaveMat);
  northDeck.position.set(80, waterY - 0.6, -1240);
  group.add(northDeck);
  const northWall = new THREE.Mesh(trackD(new THREE.BoxGeometry(4600, 3.0, 6)), seawallMat);
  northWall.position.set(80, waterY + 0.9, -440);
  group.add(northWall);

  // 6. Bassin Olympique details: concrete quay coping, floating lane buoys, starting pontoon & Boathouse!
  const quayMat = trackD(new THREE.MeshStandardMaterial({ color: 0xb6bec8, roughness: 0.86 }));
  const deckMat = trackD(new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.88 }));
  const woodMat = trackD(new THREE.MeshStandardMaterial({ color: 0x8b6747, roughness: 0.9 }));
  const whiteMat = trackD(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
  const redMat = trackD(new THREE.MeshStandardMaterial({ color: 0xd91f26, roughness: 0.42 }));

  const basinRimN = new THREE.Mesh(trackD(new THREE.BoxGeometry(330, 0.4, 4.2)), quayMat);
  basinRimN.position.set(213, groundY + 0.25, 134);
  const basinRimS = new THREE.Mesh(trackD(new THREE.BoxGeometry(330, 0.4, 5.2)), quayMat);
  basinRimS.position.set(213, groundY + 0.25, 186);
  group.add(basinRimN, basinRimS);

  // Floating lane buoys stretching cleanly down the recessed Bassin Olympique water
  const buoyGeo = trackD(new THREE.SphereGeometry(0.42, 6, 5));
  const buoyRedMat = trackD(new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.35 }));
  const buoyWhiteMat = trackD(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 }));
  const laneCount = 5;
  const buoyPerLane = 20;
  const redBuoys = new THREE.InstancedMesh(buoyGeo, buoyRedMat, laneCount * buoyPerLane);
  const whiteBuoys = new THREE.InstancedMesh(buoyGeo, buoyWhiteMat, laneCount * buoyPerLane);
  const dummy = new THREE.Object3D();
  let ri = 0;
  let wi = 0;
  for (let l = 0; l < laneCount; l++) {
    const lz = 142 + l * 8.5;
    for (let k = 0; k < buoyPerLane; k++) {
      const lx = 64 + k * 15.6;
      dummy.position.set(lx, waterY + 0.14, lz);
      dummy.scale.set(1, 0.65, 1);
      dummy.updateMatrix();
      if ((k + l) % 2 === 0) redBuoys.setMatrixAt(ri++, dummy.matrix);
      else whiteBuoys.setMatrixAt(wi++, dummy.matrix);
    }
  }
  redBuoys.count = ri;
  whiteBuoys.count = wi;
  redBuoys.instanceMatrix.needsUpdate = true;
  whiteBuoys.instanceMatrix.needsUpdate = true;
  group.add(redBuoys, whiteBuoys);

  // Olympic Rowing Start Pontoon & Boathouse Finish Tower
  const pontoon = new THREE.Mesh(trackD(new THREE.BoxGeometry(8, 0.45, 42)), woodMat);
  pontoon.position.set(58, waterY + 0.25, 160);
  group.add(pontoon);

  const boathouse = new THREE.Group();
  boathouse.position.set(380, groundY + 0.18, 160);
  const bhBase = new THREE.Mesh(trackD(new THREE.BoxGeometry(12, 5.2, 34)), deckMat);
  bhBase.position.y = 2.6;
  const bhRoof = new THREE.Mesh(trackD(new THREE.BoxGeometry(14, 0.6, 36)), redMat);
  bhRoof.position.y = 5.4;
  const tower = new THREE.Mesh(trackD(new THREE.BoxGeometry(6, 11.5, 8)), whiteMat);
  tower.position.set(-2, 5.75, 0);
  boathouse.add(bhBase, bhRoof, tower);
  group.add(boathouse);

  // 7. Arched timber pedestrian footbridge across the infield lagoon
  const footbridge = new THREE.Group();
  footbridge.position.set(-64, groundY + 0.55, 2);
  const fbDeck = new THREE.Mesh(trackD(new THREE.BoxGeometry(6.5, 0.45, 58)), woodMat);
  fbDeck.position.y = 0.7;
  const railL = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.28, 1.05, 58)), whiteMat);
  railL.position.set(-3.1, 1.35, 0);
  const railR = railL.clone();
  railR.position.x = 3.1;
  footbridge.add(fbDeck, railL, railR);
  group.add(footbridge);
}

/**
 * Adds authentic Île Notre-Dame infield park roads, fan village white hospitality marquees,
 * marshal observation posts, and light standards so the island reads as a lived-in GP venue.
 */
function buildMontrealInfieldAndRoads(opts: MontrealEnvOptions): void {
  const { track, group, wallDist, groundY, receiveShadow, trackD } = opts;

  const roadMat = trackD(new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.88 }));
  const pathMat = trackD(new THREE.MeshStandardMaterial({ color: 0xbac1c9, roughness: 0.9 }));
  const tentMat = trackD(new THREE.MeshStandardMaterial({ color: 0xf4f7fb, roughness: 0.42 }));
  const redTrimMat = trackD(new THREE.MeshStandardMaterial({ color: 0xd91f26, roughness: 0.44 }));
  const steelMat = trackD(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.72 }));

  const addRoadSeg = (x1: number, z1: number, x2: number, z2: number, w: number, mat: THREE.Material) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const mesh = new THREE.Mesh(trackD(new THREE.PlaneGeometry(w, len)), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = Math.atan2(dx, dz);
    mesh.position.set((x1 + x2) * 0.5, groundY + 0.14, (z1 + z2) * 0.5);
    mesh.receiveShadow = receiveShadow;
    group.add(mesh);
  };

  // Paved infield park access road network echoing Île Notre-Dame aerial map (IMG_6ae3152b)
  addRoadSeg(30, -58, 185, -36, 7.2, roadMat);
  addRoadSeg(185, -36, 265, 22, 7.2, roadMat);
  addRoadSeg(265, 22, 220, 78, 6.6, roadMat);
  addRoadSeg(48, 34, 220, 78, 6.8, roadMat);
  addRoadSeg(95, -48, 128, 52, 5.6, roadMat);
  addRoadSeg(165, -38, 198, 68, 5.6, roadMat);
  // Concrete promenade paths around lagoon & paddock apron
  addRoadSeg(-140, 26, -15, 36, 4.4, pathMat);
  addRoadSeg(-12, 34, 52, 34, 4.4, pathMat);
  addRoadSeg(10, -28, 118, -58, 4.4, pathMat);

  // Fan Village / Paddock Hospitality Marquee Tents clustered on Île Notre-Dame lawn
  const tents: Array<[number, number, number, number]> = [
    [68, -22, 18, 12],
    [94, -14, 14, 10],
    [138, 12, 22, 12],
    [164, 24, 14, 10],
    [206, 24, 16, 12],
    [82, 46, 16, 10],
    [12, 12, 14, 10],
    [-168, 12, 16, 12],
  ];
  for (const [tx, tz, tw, td] of tents) {
    const tG = new THREE.Group();
    tG.position.set(tx, groundY + 0.14, tz);
    const body = new THREE.Mesh(trackD(new THREE.BoxGeometry(tw, 3.8, td)), tentMat);
    body.position.y = 1.9;
    const roof = new THREE.Mesh(trackD(new THREE.ConeGeometry(Math.max(tw, td) * 0.72, 2.8, 4)), tentMat);
    roof.position.y = 5.1;
    roof.rotation.y = Math.PI * 0.25;
    roof.scale.set(tw / Math.max(tw, td), 1, td / Math.max(tw, td));
    const band = new THREE.Mesh(trackD(new THREE.BoxGeometry(tw + 0.2, 0.55, td + 0.2)), redTrimMat);
    band.position.y = 3.6;
    tG.add(body, roof, band);
    group.add(tG);
  }

  // Trackside marshal observation posts
  const marshalTs = [0.11, 0.27, 0.42, 0.56, 0.69, 0.82, 0.93];
  for (const mt of marshalTs) {
    const s = sampleAtT(track, mt);
    const side = -1;
    const off = wallDist + 3.6;
    const post = new THREE.Group();
    post.position.set(s.x + s.rx * side * off, s.y, s.z + s.rz * side * off);
    post.rotation.y = s.heading;
    const cabin = new THREE.Mesh(trackD(new THREE.BoxGeometry(2.6, 2.4, 2.6)), tentMat);
    cabin.position.y = 1.2;
    const stripe = new THREE.Mesh(trackD(new THREE.BoxGeometry(2.7, 0.35, 2.7)), redTrimMat);
    stripe.position.y = 2.2;
    post.add(cabin, stripe);
    group.add(post);
  }

  // Light poles framing the start/finish & Droit du Casino straight
  const poleCount = 14;
  for (let i = 0; i < poleCount; i++) {
    const t = i < 7 ? 0.96 + i * 0.015 : 0.78 + (i - 7) * 0.022;
    const s = sampleAtT(track, t % 1);
    const off = wallDist + 1.8;
    const pole = new THREE.Mesh(trackD(new THREE.CylinderGeometry(0.11, 0.16, 9.5, 6)), steelMat);
    pole.position.set(s.x - s.rx * off, s.y + 4.75, s.z - s.rz * off);
    group.add(pole);
    const arm = new THREE.Mesh(trackD(new THREE.BoxGeometry(2.4, 0.18, 0.4)), steelMat);
    arm.position.set(s.x - s.rx * (off - 1.1), s.y + 9.4, s.z - s.rz * (off - 1.1));
    arm.rotation.y = s.heading;
    group.add(arm);
  }
}

/**
 * Spline-conforming curved gravel traps, concrete containment lips, mixed road surface aprons,
 * and 3-tier belted red/white tire barriers hugging the exact curvature of heavy braking zones.
 */
function buildMontrealGravelAndRoadMaterials(opts: MontrealEnvOptions): void {
  const { track, group, wallDist, maxAniso, receiveShadow, trackD } = opts;

  const gravelTex = trackD(createRunoffTexture('#c4ab82', maxAniso));
  gravelTex.repeat.set(3, 1);
  const gravelMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: gravelTex,
      roughness: 0.98,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );

  const concreteTex = trackD(createRunoffTexture('#848c96', maxAniso));
  concreteTex.repeat.set(2, 1);
  const concreteMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xa2aab3,
      map: concreteTex,
      roughness: 0.9,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );

  const patchedTarmacMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0x363d47,
      roughness: 0.84,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );

  const tireRedMat = trackD(new THREE.MeshStandardMaterial({ color: 0xd91f26, roughness: 0.85 }));
  const tireWhiteMat = trackD(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.84 }));
  const tireBeltMat = trackD(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78 }));
  const tireGeo = trackD(new THREE.CylinderGeometry(0.46, 0.46, 0.48, 10));

  const addCurvedGravel = (tStart: number, tEnd: number, side: 1 | -1, innerOff: number, outerOff: number, withTires = true) => {
    const segs = 18;
    const trap = new THREE.Mesh(
      trackD(buildCurvedOffsetRibbon(track, tStart, tEnd, side, innerOff, outerOff, -0.042, segs)),
      gravelMat
    );
    trap.receiveShadow = receiveShadow;
    group.add(trap);

    // Concrete curb lip separating tarmac runoff shoulder from raked gravel bed
    const lip = new THREE.Mesh(
      trackD(buildCurvedOffsetRibbon(track, tStart, tEnd, side, innerOff - 0.35, innerOff + 0.15, -0.015, segs)),
      concreteMat
    );
    group.add(lip);

    if (withTires) {
      const stacks = Math.max(8, Math.round(Math.abs(tEnd - tStart) * 520));
      for (let i = 0; i <= stacks; i++) {
        const f = i / stacks;
        const t = (tStart + (tEnd - tStart) * f + 1) % 1;
        const s = sampleAtT(track, t);
        const off = outerOff - 0.55;
        const mat = i % 2 === 0 ? tireRedMat : tireWhiteMat;
        for (let tier = 0; tier < 3; tier++) {
          const tire = new THREE.Mesh(tireGeo, mat);
          tire.position.set(s.x + s.rx * side * off, s.y + 0.24 + tier * 0.49, s.z + s.rz * side * off);
          group.add(tire);
        }
        // Subtle dark rubber belt collar wrapping every stack for authentic F1 tire-barrier look
        const belt = new THREE.Mesh(
          trackD(new THREE.BoxGeometry(0.95, 0.14, 1.35)),
          tireBeltMat
        );
        belt.position.set(s.x + s.rx * side * (off - 0.1), s.y + 0.9, s.z + s.rz * side * (off - 0.1));
        belt.rotation.y = s.heading;
        group.add(belt);
      }
    }
  };

  const roadEdge = track.circuit.trackWidth * 0.5;
  // Curved outer gravel traps hugging exact corner arcs (zero protruding rectangular corners!)
  addCurvedGravel(0.118, 0.205, -1, roadEdge + 1.15, wallDist + 0.3, true); // Virage Senna T1–T2
  addCurvedGravel(0.285, 0.322, -1, roadEdge + 1.25, wallDist + 0.25, true); // T3–T4 chicane
  addCurvedGravel(0.415, 0.458, -1, roadEdge + 1.2, wallDist + 0.25, true); // T6–T7 chicane
  addCurvedGravel(0.582, 0.618, -1, roadEdge + 1.2, wallDist + 0.25, true); // T8–T9 chicane
  addCurvedGravel(0.688, 0.768, -1, roadEdge + 1.05, wallDist + 0.32, true); // L'Épingle T10 Hairpin

  // Curved concrete & resurfaced tarmac road aprons
  const addCurvedApron = (tStart: number, tEnd: number, side: 1 | -1, width: number, mat: THREE.Material) => {
    const slab = new THREE.Mesh(
      trackD(buildCurvedOffsetRibbon(track, tStart, tEnd, side, roadEdge + 0.08, roadEdge + width, 0.008, 12)),
      mat
    );
    slab.receiveShadow = receiveShadow;
    group.add(slab);
  };

  addCurvedApron(0.015, 0.065, 1, 2.8, concreteMat); // Pit exit concrete strip
  addCurvedApron(0.312, 0.34, 1, 2.6, patchedTarmacMat); // T4 exit asphalt apron
  addCurvedApron(0.452, 0.48, 1, 2.6, patchedTarmacMat); // T7 exit asphalt apron
  addCurvedApron(0.61, 0.638, 1, 2.7, patchedTarmacMat); // T9 exit asphalt apron
  addCurvedApron(0.815, 0.885, 1, 2.8, concreteMat); // Droit du Casino service concrete strip
  addCurvedApron(0.946, 0.968, 1, 2.5, patchedTarmacMat); // T14 entry apron beside Wall of Champions
}

/**
 * Builds the iconic Wall of Champions ("WELCOME TO QUÉBEC") hugging T14 exit,
 * and extends the yellow Pont de la Concorde steel truss bridge cleanly across the T8-T9 track
 * and north Saint Lawrence channel onto Île Sainte-Hélène.
 */
function buildWallOfChampionsAndBridge(opts: MontrealEnvOptions): void {
  const { track, group, wallDist, maxAniso, groundY, trackD } = opts;

  // 1. Wall of Champions (Québec Wall) hugging outside RIGHT of T14 exit
  const ws = sampleAtT(track, 0.962);
  const woc = new THREE.Group();
  const wOff = wallDist - 0.14;
  woc.position.set(ws.x + ws.rx * wOff, ws.y, ws.z + ws.rz * wOff);
  woc.rotation.y = ws.heading;

  const wocTex = trackD(createWallOfChampionsTexture(maxAniso));
  const wocSideMat = trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, map: wocTex, roughness: 0.44 }));
  const wocTopMat = trackD(new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.8 }));
  const wocFace = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.46, 2.05, 24)), [
    wocSideMat,
    wocSideMat,
    wocTopMat,
    wocTopMat,
    trackD(new THREE.MeshStandardMaterial({ color: 0xd91f26, roughness: 0.46 })),
    trackD(new THREE.MeshStandardMaterial({ color: 0xd91f26, roughness: 0.46 })),
  ]);
  wocFace.position.y = 1.02;
  woc.add(wocFace);

  // Red/white Tecpro cushion bumper endcap leading into the wall
  const tecRed = trackD(new THREE.MeshStandardMaterial({ color: 0xd91f26, roughness: 0.6 }));
  const tecWhite = trackD(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 }));
  for (let i = 0; i < 4; i++) {
    const cap = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.85, 1.35, 0.92)), i % 2 === 0 ? tecRed : tecWhite);
    cap.position.set(-0.22, 0.68, -12.8 - i * 0.95);
    woc.add(cap);
  }

  // Double-sided overhead T14 sign gantry
  const frameMat = trackD(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.78 }));
  const signTex = trackD(
    createCornerSignTexture('T14', 'WALL OF CHAMPIONS', '#d91f26', maxAniso, 'CIRCUIT GILLES-VILLENEUVE')
  );
  const signMat = trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, map: signTex, roughness: 0.36 }));
  const post = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.34, 4.7, 0.34)), frameMat);
  post.position.set(0.65, 2.35, 0);
  const boardBacking = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.18, 2.25, 8.6)), frameMat);
  boardBacking.position.set(-0.22, 4.35, 0);
  const bF = new THREE.Mesh(trackD(new THREE.PlaneGeometry(8.3, 2.08)), signMat);
  bF.position.set(-0.32, 4.35, 0);
  bF.rotation.y = -Math.PI / 2;
  const bB = new THREE.Mesh(trackD(new THREE.PlaneGeometry(8.3, 2.08)), signMat);
  bB.position.set(-0.12, 4.35, 0);
  bB.rotation.y = Math.PI / 2;
  woc.add(post, boardBacking, bF, bB);
  group.add(woc);

  // 2. Pont de la Concorde — yellow Montreal truss bridge connecting Île Notre-Dame to Île Sainte-Hélène
  const bs = sampleAtT(track, 0.585);
  const bridge = new THREE.Group();
  bridge.position.set(bs.x, bs.y, bs.z);
  bridge.rotation.y = bs.heading + 0.14;

  const yellowMat = trackD(new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.36, metalness: 0.64 }));
  const deckMat = trackD(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85, metalness: 0.12 }));
  const concMat = trackD(new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.9 }));

  const spanW = 195;
  const deck = new THREE.Mesh(trackD(new THREE.BoxGeometry(spanW, 1.35, 11.5)), deckMat);
  deck.position.set(-48, 8.6, 0);
  bridge.add(deck);

  for (const zs of [-5.9, 5.9]) {
    const girder = new THREE.Mesh(trackD(new THREE.BoxGeometry(spanW, 1.9, 0.85)), yellowMat);
    girder.position.set(-48, 9.2, zs);
    bridge.add(girder);
    for (let tx = -48 - spanW * 0.46; tx <= -48 + spanW * 0.46; tx += 7.5) {
      const rib = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.45, 2.8, 0.55)), yellowMat);
      rib.position.set(tx, 9.6, zs);
      rib.rotation.z = 0.36;
      bridge.add(rib);
    }
  }
  const pierOffsets = [wallDist + 6.5, -(wallDist + 6.5), -68, -118];
  for (const px of pierOffsets) {
    const pierH = 10.6;
    const pier = new THREE.Mesh(trackD(new THREE.BoxGeometry(3.4, pierH, 12.2)), concMat);
    pier.position.set(px, 3.6 - (bs.y - groundY) * 0.25, 0);
    bridge.add(pier);
  }
  group.add(bridge);
}

/**
 * Adds double-sided steel-framed Tribune identity banners mounted alongside Montreal's
 * full 3D-crowd grandstands (which are instantiated in trackModel.ts) so every major stand
 * has authentic GP naming plus cheering 3D spectators waving flags!
 */
function buildMontrealGrandstandBanners(opts: MontrealEnvOptions): void {
  const { track, group, wallDist, maxAniso, trackD } = opts;
  const steelMat = trackD(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.78 }));

  const defs: Array<[number, 1 | -1, string, string]> = [
    [0.035, -1, 'TRIBUNE 1 · START / FINISH', 'GRAND PRIX DU CANADA'],
    [0.145, -1, 'TRIBUNE SENNA 11', 'VIRAGE SENNA · T1–T2'],
    [0.195, -1, 'TRIBUNE 12', 'MONTRÉAL GRAND PRIX'],
    [0.708, -1, 'TRIBUNE 15', "L'ÉPINGLE HAIRPIN"],
    [0.742, -1, 'TRIBUNE LANCE STROLL 24', 'HAIRPIN AMPHITHEATER'],
    [0.845, -1, 'TRIBUNE 34', 'DROIT DU CASINO'],
    [0.942, -1, 'TRIBUNE 46', 'WALL OF CHAMPIONS'],
  ];

  for (const [t, side, title, sub] of defs) {
    const s = sampleAtT(track, t);
    const off = wallDist + 10.2;
    const bannerG = new THREE.Group();
    bannerG.position.set(s.x + s.rx * side * off, s.y + 10.9, s.z + s.rz * side * off);
    bannerG.rotation.y = s.heading + (side > 0 ? 0 : Math.PI);

    const frame = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.32, 1.9, 26.4)), steelMat);
    bannerG.add(frame);

    const tex = trackD(createSponsorBoardTexture(title, '#0f172a', '#ffffff', '#d91f26', maxAniso, sub));
    const mat = trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex, roughness: 0.36 }));
    const f1 = new THREE.Mesh(trackD(new THREE.PlaneGeometry(25.8, 1.72)), mat);
    f1.position.x = 0.18;
    f1.rotation.y = Math.PI / 2;
    bannerG.add(f1);
    group.add(bannerG);
  }
}

/**
 * Builds Canadian GP sponsor gantries, Speed Trap arch, and double-sided steel-framed
 * T1–T13 corner nameboards matching the official track layout.
 */
function buildMontrealGantriesAndSigns(opts: MontrealEnvOptions): void {
  const { track, group, wallDist, maxAniso, isNight, trackD } = opts;

  const steelMat = trackD(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.38, metalness: 0.8 }));
  const addGantry = (t: number, label: string, bg: string, fg: string, ac: string, sub: string) => {
    const s = sampleAtT(track, t);
    const g = new THREE.Group();
    g.position.set(s.x, s.y, s.z);
    g.rotation.y = s.heading;

    const span = wallDist * 2 + 1.8;
    for (const side of [-1, 1]) {
      const col = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.95, 7.6, 1.15)), steelMat);
      col.position.set(side * (span * 0.5), 3.8, 0);
      g.add(col);
    }
    const beam = new THREE.Mesh(trackD(new THREE.BoxGeometry(span + 1.4, 1.55, 1.1)), steelMat);
    beam.position.set(0, 7.2, 0);
    g.add(beam);

    const bTex = trackD(createSponsorBoardTexture(label, bg, fg, ac, maxAniso, sub));
    const bMat = trackD(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: bTex,
        emissive: isNight ? new THREE.Color(ac) : new THREE.Color(0x000000),
        emissiveIntensity: isNight ? 0.14 : 0,
        roughness: 0.34,
      })
    );
    const faceGeo = trackD(new THREE.PlaneGeometry(span - 1.2, 1.42));
    const f1 = new THREE.Mesh(faceGeo, bMat);
    f1.position.set(0, 7.2, -0.57);
    f1.rotation.y = Math.PI;
    const f2 = new THREE.Mesh(faceGeo, bMat);
    f2.position.set(0, 7.2, 0.57);
    g.add(f1, f2);
    group.add(g);
  };

  addGantry(0.24, 'AIR CANADA', '#0f172a', '#ffffff', '#d91f26', 'GRAND PRIX DU CANADA');
  addGantry(0.39, 'HEINEKEN 0.0', '#064e3b', '#ecfdf5', '#d91f26', 'WHEN YOU DRIVE, NEVER DRINK');
  addGantry(0.54, 'ARAMCO · F1', '#0c1e3e', '#ffffff', '#00a896', 'OFFICIAL PARTNER');
  addGantry(0.67, 'PIRELLI P ZERO', '#0b0f17', '#facc15', '#d91f26', 'APPROACHING HAIRPIN T10');
  addGantry(0.84, 'SPEED TRAP', '#701a75', '#ffffff', '#f472b6', 'DROIT DU CASINO · 335 KM/H');
  addGantry(0.915, 'DHL · CANADA', '#facc15', '#b91c1c', '#b91c1c', 'OFFICIAL LOGISTICS PARTNER');

  const cornerDefs: Array<[number, string, string, 1 | -1]> = [
    [0.135, 'T1', 'VIRAGE SENNA', -1],
    [0.185, 'T2', 'VIRAGE SENNA', -1],
    [0.3, 'T3', 'CHICANE 3–4', -1],
    [0.39, 'T5', 'SAINT LAWRENCE', -1],
    [0.44, 'T6', 'CHICANE 6–7', -1],
    [0.595, 'T8', 'PONT DE LA CONCORDE', -1],
    [0.725, 'T10', "L'ÉPINGLE HAIRPIN", -1],
    [0.805, 'T12', 'DROIT DU CASINO', -1],
    [0.94, 'T13', 'FINAL CHICANE', -1],
  ];
  for (const [t, num, name, side] of cornerDefs) {
    const s = sampleAtT(track, t);
    const signG = new THREE.Group();
    const off = wallDist + 2.4;
    signG.position.set(s.x + s.rx * side * off, s.y, s.z + s.rz * side * off);
    signG.rotation.y = s.heading + (side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);

    const postL = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.16, 2.9, 0.16)), steelMat);
    postL.position.set(-1.7, 1.45, 0);
    const postR = postL.clone();
    postR.position.x = 1.7;
    const frame = new THREE.Mesh(trackD(new THREE.BoxGeometry(4.56, 1.32, 0.14)), steelMat);
    frame.position.set(0, 2.75, 0);
    signG.add(postL, postR, frame);

    const tex = trackD(createCornerSignTexture(num, name, '#d91f26', maxAniso, 'GRAND PRIX DU CANADA'));
    const mat = trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex, roughness: 0.38 }));
    const boardF = new THREE.Mesh(trackD(new THREE.PlaneGeometry(4.4, 1.16)), mat);
    boardF.position.set(0, 2.75, 0.08);
    const boardB = new THREE.Mesh(trackD(new THREE.PlaneGeometry(4.4, 1.16)), mat);
    boardB.position.set(0, 2.75, -0.08);
    boardB.rotation.y = Math.PI;
    signG.add(boardF, boardB);
    group.add(signG);
  }
}

/**
 * Builds detailed Casino de Montréal (windowed glass curtain walls + terraces + entry plaza),
 * Biosphère geodesic dome seated on a concrete drum + interior museum floors,
 * Downtown Montréal windowed skyline silhouettes, and a seamless curved Mont Royal ridge ring.
 */
function buildMontrealLandmarksAndHills(opts: MontrealEnvOptions): void {
  const { group, groundY, rand, isNight, maxAniso, trackD } = opts;

  // 1. Casino de Montréal on Île Notre-Dame's south waterfront overlooking Bassin Olympique
  const casTex = trackD(createSkylineFacadeTexture('#e2e8f0', '#387ea8', '#fef08a', isNight, maxAniso));
  casTex.repeat.set(2, 1);
  const casGlass = trackD(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: casTex,
      roughness: 0.18,
      metalness: 0.55,
      clearcoat: 0.85,
      emissive: isNight ? new THREE.Color(0x38bdf8) : new THREE.Color(0x000000),
      emissiveIntensity: isNight ? 0.18 : 0,
    })
  );
  const casWhite = trackD(new THREE.MeshStandardMaterial({ color: 0xf4f7fb, roughness: 0.42 }));
  const plazaMat = trackD(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.82 }));

  const casino = new THREE.Group();
  casino.position.set(213, groundY + 0.12, 206);
  const plaza = new THREE.Mesh(trackD(new THREE.BoxGeometry(78, 0.45, 34)), plazaMat);
  plaza.position.y = 0.22;
  const base = new THREE.Mesh(trackD(new THREE.BoxGeometry(62, 11.5, 22)), casGlass);
  base.position.y = 6.0;
  const terrace1 = new THREE.Mesh(trackD(new THREE.BoxGeometry(65, 1.1, 24.5)), casWhite);
  terrace1.position.y = 11.8;
  const crown = new THREE.Mesh(trackD(new THREE.BoxGeometry(44, 6.8, 17)), casGlass);
  crown.position.set(3, 15.6, 0);
  const roof = new THREE.Mesh(trackD(new THREE.BoxGeometry(47, 0.9, 19.2)), casWhite);
  roof.position.set(3, 19.2, 0);
  // Signature modernist vertical concrete louver ribs along the glass facade
  for (let fx = -28; fx <= 28; fx += 8) {
    const fin = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.6, 11.8, 23.0)), casWhite);
    fin.position.set(fx, 6.1, 0);
    casino.add(fin);
  }
  const spire = new THREE.Mesh(trackD(new THREE.CylinderGeometry(0.35, 1.3, 28, 6)), casWhite);
  spire.position.set(-22, 14, 0);
  casino.add(plaza, base, terrace1, crown, roof, spire);
  group.add(casino);

  // 2. Montréal Biosphère on Île Sainte-Hélène — concrete plinth drum, interior decks & steel dome lattice
  const bioG = new THREE.Group();
  bioG.position.set(-165, groundY + 0.4, -298);
  const concMat = trackD(new THREE.MeshStandardMaterial({ color: 0xb6bec8, roughness: 0.85 }));
  const pedestal = new THREE.Mesh(trackD(new THREE.CylinderGeometry(24, 27, 6.5, 24)), concMat);
  pedestal.position.y = 3.25;
  const core = new THREE.Mesh(trackD(new THREE.CylinderGeometry(3.5, 3.8, 34, 12)), casWhite);
  core.position.y = 20;
  // Interior museum observation decks visible through the geodesic dome
  for (const dy of [12, 20, 27]) {
    const r = dy === 20 ? 15 : 11;
    const deck = new THREE.Mesh(trackD(new THREE.CylinderGeometry(r, r, 0.9, 20)), casWhite);
    deck.position.y = dy;
    bioG.add(deck);
  }
  const bioGlass = trackD(
    new THREE.MeshPhysicalMaterial({
      color: isNight ? 0x0c4a6e : 0xbae6fd,
      transparent: true,
      opacity: 0.22,
      roughness: 0.14,
      metalness: 0.35,
    })
  );
  const bioWire = trackD(
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.28, metalness: 0.88, wireframe: true })
  );
  const bioGeo = trackD(new THREE.IcosahedronGeometry(26, 2));
  const bioShell = new THREE.Mesh(bioGeo, bioGlass);
  bioShell.position.y = 24;
  const bioLattice = new THREE.Mesh(bioGeo, bioWire);
  bioLattice.position.y = 24;
  bioLattice.scale.setScalar(1.01);
  bioG.add(pedestal, core, bioShell, bioLattice);
  group.add(bioG);

  // 3. Downtown Montréal Skyline with procedural windowed facades & varied stepped silhouettes
  const facadeMats = [
    trackD(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: trackD(createSkylineFacadeTexture('#334155', '#4b7fa8', '#fde68a', isNight, maxAniso)),
        roughness: 0.34,
        metalness: 0.56,
      })
    ),
    trackD(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: trackD(createSkylineFacadeTexture('#1e293b', '#3b6c94', '#bae6fd', isNight, maxAniso)),
        roughness: 0.32,
        metalness: 0.62,
      })
    ),
    trackD(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: trackD(createSkylineFacadeTexture('#475569', '#64748b', '#fef3c7', isNight, maxAniso)),
        roughness: 0.38,
        metalness: 0.48,
      })
    ),
  ];
  const beaconMat = trackD(
    new THREE.MeshBasicMaterial({ color: 0xef4444 })
  );

  const foundationMat = trackD(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 }));
  for (let i = 0; i < 32; i++) {
    const h = 38 + rand() * 102;
    const w = 16 + rand() * 20;
    const d = 16 + rand() * 20;
    const x = -540 + i * 26 + (rand() - 0.5) * 10;
    const z = -495 - rand() * 125;
    const mat = facadeMats[i % facadeMats.length];
    const bGroup = new THREE.Group();
    bGroup.position.set(x, groundY + 0.25, z);

    // Deep concrete foundation anchor extending safely below river level
    const plinth = new THREE.Mesh(trackD(new THREE.BoxGeometry(w + 1.5, 8, d + 1.5)), foundationMat);
    plinth.position.y = -3.6;
    bGroup.add(plinth);

    const lower = new THREE.Mesh(trackD(new THREE.BoxGeometry(w, h, d)), mat);
    lower.position.y = h * 0.5;
    bGroup.add(lower);

    // Varied stepped / tapered skyscraper crowns + rooftop spires
    if (i % 3 === 0) {
      const cap = new THREE.Mesh(trackD(new THREE.BoxGeometry(w * 0.68, h * 0.16, d * 0.68)), mat);
      cap.position.y = h + h * 0.08;
      bGroup.add(cap);
    } else if (i % 3 === 1) {
      const spire = new THREE.Mesh(trackD(new THREE.CylinderGeometry(0.28, 0.7, 22, 6)), casWhite);
      spire.position.y = h + 11;
      bGroup.add(spire);
      const beacon = new THREE.Mesh(trackD(new THREE.SphereGeometry(0.95, 6, 6)), beaconMat);
      beacon.position.y = h + 22.5;
      bGroup.add(beacon);
    }
    group.add(bGroup);
  }

  // 4. Seamless smooth Mont Royal & South Shore horizon mountain ring (96 segments, zero sharp seam creases)
  const ringSegs = 96;
  const ringGeo = trackD(new THREE.CylinderGeometry(960, 1140, 140, ringSegs, 8, true));
  const pos = ringGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i); // -70 bottom to +70 top
    const pz = pos.getZ(i);
    const hNorm = (py + 70) / 140; // 0 base -> 1 crest
    const ridgeScale = 0.22 + erosionHeight(px * 0.85, pz * 0.85) * 0.82;
    pos.setY(i, -10 + hNorm * 88 * ridgeScale);
  }
  ringGeo.computeVertexNormals();
  const hillMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0x3b6337,
      roughness: 0.96,
      metalness: 0.0,
      side: THREE.BackSide,
    })
  );
  const horizonRing = new THREE.Mesh(ringGeo, hillMat);
  horizonRing.position.set(80, groundY - 6, -40);
  group.add(horizonRing);
}

/** Exact ray-casting point-in-polygon check so no tree ever floats in the Saint Lawrence River! */
function pointInPoly(x: number, z: number, poly: Array<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const zi = poly[i][1];
    const xj = poly[j][0];
    const zj = poly[j][1];
    const intersect = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Returns true for coordinates sitting inside the Saint Lawrence River channels,
 * Bassin Olympique, Casino plaza, or infield lagoon — keeping every tree cleanly on solid ground!
 */
export function isInsideMontrealWater(x: number, z: number): boolean {
  // Bassin Olympique rowing basin (with margin)
  if (x > 46 && x < 386 && z > 128 && z < 192) return true;
  // Casino footprint south of rowing basin
  if (x > 168 && x < 260 && z > 186 && z < 230) return true;
  // Infield lagoon pond (with margin)
  if (x > -126 && x < -6 && z > -30 && z < 34) return true;
  // Check exact Île Sainte-Hélène polygon (keeping Biosphère plaza clear)
  if (pointInPoly(x, z, ILE_SAINTE_HELENE_PTS)) {
    if (Math.hypot(x + 165, z + 298) < 42) return true;
    return false;
  }
  // Require strict containment inside Île Notre-Dame polygon (with inward shore margin of ~8m!)
  const offsets: Array<[number, number]> = [
    [0, 0],
    [8, 0],
    [-8, 0],
    [0, 8],
    [0, -8],
  ];
  for (const [ox, oz] of offsets) {
    if (!pointInPoly(x + ox, z + oz, ILE_NOTRE_DAME_PTS)) return true;
  }
  return false;
}

export function buildMontrealEnvironment(opts: MontrealEnvOptions): void {
  buildMontrealIslandAndWaterways(opts);
  buildMontrealInfieldAndRoads(opts);
  buildMontrealGravelAndRoadMaterials(opts);
  buildWallOfChampionsAndBridge(opts);
  buildMontrealGrandstandBanners(opts);
  buildMontrealGantriesAndSigns(opts);
  buildMontrealLandmarksAndHills(opts);
}
