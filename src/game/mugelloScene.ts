import * as THREE from 'three';
import { sampleAtT, TrackData, TracksidePlacement } from './trackMath';
import { WeatherMode } from './types';
import {
  createCornerSignTexture,
  createRunoffTexture,
  createSponsorBoardTexture,
} from './textures';

export interface MugelloEnvOptions {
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

function createSolarRoofTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1e3a5f';
  ctx.fillRect(0, 0, 512, 256);
  // Crisp photovoltaic cell grid mirroring Mugello's iconic solar grandstand roof
  for (let y = 0; y < 256; y += 32) {
    for (let x = 0; x < 512; x += 64) {
      ctx.fillStyle = (x / 64 + y / 32) % 2 === 0 ? '#1d4ed8' : '#1e40af';
      ctx.fillRect(x + 3, y + 3, 58, 26);
      ctx.fillStyle = 'rgba(186,230,253,0.16)';
      ctx.fillRect(x + 3, y + 3, 58, 8);
    }
  }
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 508, 252);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

function createTricolorStripeTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#008c45';
  ctx.fillRect(0, 0, 256, 22);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 22, 256, 20);
  ctx.fillStyle = '#cd212a';
  ctx.fillRect(0, 42, 256, 22);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

function createTuscanHillTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#4e7337';
  ctx.fillRect(0, 0, 512, 512);
  // Subtle olive-green & warm sunlit golden-wheat patchwork fields matching aerial Mugello photo
  const swatches = ['#5b7e3e', '#466832', '#6d8a45', '#879353', '#3f5f2d', '#7c8b49'];
  for (let i = 0; i < 46; i++) {
    const x = ((i * 97) % 512) - 40;
    const y = ((i * 131) % 512) - 40;
    const w = 72 + (i % 5) * 32;
    const h = 48 + (i % 4) * 28;
    ctx.save();
    ctx.translate(x + w * 0.5, y + h * 0.5);
    ctx.rotate(((i % 7) - 3) * 0.14);
    ctx.fillStyle = swatches[i % swatches.length];
    ctx.globalAlpha = 0.52;
    ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 2);
  tex.anisotropy = Math.min(4, maxAniso);
  return tex;
}

/**
 * Grounds every undulating Tuscan hillside section of Mugello down to groundY,
 * notably supporting the 15.2m climb through Arrabbiata 1 & 2 and Scarperia.
 */
function buildMugelloEmbankments(opts: MugelloEnvOptions): void {
  const { track, group, wallDist, groundY, receiveShadow, trackD } = opts;
  const samples = track.samples;
  const n = samples.length;
  const pos: number[] = [];
  const uvs: number[] = [];
  const idx: number[] = [];

  for (const side of [-1, 1]) {
    const baseV = pos.length / 3;
    for (let i = 0; i <= n; i++) {
      const s = samples[i % n];
      const topX = s.x + s.rx * side * (wallDist + 0.12);
      const topZ = s.z + s.rz * side * (wallDist + 0.12);
      const hAbove = Math.max(0, s.y - groundY);
      const skirtOut = 4.2 + hAbove * 1.45;
      const botX = s.x + s.rx * side * (wallDist + skirtOut);
      const botZ = s.z + s.rz * side * (wallDist + skirtOut);

      pos.push(topX, s.y - 0.12, topZ);
      pos.push(botX, groundY - 0.4, botZ);
      uvs.push(i * 0.12, 1, i * 0.12, 0);

      if (i < n) {
        const i0 = baseV + i * 2;
        const i1 = i0 + 1;
        const i2 = i0 + 2;
        const i3 = i0 + 3;
        if (side > 0) idx.push(i0, i1, i2, i1, i3, i2);
        else idx.push(i0, i2, i1, i1, i2, i3);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();

  const mat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0x527538,
      roughness: 0.94,
      metalness: 0.0,
      side: THREE.DoubleSide,
    })
  );
  const mesh = new THREE.Mesh(trackD(geo), mat);
  mesh.receiveShadow = receiveShadow;
  group.add(mesh);
}

/**
 * Builds Mugello's signature wide raked Tuscan gravel traps (San Donato, Poggio Secco,
 * Casanova-Savelli, Arrabbiata 1 & 2, Correntaio, Bucine) plus iconic Italian tricolor
 * painted asphalt runoffs framing the Arrabbiata double-apex curve.
 */
