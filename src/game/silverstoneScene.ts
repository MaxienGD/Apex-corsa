import * as THREE from 'three';
import { TrackData, TracksidePlacement } from './trackMath';
import { WeatherMode } from './types';
import {
  createCornerSignTexture,
  createRunwayTexture,
  createSponsorBoardTexture,
} from './textures';

export interface SilverstoneEnvOptions {
  track: TrackData;
  group: THREE.Group;
  wallDist: number;
  maxAniso: number;
  weather: WeatherMode;
  isNight: boolean;
  receiveShadow: boolean;
  pitPlacement: TracksidePlacement;
  trackD: <T extends { dispose: () => void }>(d: T) => T;
  isTooCloseToTrack: (x: number, z: number, minClearance: number) => boolean;
  isInsideBuildingFootprint: (x: number, z: number, pad?: number) => boolean;
  rand: () => number;
}

/** Builds the iconic swooping Silverstone Wing canopy roof arched cleanly above the main-straight pit garages. */
function buildSilverstoneWingCanopy(opts: SilverstoneEnvOptions): void {
  const { group, pitPlacement, maxAniso, isNight, trackD } = opts;
  const wing = new THREE.Group();
  wing.position.set(pitPlacement.x, pitPlacement.y - 0.2, pitPlacement.z);
  wing.rotation.y = pitPlacement.rotationY;

  const whiteWingMat = trackD(
    new THREE.MeshPhysicalMaterial({
      color: isNight ? 0xcbd5e1 : 0xf4f7fb,
      roughness: 0.24,
      metalness: 0.28,
      clearcoat: 0.75,
      side: THREE.DoubleSide,
    })
  );
  const darkRibMat = trackD(
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.42, metalness: 0.72 })
  );
  const blueAccentMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0x0b4ea2,
      emissive: isNight ? new THREE.Color(0x1d4ed8) : new THREE.Color(0x000000),
      emissiveIntensity: isNight ? 0.55 : 0,
      roughness: 0.35,
    })
  );

  // Undulating wave-curve metallic roof sweeping along the pit building Z axis (length ~62m)
  const segZ = 24;
  const segX = 6;
  const lenZ = 62;
  const widthX = 16.5;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iz = 0; iz <= segZ; iz++) {
    const vz = iz / segZ;
    const z = -lenZ * 0.5 + vz * lenZ;
    // Iconic dual-wave gull-wing silhouette along the pit straight
    const wave = Math.sin(vz * Math.PI * 2 - Math.PI * 0.35) * 1.45 + Math.sin(vz * Math.PI) * 1.1;
    for (let ix = 0; ix <= segX; ix++) {
      const ux = ix / segX;
      const x = -7.8 + ux * widthX;
      // Gently swoop higher toward the cantilevered track-facing edge (+X)
      const edgeLift = Math.pow(ux, 1.3) * 1.9;
      const y = 9.5 + wave * (0.45 + 0.55 * ux) + edgeLift;
      positions.push(x, y, z);
      uvs.push(ux, vz);
    }
  }

  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iz * (segX + 1) + ix;
      const b = a + 1;
      const c = a + (segX + 1);
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const roofGeo = new THREE.BufferGeometry();
  roofGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  roofGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  roofGeo.setIndex(indices);
  roofGeo.computeVertexNormals();
  wing.add(new THREE.Mesh(trackD(roofGeo), whiteWingMat));

  // Sweeping metallic edge fascia trim + structural support struts
  const strutGeo = trackD(new THREE.BoxGeometry(0.42, 4.2, 0.5));
  for (let i = 0; i <= 6; i++) {
    const vz = i / 6;
    const z = -lenZ * 0.45 + vz * (lenZ * 0.9);
    const strut = new THREE.Mesh(strutGeo, darkRibMat);
    strut.position.set(6.4, 9.2, z);
    strut.rotation.z = -0.22;
    wing.add(strut);
  }

  // Prominent illuminated track-facing royal-blue "SILVERSTONE WING" roof banner
  const wingBannerTex = trackD(
    createSponsorBoardTexture('SILVERSTONE WING', '#0b2f66', '#f8fafc', '#dc2626', maxAniso, 'BRITISH GRAND PRIX')
  );
  const wingSign = new THREE.Mesh(
    trackD(new THREE.PlaneGeometry(34, 2.0)),
    trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, map: wingBannerTex, roughness: 0.34 }))
  );
  wingSign.position.set(7.9, 10.75, 0);
  wingSign.rotation.y = Math.PI / 2;
  wing.add(wingSign);

  const lip = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.55, 0.55, lenZ + 0.6)), blueAccentMat);
  lip.position.set(8.6, 11.4, 0);
  wing.add(lip);

  group.add(wing);
}