function buildMugelloGravelAndArrabbiataStrip(opts: MugelloEnvOptions): void {
  const { track, group, wallDist, maxAniso, receiveShadow, trackD } = opts;
  const samples = track.samples;
  const halfW = track.circuit.trackWidth * 0.5;

  const gravelTex = trackD(createRunoffTexture('#d2c29d', maxAniso));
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

  // Outer gravel zones matching the aerial photo (side -1 = left/outer on right-handers, +1 = right/outer on left-handers)
  const gravelZones: Array<{ startT: number; endT: number; side: 1 | -1; extraW: number }> = [
    { startT: 0.095, endT: 0.165, side: -1, extraW: 15 }, // T1 San Donato giant sand trap
    { startT: 0.195, endT: 0.255, side: -1, extraW: 10 }, // T3 Poggio Secco
    { startT: 0.295, endT: 0.345, side: -1, extraW: 10 }, // T5 Borgo San Lorenzo
    { startT: 0.385, endT: 0.445, side: 1, extraW: 11 },  // T6-T7 Casanova-Savelli
    { startT: 0.455, endT: 0.590, side: -1, extraW: 16 }, // T8-T9 ARRABBIATA 1 & 2 sweeping gravel ocean
    { startT: 0.625, endT: 0.675, side: -1, extraW: 11 }, // T10 Scarperia
    { startT: 0.715, endT: 0.775, side: -1, extraW: 13 }, // T12 Correntaio
    { startT: 0.865, endT: 0.925, side: 1, extraW: 13 },  // T15 Bucine final corner
  ];

  const buildStrip = (
    startT: number,
    endT: number,
    side: 1 | -1,
    dIn: number,
    dOut: number,
    yOff: number,
    mat: THREE.Material,
    uvScaleU = 0.12
  ) => {
    const startIdx = Math.floor(startT * samples.length);
    const endIdx = Math.floor(endT * samples.length);
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    let count = 0;
    for (let i = startIdx; i <= endIdx; i++) {
      const s = samples[i % samples.length];
      positions.push(s.x + s.rx * side * dIn, s.y + yOff, s.z + s.rz * side * dIn);
      uvs.push(count * uvScaleU, 0);
      positions.push(s.x + s.rx * side * dOut, s.y + yOff - 0.04, s.z + s.rz * side * dOut);
      uvs.push(count * uvScaleU, 1);
      if (i < endIdx) {
        const k = count * 2;
        if (side > 0) indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
        else indices.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
      }
      count++;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(trackD(geo), mat);
    mesh.receiveShadow = receiveShadow;
    group.add(mesh);
  };

  for (const gz of gravelZones) {
    buildStrip(gz.startT, gz.endT, gz.side, halfW + 1.6, wallDist + gz.extraW, -0.045, gravelMat, 0.14);
  }

  // Iconic Mugello green-white-red Italian tricolor painted apron hugging BOTH edges of Arrabbiata 1 & 2!
  const triTex = trackD(createTricolorStripeTexture(maxAniso));
  triTex.repeat.set(8, 1);
  const triMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: triTex,
      roughness: 0.56,
      metalness: 0.04,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );
  buildStrip(0.452, 0.592, -1, halfW + 1.12, halfW + 2.65, 0.02, triMat, 0.06);
  buildStrip(0.452, 0.592, 1, halfW + 1.12, halfW + 2.65, 0.02, triMat, 0.06);
  // Subtle Italian tricolor edge stripes on San Donato & Bucine exits too
  buildStrip(0.095, 0.155, -1, halfW + 1.12, halfW + 2.35, 0.02, triMat, 0.06);
  buildStrip(0.875, 0.925, 1, halfW + 1.12, halfW + 2.35, 0.02, triMat, 0.06);
}

/**
 * Builds Mugello's iconic solar-paneled blue-silver main grandstand, crimson/green
 * Arrabbiata hillside terraces overlooking T8–T9, plus San Donato & Correntaio stands.
 */
function buildMugelloGrandstands(opts: MugelloEnvOptions): void {
  const { track, group, wallDist, maxAniso, isNight, groundY, trackD } = opts;

  const concreteMat = trackD(new THREE.MeshStandardMaterial({ color: 0xa6a198, roughness: 0.88 }));
  const crimsonMat = trackD(new THREE.MeshStandardMaterial({ color: 0xcd212a, roughness: 0.45 }));
  const greenMat = trackD(new THREE.MeshStandardMaterial({ color: 0x008c45, roughness: 0.48 }));
  const whiteMat = trackD(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.36 }));
  const darkSteelMat = trackD(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.48, metalness: 0.72 }));
  const solarTex = trackD(createSolarRoofTexture(maxAniso));
  const solarRoofMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: solarTex,
      roughness: 0.22,
      metalness: 0.58,
    })
  );

  const addStand = (
    t: number,
    side: 1 | -1,
    len: number,
    title: string,
    sub: string,
    outOff: number,
    useSolarRoof: boolean
  ) => {
    const s = sampleAtT(track, t);
    const stand = new THREE.Group();
    const off = wallDist + outOff;
    stand.position.set(s.x + s.rx * side * off, s.y - 0.35, s.z + s.rz * side * off);
    stand.rotation.y = s.heading + (side > 0 ? Math.PI : 0);

    const plinthH = Math.max(5, s.y - groundY + 3.2);
    const plinth = new THREE.Mesh(trackD(new THREE.BoxGeometry(15, plinthH, len)), concreteMat);
    plinth.position.set(2, -plinthH * 0.5 + 0.5, 0);
    stand.add(plinth);

    for (let row = 0; row < 6; row++) {
      const m = row % 3 === 0 ? crimsonMat : row % 3 === 1 ? whiteMat : greenMat;
      const tier = new THREE.Mesh(trackD(new THREE.BoxGeometry(2.4, 1.35, len - 2)), m);
      tier.position.set(-4.6 + row * 2.0, 1.2 + row * 1.4, 0);
      stand.add(tier);
    }

    const roof = new THREE.Mesh(
      trackD(new THREE.BoxGeometry(18.5, 0.76, len + 2.5)),
      useSolarRoof ? solarRoofMat : whiteMat
    );
    roof.position.set(0.6, 13.6, 0);
    roof.rotation.z = 0.11;
    stand.add(roof);

    const colGeo = trackD(new THREE.BoxGeometry(0.62, 14.2, 0.62));
    for (let i = -3; i <= 3; i++) {
      const col = new THREE.Mesh(colGeo, darkSteelMat);
      col.position.set(6.4, 6.8, i * (len / 7));
      stand.add(col);
    }

    // Italian tricolor parapet across lower grandstand apron
    for (const [yy, m] of [[0.92, greenMat], [0.46, whiteMat], [0.02, crimsonMat]] as const) {
      const bar = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.28, 0.42, len)), m);
      bar.position.set(-6.0, yy, 0);
      stand.add(bar);
    }

    const bannerTex = trackD(
      createSponsorBoardTexture(title, '#991b1b', '#ffffff', '#008c45', maxAniso, sub)
    );
    const banner = new THREE.Mesh(
      trackD(new THREE.PlaneGeometry(len - 2, 2.45)),
      trackD(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: bannerTex,
          emissive: isNight ? new THREE.Color(0x450a0a) : new THREE.Color(0x000000),
          emissiveIntensity: isNight ? 0.35 : 0,
          roughness: 0.34,
        })
      )
    );
    banner.position.set(-8.6, 12.2, 0);
    banner.rotation.y = -Math.PI / 2;
    stand.add(banner);

    group.add(stand);
  };

  // Iconic solar-roof main grandstand opposite the pit boxes (right/south side of main straight)
  addStand(0.015, 1, 68, 'AUTODROMO DEL MUGELLO', 'TRIBUNA CENTRALE · TOSCANA GP', 15.5, true);
  // Iconic ARRABBIATA 1 & ARRABBIATA 2 sweeping hillside grandstands above the gravel ocean!
  addStand(0.49, -1, 56, 'ARRABBIATA 1', 'CURVA LEGGENDARIA · MUGELLO', 21.0, false);
  addStand(0.555, -1, 56, 'ARRABBIATA 2', 'THE ICONIC UPHILL CREST · T9', 21.0, true);
  // San Donato T1 & Correntaio T12 tribunes
  addStand(0.115, -1, 46, 'SAN DONATO', 'CURVA 1 · HARD BRAKING', 19.5, false);
  addStand(0.735, -1, 46, 'CORRENTAIO', 'CURVA 12 · TOSCANA', 18.5, false);
}

/**
 * Adds the sprawling white paddock village & hospitality motorhome tents visible inside
 * the aerial photo between the main straight and the T14/Biondetti return run.
 */