/** Builds a detailed iconic British GP Giant Ferris Wheel overlooking the F1 Fanzone. */
function buildFerrisWheel(opts: SilverstoneEnvOptions, x: number, z: number): void {
  const { group, isNight, trackD } = opts;
  const g = new THREE.Group();
  g.position.set(x, -0.4, z);
  g.rotation.y = 0.62;

  const steelMat = trackD(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.65 }));
  const hubMat = trackD(new THREE.MeshStandardMaterial({ color: 0x0b4ea2, roughness: 0.38, metalness: 0.5 }));
  const radius = 19;
  const centerY = 23.5;

  // Dual A-frame supporting legs
  const legGeo = trackD(new THREE.BoxGeometry(0.95, 28, 0.95));
  for (const sx of [-4.2, 4.2]) {
    for (const ang of [-0.32, 0.32]) {
      const leg = new THREE.Mesh(legGeo, steelMat);
      leg.position.set(sx, 12.2, Math.sin(ang) * 7.8);
      leg.rotation.x = ang;
      g.add(leg);
    }
  }
  const plinth = new THREE.Mesh(trackD(new THREE.BoxGeometry(14, 1.4, 22)), hubMat);
  plinth.position.y = 0.7;
  g.add(plinth);

  // Twin circular rims & axle hub
  const rimGeo = trackD(new THREE.TorusGeometry(radius, 0.42, 8, 32));
  for (const sx of [-2.4, 2.4]) {
    const rim = new THREE.Mesh(rimGeo, steelMat);
    rim.position.set(sx, centerY, 0);
    rim.rotation.y = Math.PI / 2;
    g.add(rim);
  }
  const axle = new THREE.Mesh(trackD(new THREE.CylinderGeometry(1.4, 1.4, 9.6, 12)), hubMat);
  axle.rotation.z = Math.PI / 2;
  axle.position.set(0, centerY, 0);
  g.add(axle);

  // Spokes & colorful British GP gondolas
  const gondolaGeo = trackD(new THREE.BoxGeometry(2.8, 2.1, 2.0));
  const spokeGeo = trackD(new THREE.CylinderGeometry(0.14, 0.14, radius * 2, 5));
  const podColors = [0xdc2626, 0x0b4ea2, 0xf8fafc, 0xfacc15];
  const podMats = podColors.map((hex) =>
    trackD(
      new THREE.MeshStandardMaterial({
        color: hex,
        emissive: isNight ? new THREE.Color(hex) : new THREE.Color(0x000000),
        emissiveIntensity: isNight ? 0.55 : 0,
        roughness: 0.35,
      })
    )
  );
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    if (i < 8) {
      const sp = new THREE.Mesh(spokeGeo, steelMat);
      sp.position.set(0, centerY, 0);
      sp.rotation.x = a;
      g.add(sp);
    }
    const pod = new THREE.Mesh(gondolaGeo, podMats[i % podMats.length]);
    pod.position.set(0, centerY + Math.cos(a) * radius, Math.sin(a) * radius);
    g.add(pod);
  }

  group.add(g);
}

/** Builds the rich, authentic British Grand Prix airfield & countryside environment for Silverstone. */
export function buildSilverstoneEnvironment(opts: SilverstoneEnvOptions): void {
  const { track, group, wallDist, maxAniso, isNight, receiveShadow, trackD, isTooCloseToTrack, rand } = opts;

  // =====================================================================
  // 1. FORMER-RAF WWII X-SHAPED RUNWAYS & TAXIWAYS (inside the circuit!)
  // =====================================================================
  const runwayTex = trackD(createRunwayTexture(maxAniso));
  const runwayMat = trackD(
    new THREE.MeshStandardMaterial({
      color: isNight ? 0x475569 : 0xffffff,
      map: runwayTex,
      roughness: 0.92,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  const taxiMat = trackD(
    new THREE.MeshStandardMaterial({
      color: isNight ? 0x334155 : 0x939aa1,
      roughness: 0.94,
    })
  );

  // Main crisscross airfield runways strictly inside the Hamilton/Abbey/Hangar/Stowe infield
  const addRunway = (x: number, z: number, width: number, len: number, rotY: number) => {
    const r = new THREE.Mesh(trackD(new THREE.PlaneGeometry(width, len)), runwayMat);
    r.rotation.x = -Math.PI / 2;
    r.rotation.z = rotY;
    r.position.set(x, -0.34, z);
    r.receiveShadow = receiveShadow;
    group.add(r);
  };
  addRunway(148, 22, 22, 210, -0.18);
  addRunway(145, 8, 19, 178, 0.72);
  // Secondary historic northern concrete strip near National Pits / Copse
  addRunway(-6, -342, 20, 145, 1.34);

  // Concrete apron linking Fanzone & paddock
  const apron = new THREE.Mesh(trackD(new THREE.PlaneGeometry(86, 52)), taxiMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(32, -0.36, -172);
  apron.receiveShadow = receiveShadow;
  group.add(apron);

  // =====================================================================
  // 2. ICONIC SILVERSTONE WING CANOPY OVER MAIN-STRAIGHT PIT COMPLEX
  // =====================================================================
  buildSilverstoneWingCanopy(opts);

  // =====================================================================
  // 3. F1 FANZONE, GIANT FERRIS WHEEL, INFIELD LAKE & LAKESIDE PAVILION
  // =====================================================================
  buildFerrisWheel(opts, 18, -142);

  // Main Stage Truss & Festival Plaza inside Wellington / Brooklands
  const darkMat = trackD(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.48, metalness: 0.6 }));
  const redMat = trackD(new THREE.MeshStandardMaterial({ color: 0xc81e1e, roughness: 0.52 }));
  const blueMat = trackD(new THREE.MeshStandardMaterial({ color: 0x0b4ea2, roughness: 0.52 }));
  const whiteMat = trackD(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.45 }));

  const stage = new THREE.Group();
  stage.position.set(38, -0.35, -184);
  stage.rotation.y = 0.25;
  const sFloor = new THREE.Mesh(trackD(new THREE.BoxGeometry(20, 1.2, 12)), darkMat);
  sFloor.position.y = 0.6;
  const sBack = new THREE.Mesh(trackD(new THREE.BoxGeometry(20, 9.0, 1.0)), darkMat);
  sBack.position.set(0, 5.2, -5.2);
  const sScreen = new THREE.Mesh(
    trackD(new THREE.PlaneGeometry(15.5, 5.8)),
    trackD(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: trackD(createSponsorBoardTexture('BRITISH GP LIVE', '#0b1933', '#ffffff', '#ef4444', maxAniso, 'SILVERSTONE FANZONE')),
        emissive: new THREE.Color(isNight ? 0x1e3a8a : 0x000000),
        emissiveIntensity: isNight ? 0.65 : 0,
        roughness: 0.3,
      })
    )
  );
  sScreen.position.set(0, 5.4, -4.65);
  const sRoof = new THREE.Mesh(trackD(new THREE.BoxGeometry(21, 0.8, 12.6)), redMat);
  sRoof.position.y = 9.9;
  stage.add(sFloor, sBack, sScreen, sRoof);
  group.add(stage);

  // Colorful Fanzone hospitality marquees surrounding the stage
  const tentTopGeo = trackD(new THREE.ConeGeometry(4.2, 2.2, 4));
  tentTopGeo.rotateY(Math.PI / 4);
  const tentBaseGeo = trackD(new THREE.BoxGeometry(5.6, 2.8, 5.6));
  for (const [tx, tz, idx] of [
    [10, -172, 0],
    [16, -190, 1],
    [58, -176, 2],
    [56, -192, 0],
    [118, 96, 1],
    [130, 108, 2],
  ] as const) {
    if (isTooCloseToTrack(tx, tz, wallDist + 8)) continue;
    const tg = new THREE.Group();
    tg.position.set(tx, -0.35, tz);
    const tb = new THREE.Mesh(tentBaseGeo, whiteMat);
    tb.position.y = 1.4;
    const tt = new THREE.Mesh(tentTopGeo, idx === 0 ? redMat : idx === 1 ? blueMat : whiteMat);
    tt.position.y = 3.85;
    tg.add(tb, tt);
    group.add(tg);
  }

  // Calm reflective Infield Lake (west of Wellington Straight, matching British GP 2026 map)
  const lakeMat = trackD(
    new THREE.MeshPhysicalMaterial({
      color: isNight ? 0x0c2d48 : 0x1e6b91,
      roughness: 0.14,
      metalness: 0.25,
      clearcoat: 0.9,
    })
  );
  const lakeShoreMat = trackD(new THREE.MeshStandardMaterial({ color: 0xbda98a, roughness: 0.94 }));
  const addLake = (lx: number, lz: number, rx: number, rz: number, rotY: number) => {
    const shore = new THREE.Mesh(trackD(new THREE.CircleGeometry(1, 24)), lakeShoreMat);
    shore.rotation.x = -Math.PI / 2;
    shore.rotation.z = rotY;
    shore.scale.set(rx + 2.8, rz + 2.8, 1);
    shore.position.set(lx, -0.38, lz);
    const water = new THREE.Mesh(trackD(new THREE.CircleGeometry(1, 24)), lakeMat);
    water.rotation.x = -Math.PI / 2;
    water.rotation.z = rotY;
    water.scale.set(rx, rz, 1);
    water.position.set(lx, -0.32, lz);
    group.add(shore, water);
  };
  addLake(-75, -180, 26, 15, 0.35);
  addLake(164, 96, 18, 12, -0.5);

  // =====================================================================
  // 4. HILTON GARDEN INN HOTEL, LAKESIDE PAVILION & OLD NATIONAL PADDOCK
  // =====================================================================
  const glassMat = trackD(
    new THREE.MeshPhysicalMaterial({
      color: isNight ? 0x38bdf8 : 0x1f3f5e,
      emissive: isNight ? new THREE.Color(0xfef08a) : new THREE.Color(0x000000),
      emissiveIntensity: isNight ? 0.38 : 0,
      roughness: 0.14,
      metalness: 0.72,
      clearcoat: 0.85,
    })
  );
  const concreteLightMat = trackD(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.74 }));

  // Hilton Garden Inn overlooking Hamilton Straight (west side)
  const hotel = new THREE.Group();
  hotel.position.set(-64, -0.35, 58);
  const hBody = new THREE.Mesh(trackD(new THREE.BoxGeometry(20, 15.5, 44)), concreteLightMat);
  hBody.position.y = 7.75;
  const hWin = new THREE.Mesh(trackD(new THREE.BoxGeometry(20.4, 9.5, 40)), glassMat);
  hWin.position.y = 8.4;
  const hRoof = new THREE.Mesh(trackD(new THREE.BoxGeometry(21.4, 1.4, 45.4)), darkMat);
  hRoof.position.y = 16.0;
  const hSign = new THREE.Mesh(
    trackD(new THREE.PlaneGeometry(24, 2.2)),
    trackD(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: trackD(createSponsorBoardTexture('SILVERSTONE HOTEL', '#0f172a', '#ffffff', '#38bdf8', maxAniso, 'HAMILTON STRAIGHT')),
        roughness: 0.36,
      })
    )
  );
  hSign.position.set(10.35, 13.8, 0);
  hSign.rotation.y = Math.PI / 2;
  hotel.add(hBody, hWin, hRoof, hSign);
  group.add(hotel);

  // Lakeside VIP Hospitality Pavilion beside the Vale/Club pond
  const lakeside = new THREE.Group();
  lakeside.position.set(154, -0.35, 72);
  lakeside.rotation.y = 0.28;
  const lkBody = new THREE.Mesh(trackD(new THREE.BoxGeometry(16, 7.6, 28)), whiteMat);
  lkBody.position.y = 3.8;
  const lkWin = new THREE.Mesh(trackD(new THREE.BoxGeometry(16.4, 4.4, 24)), glassMat);
  lkWin.position.y = 4.2;
  const lkRoof = new THREE.Mesh(trackD(new THREE.BoxGeometry(18.5, 0.7, 30.5)), blueMat);
  lkRoof.position.y = 7.9;
  lakeside.add(lkBody, lkWin, lkRoof);
  group.add(lakeside);

  // Historic National Pits Straight Support Garages
  const oldPit = new THREE.Group();
  oldPit.position.set(-116, -0.35, -280);
  oldPit.rotation.y = -0.82;
  const opMain = new THREE.Mesh(trackD(new THREE.BoxGeometry(12, 6.2, 42)), concreteLightMat);
  opMain.position.y = 3.1;
  const opRoof = new THREE.Mesh(trackD(new THREE.BoxGeometry(13.6, 0.8, 43.6)), darkMat);
  opRoof.position.y = 6.5;
  const opStripe = new THREE.Mesh(trackD(new THREE.BoxGeometry(12.3, 0.9, 42.2)), redMat);
  opStripe.position.y = 5.4;
  oldPit.add(opMain, opRoof, opStripe);
  group.add(oldPit);

  // =====================================================================
  // 5. BRITISH GP WOODLANDS CAMPSITES (bell tents & campervans outside Hangar/Stowe)
  // =====================================================================
  const campConeGeo = trackD(new THREE.ConeGeometry(1.9, 1.9, 6));
  const campColors = [0xf8fafc, 0x0b4ea2, 0xdc2626, 0xfacc15, 0x16a34a];
  const campInst = new THREE.InstancedMesh(
    campConeGeo,
    trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 })),
    72
  );
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  let cp = 0;
  for (let i = 0; i < 120 && cp < 72; i++) {
    const cluster = i % 2 === 0 ? [356, -35] : [338, 138];
    const cx = cluster[0] + (rand() - 0.5) * 68;
    const cz = cluster[1] + (rand() - 0.5) * 78;
    if (isTooCloseToTrack(cx, cz, wallDist + 16)) continue;
    dummy.position.set(cx, 0.55, cz);
    dummy.rotation.set(0, rand() * Math.PI, 0);
    dummy.scale.setScalar(0.85 + rand() * 0.45);
    dummy.updateMatrix();
    campInst.setMatrixAt(cp, dummy.matrix);
    cTmp.setHex(campColors[cp % campColors.length]);
    campInst.setColorAt(cp, cTmp);
    cp++;
  }
  campInst.count = cp;
  campInst.instanceMatrix.needsUpdate = true;
  if (campInst.instanceColor) campInst.instanceColor.needsUpdate = true;
  campInst.computeBoundingSphere();
  group.add(campInst);

  // =====================================================================
  // 6. OVERHEAD SPONSOR GANTRIES, CORNER SIGNS & DARK-HOUSING LED PANELS
  // =====================================================================
  const gantrySpecs: Array<{ t: number; label: string; sub: string; bg: string; fg: string; ac: string }> = [
    { t: 0.25, label: 'WELLINGTON', sub: 'BRITISH GRAND PRIX', bg: '#0b2f66', fg: '#ffffff', ac: '#dc2626' },
    { t: 0.51, label: 'COPSE CORNER', sub: 'SILVERSTONE GP', bg: '#0f172a', fg: '#facc15', ac: '#facc15' },
    { t: 0.635, label: 'MAGGOTTS · BECKETTS', sub: 'APEX CORSA', bg: '#7f1d1d', fg: '#ffffff', ac: '#facc15' },
    { t: 0.77, label: 'HANGAR STRAIGHT', sub: 'CORSA P ZERO', bg: '#0b0f17', fg: '#facc15', ac: '#dc2626' },
  ];
  for (const gs of gantrySpecs) {
    const s = track.samples[Math.floor(gs.t * track.samples.length) % track.samples.length];
    const br = new THREE.Group();
    br.position.set(s.x, s.y, s.z);
    br.rotation.y = s.heading;
    const span = track.circuit.trackWidth + 7.2;
    const pGeo = trackD(new THREE.BoxGeometry(0.85, 8.2, 1.0));
    for (const sd of [-1, 1]) {
      const pil = new THREE.Mesh(pGeo, darkMat);
      pil.position.set(sd * (span * 0.5), 4.1, 0);
      br.add(pil);
    }
    const beam = new THREE.Mesh(trackD(new THREE.BoxGeometry(span + 1.2, 1.55, 1.1)), darkMat);
    beam.position.set(0, 7.6, 0);
    br.add(beam);
    const tex = trackD(createSponsorBoardTexture(gs.label, gs.bg, gs.fg, gs.ac, maxAniso, gs.sub));
    const mat = trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex, roughness: 0.36 }));
    const planeGeo = trackD(new THREE.PlaneGeometry(span - 0.8, 1.4));
    const f = new THREE.Mesh(planeGeo, mat);
    f.position.set(0, 7.6, -0.57);
    f.rotation.y = Math.PI;
    const b = new THREE.Mesh(planeGeo, mat);
    b.position.set(0, 7.6, 0.57);
    br.add(f, b);
    group.add(br);
  }

  // Real-world style Silverstone painted grass turf sponsor decals beside high-speed corners!
  const turfSponsors: Array<{
    t: number;
    side: 1 | -1;
    off: number;
    w: number;
    h: number;
    label: string;
    bg: string;
    fg: string;
    ac: string;
    sub: string;
  }> = [
    { t: 0.065, side: 1, off: 26, w: 30, h: 6.2, label: 'SILVERSTONE', bg: '#0b2f66', fg: '#ffffff', ac: '#dc2626', sub: 'BRITISH GRAND PRIX' },
    { t: 0.14, side: -1, off: 26, w: 28, h: 6.0, label: 'CORSA P ZERO', bg: '#0b0f17', fg: '#facc15', ac: '#facc15', sub: 'OFFICIAL TIRE' },
    { t: 0.27, side: -1, off: 25, w: 28, h: 6.0, label: 'BRITISH GP', bg: '#b91c1c', fg: '#ffffff', ac: '#f8fafc', sub: 'NORTHAMPTONSHIRE' },
    { t: 0.45, side: 1, off: 26, w: 30, h: 6.2, label: 'VELOCE ENERGY', bg: '#0c1e3e', fg: '#ffffff', ac: '#38bdf8', sub: 'GLOBAL PARTNER' },
    { t: 0.59, side: 1, off: 27, w: 30, h: 6.2, label: 'APEX CORSA', bg: '#0f172a', fg: '#ffffff', ac: '#e10600', sub: 'GRAND PRIX SERIES' },
    { t: 0.74, side: 1, off: 26, w: 32, h: 6.4, label: 'CHRONO LAB', bg: '#064e3b', fg: '#ecfdf5', ac: '#10b981', sub: 'OFFICIAL TIMEKEEPER' },
    { t: 0.86, side: 1, off: 25, w: 28, h: 6.0, label: 'AZUR AIRWAYS', bg: '#1d4ed8', fg: '#ffffff', ac: '#facc15', sub: 'OFFICIAL AIRLINE' },
    { t: 0.96, side: 1, off: 24, w: 26, h: 5.6, label: 'SILVERSTONE', bg: '#dc2626', fg: '#ffffff', ac: '#f8fafc', sub: 'EST. 1948' },
  ];
  for (const ts of turfSponsors) {
    const s = track.samples[Math.floor(ts.t * track.samples.length) % track.samples.length];
    const tx = s.x + s.rx * ts.side * ts.off;
    const tz = s.z + s.rz * ts.side * ts.off;
    if (isTooCloseToTrack(tx, tz, wallDist + 3.5)) continue;
    const tex = trackD(createSponsorBoardTexture(ts.label, ts.bg, ts.fg, ts.ac, maxAniso, ts.sub));
    const mat = trackD(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tex,
        roughness: 0.82,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      })
    );
    const decal = new THREE.Mesh(trackD(new THREE.PlaneGeometry(ts.w, ts.h)), mat);
    decal.rotation.x = -Math.PI / 2;
    decal.rotation.z = s.heading + (ts.side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
    decal.position.set(tx, -0.37, tz);
    group.add(decal);
  }

  // Painted trackside tarmac runoff banners (flush on outer gravel/tarmac aprons of Abbey, Copse, Stowe & Club)
  for (const rt of [
    { t: 0.06, side: -1 as const, label: 'CORSA P ZERO', bg: '#0b0f17', fg: '#facc15', ac: '#facc15' },
    { t: 0.315, side: -1 as const, label: 'BRITISH GP', bg: '#0b2f66', fg: '#ffffff', ac: '#dc2626' },
    { t: 0.535, side: -1 as const, label: 'SILVERSTONE', bg: '#b91c1c', fg: '#ffffff', ac: '#f8fafc' },
    { t: 0.67, side: -1 as const, label: 'APEX CORSA', bg: '#0f172a', fg: '#ffffff', ac: '#e10600' },
    { t: 0.84, side: -1 as const, label: 'VELOCE', bg: '#0c1e3e', fg: '#ffffff', ac: '#38bdf8' },
  ]) {
    const s = track.samples[Math.floor(rt.t * track.samples.length) % track.samples.length];
    const tex = trackD(createSponsorBoardTexture(rt.label, rt.bg, rt.fg, rt.ac, maxAniso));
    const mat = trackD(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tex,
        roughness: 0.78,
        transparent: true,
        opacity: 0.92,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      })
    );
    const pad = new THREE.Mesh(trackD(new THREE.PlaneGeometry(14, 3.6)), mat);
    pad.rotation.x = -Math.PI / 2;
    pad.rotation.z = s.heading - Math.PI * 0.5;
    pad.position.set(s.x + s.rx * rt.side * 11.4, s.y - 0.045, s.z + s.rz * rt.side * 11.4);
    group.add(pad);
  }

  // Dedicated Hamilton Straight Pit Wall Sponsor Boards elevated cleanly atop the right barrier cap
  const pitWallTex = trackD(
    createSponsorBoardTexture('BRITISH GP · SILVERSTONE', '#0b2f66', '#ffffff', '#dc2626', maxAniso, 'HAMILTON STRAIGHT')
  );
  const pitWallMat = trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, map: pitWallTex, roughness: 0.36 }));
  for (let i = 0; i < 3; i++) {
    const t = 0.0 + i * 0.022;
    const s = track.samples[Math.floor(t * track.samples.length) % track.samples.length];
    const board = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.28, 1.12, 16)), pitWallMat);
    board.position.set(s.x + s.rx * (wallDist + 0.08), s.y + 2.22, s.z + s.rz * (wallDist + 0.08));
    board.rotation.y = s.heading;
    group.add(board);
  }

  // Iconic Silverstone Corner Signboards & Matte-Black Recessed FIA LED Flag Panels
  const cornerSpecs: Array<{ t: number; turn: string; name: string; side: 1 | -1; ac: string }> = [
    { t: 0.06, turn: 'T1', name: 'ABBEY', side: -1, ac: '#0b4ea2' },
    { t: 0.125, turn: 'T3', name: 'VILLAGE', side: -1, ac: '#dc2626' },
    { t: 0.16, turn: 'T4', name: 'THE LOOP', side: 1, ac: '#0b4ea2' },
    { t: 0.31, turn: 'T6', name: 'BROOKLANDS', side: 1, ac: '#dc2626' },
    { t: 0.36, turn: 'T7', name: 'LUFFIELD', side: -1, ac: '#0b4ea2' },
    { t: 0.41, turn: 'T8', name: 'WOODCOTE', side: -1, ac: '#dc2626' },
    { t: 0.535, turn: 'T9', name: 'COPSE', side: -1, ac: '#0b4ea2' },
    { t: 0.625, turn: 'T11', name: 'MAGGOTTS', side: -1, ac: '#dc2626' },
    { t: 0.675, turn: 'T12', name: 'BECKETTS', side: -1, ac: '#0b4ea2' },
    { t: 0.715, turn: 'T14', name: 'CHAPEL', side: -1, ac: '#dc2626' },
    { t: 0.84, turn: 'T15', name: 'STOWE', side: -1, ac: '#0b4ea2' },
    { t: 0.91, turn: 'T16', name: 'VALE', side: 1, ac: '#dc2626' },
    { t: 0.955, turn: 'T18', name: 'CLUB', side: -1, ac: '#0b4ea2' },
  ];
  const signPoleGeo = trackD(new THREE.CylinderGeometry(0.08, 0.1, 3.2, 6));
  const ledHousingGeo = trackD(new THREE.BoxGeometry(0.92, 0.92, 0.18));
  const ledFaceGeo = trackD(new THREE.PlaneGeometry(0.7, 0.7));
  const ledFaceMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0x052e16,
      emissive: new THREE.Color(isNight ? 0x38bdf8 : 0x22c55e),
      emissiveIntensity: isNight ? 1.05 : 0.72,
      roughness: 0.25,
    })
  );
  for (const cs of cornerSpecs) {
    const s = track.samples[Math.floor(cs.t * track.samples.length) % track.samples.length];
    const cg = new THREE.Group();
    const off = wallDist + 0.95;
    cg.position.set(s.x + s.rx * cs.side * off, s.y, s.z + s.rz * cs.side * off);
    cg.rotation.y = s.heading;
    const pole = new THREE.Mesh(signPoleGeo, darkMat);
    pole.position.y = 1.6;
    cg.add(pole);
    const tex = trackD(createCornerSignTexture(cs.turn, cs.name, cs.ac, maxAniso, 'SILVERSTONE CIRCUIT'));
    const board = new THREE.Mesh(
      trackD(new THREE.BoxGeometry(0.18, 1.12, 4.4)),
      trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex, roughness: 0.38 }))
    );
    board.position.set(0, 2.95, 0);
    cg.add(board);

    const mg = new THREE.Group();
    mg.position.set(s.x - s.rx * cs.side * (wallDist + 0.35), s.y + 2.35, s.z - s.rz * cs.side * (wallDist + 0.35));
    mg.rotation.y = s.heading;
    const mPole = new THREE.Mesh(trackD(new THREE.CylinderGeometry(0.06, 0.08, 2.4, 5)), darkMat);
    mPole.position.y = -1.2;
    const mHousing = new THREE.Mesh(ledHousingGeo, darkMat);
    const mFace = new THREE.Mesh(ledFaceGeo, ledFaceMat);
    mFace.position.set(0, 0, -0.095);
    mFace.rotation.y = Math.PI;
    mg.add(mPole, mHousing, mFace);
    group.add(cg, mg);
  }
}