function buildMugelloPaddockVillage(opts: MugelloEnvOptions): void {
  const { group, pitPlacement, rand, trackD } = opts;

  const tentWhiteMat = trackD(new THREE.MeshStandardMaterial({ color: 0xf4f6f9, roughness: 0.42 }));
  const tentRedMat = trackD(new THREE.MeshStandardMaterial({ color: 0xc8102e, roughness: 0.46 }));
  const tentGreenMat = trackD(new THREE.MeshStandardMaterial({ color: 0x008c45, roughness: 0.48 }));
  const padMat = trackD(new THREE.MeshStandardMaterial({ color: 0x646a73, roughness: 0.92 }));

  const village = new THREE.Group();
  village.position.set(pitPlacement.x, pitPlacement.y - 0.1, pitPlacement.z);
  village.rotation.y = pitPlacement.rotationY;

  // Tarmac paddock apron behind pits
  const pad = new THREE.Mesh(trackD(new THREE.BoxGeometry(28, 0.25, 76)), padMat);
  pad.position.set(-22, 0.02, 0);
  village.add(pad);

  // Organized grid of team hospitality awnings & trucks
  for (let row = 0; row < 2; row++) {
    for (let i = -3; i <= 3; i++) {
      const m = (i + row) % 5 === 0 ? tentRedMat : (i + row) % 4 === 0 ? tentGreenMat : tentWhiteMat;
      const w = 5.5 + rand() * 2.2;
      const d = 6.2 + rand() * 2.0;
      const h = 3.2 + rand() * 1.4;
      const awning = new THREE.Mesh(trackD(new THREE.BoxGeometry(w, h, d)), m);
      awning.position.set(-14 - row * 12, h * 0.5, i * 10);
      village.add(awning);

      // Sloped peak cap on each paddock canopy
      const cap = new THREE.Mesh(trackD(new THREE.BoxGeometry(w + 0.4, 0.35, d + 0.4)), tentWhiteMat);
      cap.position.set(-14 - row * 12, h + 0.18, i * 10);
      village.add(cap);
    }
  }
  group.add(village);
}

/**
 * Builds Mugello sponsor overhead bridges (highlighting Arrabbiata 1 & 2, San Donato,
 * Casanova-Savelli, Correntaio, Bucine) and corner nameboards for all 15 turns.
 */
function buildMugelloGantriesAndSigns(opts: MugelloEnvOptions): void {
  const { track, group, wallDist, maxAniso, isNight, trackD } = opts;
  const steelMat = trackD(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.74 })
  );
  const crimsonPillarMat = trackD(
    new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.38, metalness: 0.3 })
  );
  const greenPillarMat = trackD(
    new THREE.MeshStandardMaterial({ color: 0x008c45, roughness: 0.42, metalness: 0.25 })
  );

  const gantries: Array<{
    t: number;
    label: string;
    sub: string;
    bg: string;
    fg: string;
    ac: string;
    italianPillars?: boolean;
  }> = [
    { t: 0.088, label: 'SAN DONATO', sub: 'BREMBO BRAKING · T1', bg: '#b91c1c', fg: '#ffffff', ac: '#facc15', italianPillars: true },
    { t: 0.382, label: 'CASANOVA · SAVELLI', sub: 'T6–T7 DOWNHILL PLUNGE', bg: '#064e3b', fg: '#f8fafc', ac: '#cd212a' },
    { t: 0.468, label: 'ARRABBIATA 1', sub: 'MUGELLO · ICONIC UPHILL SWEEP', bg: '#991b1b', fg: '#ffffff', ac: '#008c45', italianPillars: true },
    { t: 0.542, label: 'ARRABBIATA 2', sub: 'SCUDERIA ROSSA · THE CREST', bg: '#0b0f17', fg: '#facc15', ac: '#cd212a', italianPillars: true },
    { t: 0.718, label: 'CORRENTAIO', sub: 'CORSA P ZERO · T12', bg: '#0b0f17', fg: '#facc15', ac: '#f8fafc' },
    { t: 0.875, label: 'BUCINE', sub: 'TUSCAN GP · FINAL CORNER', bg: '#008c45', fg: '#ffffff', ac: '#cd212a', italianPillars: true },
  ];

  const span = track.circuit.trackWidth + 6.4;
  const pillarGeo = trackD(new THREE.BoxGeometry(0.95, 9.2, 0.95));
  const beamGeo = trackD(new THREE.BoxGeometry(span + 1.6, 1.9, 1.55));
  const bannerGeo = trackD(new THREE.PlaneGeometry(span - 0.8, 1.68));

  for (const gs of gantries) {
    const s = sampleAtT(track, gs.t);
    const gg = new THREE.Group();
    gg.position.set(s.x, s.y, s.z);
    gg.rotation.y = s.heading;

    const pL = new THREE.Mesh(pillarGeo, gs.italianPillars ? greenPillarMat : steelMat);
    pL.position.set(-span * 0.5, 4.6, 0);
    const pR = new THREE.Mesh(pillarGeo, gs.italianPillars ? crimsonPillarMat : steelMat);
    pR.position.set(span * 0.5, 4.6, 0);
    gg.add(pL, pR);

    const beam = new THREE.Mesh(beamGeo, steelMat);
    beam.position.set(0, 8.45, 0);
    gg.add(beam);

    const tex = trackD(createSponsorBoardTexture(gs.label, gs.bg, gs.fg, gs.ac, maxAniso, gs.sub));
    const bMat = trackD(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tex,
        emissive: isNight ? new THREE.Color(0x111827) : new THREE.Color(0x000000),
        emissiveIntensity: isNight ? 0.35 : 0,
        roughness: 0.34,
      })
    );
    const front = new THREE.Mesh(bannerGeo, bMat);
    front.position.set(0, 8.45, -0.82);
    front.rotation.y = Math.PI;
    const back = new THREE.Mesh(bannerGeo, bMat);
    back.position.set(0, 8.45, 0.82);
    gg.add(front, back);

    group.add(gg);
  }

  // Prominent curved billboard sponsor wall standing behind the Arrabbiata 1–2 gravel ocean
  const arrabbiataAds = [
    { label: 'SCUDERIA ROSSA', sub: 'MUGELLO 1000 GP', bg: '#b91c1c', fg: '#ffffff', ac: '#facc15' },
    { label: 'ARRABBIATA 1 · 2', sub: 'AUTODROMO DEL MUGELLO', bg: '#0b0f17', fg: '#ffffff', ac: '#008c45' },
    { label: 'CORSA P ZERO', sub: 'OFFICIAL TIRE SUPPLIER', bg: '#0b0f17', fg: '#facc15', ac: '#facc15' },
    { label: 'BREMBO', sub: 'OFFICIAL BRAKING PARTNER', bg: '#991b1b', fg: '#ffffff', ac: '#f8fafc' },
    { label: 'ROLEX CHRONO', sub: 'OFFICIAL TIMEKEEPER', bg: '#064e3b', fg: '#fef3c7', ac: '#f59e0b' },
  ];
  const adMats = arrabbiataAds.map((ad) =>
    trackD(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: trackD(createSponsorBoardTexture(ad.label, ad.bg, ad.fg, ad.ac, maxAniso, ad.sub)),
        roughness: 0.36,
      })
    )
  );
  const adBoardGeo = trackD(new THREE.BoxGeometry(0.45, 3.2, 13.8));
  const adStrutGeo = trackD(new THREE.BoxGeometry(0.28, 3.6, 0.28));
  let adIdx = 0;
  for (let i = Math.floor(0.455 * track.samples.length); i < Math.floor(0.585 * track.samples.length); i += 9) {
    const s = track.samples[i];
    const outerD = wallDist + 14.5;
    const bx = s.x - s.rx * outerD;
    const bz = s.z - s.rz * outerD;
    const m = new THREE.Mesh(adBoardGeo, adMats[adIdx % adMats.length]);
    m.position.set(bx, s.y + 1.85, bz);
    m.rotation.y = s.heading;
    group.add(m);
    for (const sz of [-4.2, 4.2]) {
      const strut = new THREE.Mesh(adStrutGeo, steelMat);
      strut.position.set(bx + s.tx * sz, s.y + 0.9, bz + s.tz * sz);
      group.add(strut);
    }
    adIdx++;
  }

  // All 15 official Mugello corner nameboards
  const signs: Array<{ t: number; title: string; turn: string; side: 1 | -1 }> = [
    { t: 0.105, title: 'SAN DONATO', turn: 'T1', side: -1 },
    { t: 0.182, title: 'LUCO', turn: 'T2', side: 1 },
    { t: 0.215, title: 'POGGIO SECCO', turn: 'T3', side: -1 },
    { t: 0.285, title: 'MATERASSI', turn: 'T4', side: 1 },
    { t: 0.312, title: 'BORGO S. LORENZO', turn: 'T5', side: -1 },
    { t: 0.392, title: 'CASANOVA', turn: 'T6', side: -1 },
    { t: 0.422, title: 'SAVELLI', turn: 'T7', side: 1 },
    { t: 0.478, title: 'ARRABBIATA 1', turn: 'T8', side: -1 },
    { t: 0.552, title: 'ARRABBIATA 2', turn: 'T9', side: -1 },
    { t: 0.638, title: 'SCARPERIA', turn: 'T10', side: -1 },
    { t: 0.665, title: 'PALAGIO', turn: 'T11', side: 1 },
    { t: 0.728, title: 'CORRENTAIO', turn: 'T12', side: -1 },
    { t: 0.792, title: 'BIONDETTI 1', turn: 'T13', side: -1 },
    { t: 0.818, title: 'BIONDETTI 2', turn: 'T14', side: 1 },
    { t: 0.888, title: 'BUCINE', turn: 'T15', side: 1 },
  ];
  const postGeo = trackD(new THREE.CylinderGeometry(0.11, 0.13, 3.6, 6));
  const boardGeo = trackD(new THREE.BoxGeometry(0.24, 1.38, 4.1));
  for (const sc of signs) {
    const s = sampleAtT(track, sc.t);
    const sg = new THREE.Group();
    sg.position.set(s.x + s.rx * sc.side * (wallDist + 1.9), s.y, s.z + s.rz * sc.side * (wallDist + 1.9));
    sg.rotation.y = s.heading;
    const post = new THREE.Mesh(postGeo, steelMat);
    post.position.set(0, 1.8, 0);
    const tex = trackD(
      createCornerSignTexture(sc.turn, sc.title, '#cd212a', maxAniso, 'MUGELLO · TOSCANA')
    );
    const board = new THREE.Mesh(
      boardGeo,
      trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex, roughness: 0.36 }))
    );
    board.position.set(0, 3.25, 0);
    board.rotation.y = sc.side > 0 ? -Math.PI * 0.18 : Math.PI * 0.18;
    sg.add(post, board);
    group.add(sg);
  }
}

/**
 * Builds the lush golden-olive rolling Apennine hills surrounding Mugello, tall slender
 * Tuscan cypress tree groves, and distant terracotta Scarperia hilltop village villas.
 */
function buildTuscanHillsCypressAndVillage(opts: MugelloEnvOptions): void {
  const { track, group, groundY, maxAniso, rand, isTooCloseToTrack, isInsideBuildingFootprint, trackD } = opts;
  const { minX, maxX, minZ, maxZ } = track.bounds;
  const midX = (minX + maxX) * 0.5;
  const midZ = (minZ + maxZ) * 0.5;
  const halfSpan = Math.max(maxX - minX, maxZ - minZ) * 0.5;

  const segs = 72;
  const hillGeo = new THREE.BufferGeometry();
  const hillPos: number[] = [];
  const hillUv: number[] = [];
  const hillIdx: number[] = [];
  const innerHillR = halfSpan + 185;
  const midHillR = innerHillR + 240;
  const outerHillR = innerHillR + 520;
  for (let i = 0; i <= segs; i++) {
    const ang = (i / segs) * Math.PI * 2;
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const wave =
      Math.sin(ang * 3 + 0.9) * 18 +
      Math.cos(ang * 5 - 0.5) * 11 +
      Math.sin(ang * 8 + 1.2) * 6;
    const peakY = Math.max(20, 44 + wave);
    hillPos.push(midX + c * innerHillR, groundY - 0.8, midZ + s * innerHillR);
    hillUv.push((i / segs) * 8, 0);
    hillPos.push(midX + c * midHillR, peakY, midZ + s * midHillR);
    hillUv.push((i / segs) * 8, 0.55);
    hillPos.push(midX + c * outerHillR, groundY - 2, midZ + s * outerHillR);
    hillUv.push((i / segs) * 8, 1);
    if (i < segs) {
      const a = i * 3;
      const b = a + 3;
      hillIdx.push(a, a + 1, b, a + 1, b + 1, b);
      hillIdx.push(a + 1, a + 2, b + 1, a + 2, b + 2, b + 1);
    }
  }
  hillGeo.setAttribute('position', new THREE.Float32BufferAttribute(hillPos, 3));
  hillGeo.setAttribute('uv', new THREE.Float32BufferAttribute(hillUv, 2));
  hillGeo.setIndex(hillIdx);
  hillGeo.computeVertexNormals();
  const hillTex = trackD(createTuscanHillTexture(maxAniso));
  const hillMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: hillTex,
      roughness: 0.96,
      metalness: 0.0,
      side: THREE.DoubleSide,
    })
  );
  group.add(new THREE.Mesh(trackD(hillGeo), hillMat));

  // Signature tall slender Italian cypress trees (InstancedMesh for ultra-low draw calls!)
  const cypressCount = 190;
  const trunkGeo = trackD(new THREE.CylinderGeometry(0.18, 0.28, 2.4, 6));
  const crownGeo = trackD(new THREE.ConeGeometry(1.18, 9.8, 7));
  const trunkMat = trackD(new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.95 }));
  const crownMat = trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 }));

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, cypressCount);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, cypressCount);
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const shades = [0x244a22, 0x2b5727, 0x1f411e, 0x35642f];

  let placed = 0;
  let attempts = 0;
  while (placed < cypressCount && attempts < cypressCount * 8) {
    attempts++;
    const a = rand() * Math.PI * 2;
    const r = 105 + rand() * (halfSpan + 115);
    const tx = midX + Math.cos(a) * r;
    const tz = midZ + Math.sin(a) * r;
    if (isTooCloseToTrack(tx, tz, 29)) continue;
    if (isInsideBuildingFootprint(tx, tz, 8)) continue;

    const sc = 0.82 + rand() * 0.56;
    dummy.position.set(tx, groundY + 1.2 * sc, tz);
    dummy.scale.setScalar(sc);
    dummy.rotation.y = rand() * Math.PI * 2;
    dummy.updateMatrix();
    trunks.setMatrixAt(placed, dummy.matrix);

    dummy.position.set(tx, groundY + 6.4 * sc, tz);
    dummy.scale.set(sc * (0.88 + rand() * 0.2), sc * (0.95 + rand() * 0.28), sc * (0.88 + rand() * 0.2));
    dummy.updateMatrix();
    crowns.setMatrixAt(placed, dummy.matrix);

    col.setHex(shades[placed % shades.length]);
    crowns.setColorAt(placed, col);
    placed++;
  }
  trunks.count = placed;
  crowns.count = placed;
  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  group.add(trunks, crowns);

  // Distant Tuscan villas & terracotta Scarperia rooftops across northern backdrop
  const plasterMat = trackD(new THREE.MeshStandardMaterial({ color: 0xe6d4b3, roughness: 0.88 }));
  const stoneMat = trackD(new THREE.MeshStandardMaterial({ color: 0xd0c1a5, roughness: 0.9 }));
  const terracottaMat = trackD(new THREE.MeshStandardMaterial({ color: 0xb65536, roughness: 0.84 }));

  const villaClusters = [
    { cx: -210, cz: -380, n: 10 },
    { cx: 60, cz: -340, n: 12 },
    { cx: 310, cz: -120, n: 8 },
    { cx: 290, cz: 260, n: 8 },
  ];
  for (const vc of villaClusters) {
    for (let i = 0; i < vc.n; i++) {
      const vx = vc.cx + (rand() - 0.5) * 145;
      const vz = vc.cz + (rand() - 0.5) * 85;
      if (isTooCloseToTrack(vx, vz, 38)) continue;
      const w = 8 + rand() * 8;
      const d = 6 + rand() * 6;
      const h = 4.6 + rand() * 4.5;
      const g = new THREE.Group();
      g.position.set(vx, groundY, vz);
      g.rotation.y = (rand() - 0.5) * 0.6;

      const body = new THREE.Mesh(
        trackD(new THREE.BoxGeometry(w, h, d)),
        i % 2 === 0 ? plasterMat : stoneMat
      );
      body.position.y = h * 0.5;
      const roof = new THREE.Mesh(
        trackD(new THREE.ConeGeometry(Math.max(w, d) * 0.72, 2.5, 4)),
        terracottaMat
      );
      roof.position.y = h + 1.25;
      roof.rotation.y = Math.PI * 0.25;
      g.add(body, roof);
      group.add(g);
    }
  }
}

function buildMugelloBrakingBoardsAndTower(opts: MugelloEnvOptions): void {
  const { track, group, wallDist, maxAniso, pitPlacement, trackD } = opts;

  // Classic F1 distance marker boards (150m / 100m / 50m) approaching Mugello's big braking zones
  const zones: Array<{ t: number; side: 1 | -1 }> = [
    { t: 0.088, side: -1 }, // San Donato T1
    { t: 0.378, side: -1 }, // Casanova-Savelli T6
    { t: 0.708, side: -1 }, // Correntaio T12
    { t: 0.865, side: 1 },  // Bucine T15
  ];
  const postMat = trackD(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.6 }));
  const postGeo = trackD(new THREE.BoxGeometry(0.12, 1.85, 0.12));
  const boardGeo = trackD(new THREE.BoxGeometry(1.55, 0.92, 0.14));
  const makeDistMat = (dist: string) =>
    trackD(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: trackD(createSponsorBoardTexture(dist, '#0f172a', '#ffffff', '#cd212a', maxAniso, 'M')),
        roughness: 0.38,
      })
    );
  const distMats = [makeDistMat('150'), makeDistMat('100'), makeDistMat('50')];

  for (const z of zones) {
    for (let k = 0; k < 3; k++) {
      const distBack = (3 - k) * 0.0085;
      const tPos = (z.t - distBack + 1) % 1;
      const s = sampleAtT(track, tPos);
      const off = wallDist + 1.05;
      const mg = new THREE.Group();
      mg.position.set(s.x + s.rx * z.side * off, s.y, s.z + s.rz * z.side * off);
      mg.rotation.y = s.heading + (z.side > 0 ? -0.14 : 0.14);
      const pL = new THREE.Mesh(postGeo, postMat);
      pL.position.set(-0.46, 0.92, 0);
      const pR = new THREE.Mesh(postGeo, postMat);
      pR.position.set(0.46, 0.92, 0);
      const board = new THREE.Mesh(boardGeo, distMats[k]);
      board.position.set(0, 1.5, 0);
      mg.add(pL, pR, board);
      group.add(mg);
    }
  }

  // Iconic Mugello Race Control & Timing Tower overlooking the checkered start/finish line
  const tower = new THREE.Group();
  tower.position.set(pitPlacement.x, pitPlacement.y - 0.1, pitPlacement.z);
  tower.rotation.y = pitPlacement.rotationY;
  const darkMat = trackD(new THREE.MeshStandardMaterial({ color: 0x1e2430, roughness: 0.48, metalness: 0.4 }));
  const glassMat = trackD(new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.1, metalness: 0.62 }));
  const triRed = trackD(new THREE.MeshStandardMaterial({ color: 0xcd212a, roughness: 0.42 }));
  const triWhite = trackD(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42 }));
  const triGreen = trackD(new THREE.MeshStandardMaterial({ color: 0x008c45, roughness: 0.42 }));

  const shaft = new THREE.Mesh(trackD(new THREE.BoxGeometry(7.2, 16.5, 9.0)), darkMat);
  shaft.position.set(-2.5, 8.25, 34);
  const deck = new THREE.Mesh(trackD(new THREE.BoxGeometry(9.6, 3.8, 13.5)), glassMat);
  deck.position.set(-1.2, 15.6, 34);
  const cap = new THREE.Mesh(trackD(new THREE.BoxGeometry(10.6, 0.65, 14.4)), darkMat);
  cap.position.set(-1.2, 17.8, 34);
  const stripeG = new THREE.Mesh(trackD(new THREE.BoxGeometry(10.7, 0.42, 4.8)), triGreen);
  stripeG.position.set(-1.2, 13.5, 29.2);
  const stripeW = new THREE.Mesh(trackD(new THREE.BoxGeometry(10.7, 0.42, 4.8)), triWhite);
  stripeW.position.set(-1.2, 13.5, 34.0);
  const stripeR = new THREE.Mesh(trackD(new THREE.BoxGeometry(10.7, 0.42, 4.8)), triRed);
  stripeR.position.set(-1.2, 13.5, 38.8);
  tower.add(shaft, deck, cap, stripeG, stripeW, stripeR);
  group.add(tower);
}

export function buildMugelloEnvironment(opts: MugelloEnvOptions): void {
  buildMugelloEmbankments(opts);
  buildMugelloGravelAndArrabbiataStrip(opts);
  buildMugelloGrandstands(opts);
  buildMugelloPaddockVillage(opts);
  buildMugelloGantriesAndSigns(opts);
  buildMugelloBrakingBoardsAndTower(opts);
  buildTuscanHillsCypressAndVillage(opts);
}
