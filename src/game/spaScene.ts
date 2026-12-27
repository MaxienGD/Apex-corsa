import * as THREE from 'three';
import { sampleAtT, TrackData, TracksidePlacement } from './trackMath';
import { WeatherMode } from './types';
import {
  createCornerSignTexture,
  createSponsorBoardTexture,
} from './textures';

export interface SpaEnvOptions {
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
 * Grounds every elevated section of Spa-Francorchamps (La Source, Raidillon climb,
 * Kemmel Straight, Les Combes, Bruxelles, Blanchimont) with sloped Ardennes green/rock
 * embankments so zero road ribbon floats over the deep Eau Rouge valley floor.
 */
function buildArdennesEmbankments(opts: SpaEnvOptions): void {
  const { track, group, wallDist, groundY, trackD } = opts;
  const samples = track.samples;
  const n = samples.length;
  const pos: number[] = [];
  const idx: number[] = [];
  const uvs: number[] = [];

  for (const side of [-1, 1]) {
    const baseV = pos.length / 3;
    for (let i = 0; i <= n; i++) {
      const s = samples[i % n];
      const topX = s.x + s.rx * side * (wallDist + 0.15);
      const topZ = s.z + s.rz * side * (wallDist + 0.15);
      const hAbove = Math.max(0, s.y - groundY);
      const skirtOut = 3.5 + hAbove * 1.15;
      const botX = s.x + s.rx * side * (wallDist + skirtOut);
      const botZ = s.z + s.rz * side * (wallDist + skirtOut);

      pos.push(topX, s.y - 0.12, topZ);
      pos.push(botX, groundY - 0.35, botZ);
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
      color: 0x355834,
      roughness: 0.96,
      metalness: 0.0,
      side: THREE.DoubleSide,
    })
  );
  group.add(new THREE.Mesh(trackD(geo), mat));
}

/**
 * Builds the iconic dark stone & concrete Eau Rouge stream culvert crossing beneath
 * the bottom of the valley dip between La Source and Raidillon.
 */
function buildEauRougeStream(opts: SpaEnvOptions): void {
  const { track, group, groundY, wallDist, trackD } = opts;
  const s = sampleAtT(track, 0.188);
  const waterMat = trackD(
    new THREE.MeshPhysicalMaterial({
      color: 0x265d78,
      roughness: 0.18,
      metalness: 0.15,
      clearcoat: 0.9,
      transparent: true,
      opacity: 0.88,
    })
  );
  const stoneMat = trackD(
    new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.92 })
  );

  const g = new THREE.Group();
  g.position.set(s.x, groundY + 0.06, s.z);
  g.rotation.y = s.heading;

  // Winding Eau Rouge brook cutting across beneath the valley floor
  const brook = new THREE.Mesh(trackD(new THREE.PlaneGeometry(118, 8.5)), waterMat);
  brook.rotation.x = -Math.PI / 2;
  g.add(brook);

  // Twin low stone embankments flanking the creek on each side of the track
  const wallGeo = trackD(new THREE.BoxGeometry(28, 1.4, 1.2));
  for (const sx of [-1, 1]) {
    for (const sz of [-4.6, 4.6]) {
      const bank = new THREE.Mesh(wallGeo, stoneMat);
      bank.position.set(sx * (wallDist + 16), 0.55, sz);
      g.add(bank);
    }
  }
  group.add(g);
}

/**
 * Builds Spa's iconic cantilevered Gold/Raidillon Grandstand soaring beside the
 * steep Eau Rouge / Raidillon climb with crisp red/yellow Belgian trim & canopy signage.
 */
function buildRaidillonGrandstand(opts: SpaEnvOptions): void {
  const { track, group, wallDist, maxAniso, isNight, groundY, trackD } = opts;
  const s = sampleAtT(track, 0.22);
  const stand = new THREE.Group();
  // Perched high on the left (-rx) hillside directly facing drivers rocketing up Raidillon
  const off = wallDist + 18.5;
  stand.position.set(s.x - s.rx * off, s.y - 3.6, s.z - s.rz * off);
  stand.rotation.y = s.heading + Math.PI;

  const darkMat = trackD(new THREE.MeshStandardMaterial({ color: 0x1e242d, roughness: 0.65 }));
  const concreteMat = trackD(new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.88 }));
  const redMat = trackD(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42 }));
  const yellowMat = trackD(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.44 }));
  const whiteMat = trackD(new THREE.MeshStandardMaterial({ color: 0xf4f7fb, roughness: 0.36 }));

  const len = 56;
  // Grounded deep hillside concrete base extending firmly into the valley slope
  const plinthH = Math.max(8, s.y - groundY + 4);
  const plinth = new THREE.Mesh(trackD(new THREE.BoxGeometry(16, plinthH, len)), concreteMat);
  plinth.position.set(-2, -plinthH * 0.5 + 1.0, 0);
  stand.add(plinth);

  // Steeply raked tiered seating decks climbing along the Raidillon backdrop
  for (let row = 0; row < 6; row++) {
    const tier = new THREE.Mesh(
      trackD(new THREE.BoxGeometry(2.6, 1.35, len - 2)),
      row % 2 === 0 ? redMat : yellowMat
    );
    tier.position.set(5.0 - row * 2.1, 1.2 + row * 1.45, 0);
    stand.add(tier);
  }

  // Sculpted cantilevered white steel roof soaring high above spectators
  const roof = new THREE.Mesh(trackD(new THREE.BoxGeometry(18.5, 0.75, len + 2)), whiteMat);
  roof.position.set(-0.5, 13.8, 0);
  roof.rotation.z = -0.14;
  stand.add(roof);

  // Vertical steel truss support columns
  const colGeo = trackD(new THREE.BoxGeometry(0.65, 14.5, 0.65));
  for (let i = -3; i <= 3; i++) {
    const col = new THREE.Mesh(colGeo, darkMat);
    col.position.set(-6.5, 6.8, i * 8.4);
    stand.add(col);
  }

  // Huge track-facing SPA-FRANCORCHAMPS roof fascia banner
  const bannerTex = trackD(
    createSponsorBoardTexture(
      'SPA-FRANCORCHAMPS',
      '#0b0f17',
      '#facc15',
      '#dc2626',
      maxAniso,
      'EAU ROUGE · RAIDILLON'
    )
  );
  const banner = new THREE.Mesh(
    trackD(new THREE.PlaneGeometry(len - 2, 2.55)),
    trackD(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: bannerTex,
        emissive: isNight ? new THREE.Color(0x332200) : new THREE.Color(0x000000),
        emissiveIntensity: isNight ? 0.35 : 0,
        roughness: 0.34,
      })
    )
  );
  banner.position.set(8.6, 12.6, 0);
  banner.rotation.y = Math.PI / 2;
  stand.add(banner);

  // Belgian tricolor stripe accent running across the lower front wall
  for (const [yy, mat] of [[0.9, darkMat], [0.45, yellowMat], [0.0, redMat]] as const) {
    const bar = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.28, 0.42, len)), mat);
    bar.position.set(6.4, yy, 0);
    stand.add(bar);
  }

  group.add(stand);
}

/** Builds Spa's iconic red/white Race Control & Endurance Timing Tower overlooking the pit straight. */
function buildSpaTower(opts: SpaEnvOptions): void {
  const { group, pitPlacement, maxAniso, isNight, groundY, trackD } = opts;
  const g = new THREE.Group();
  g.position.set(pitPlacement.x - 14.5, pitPlacement.y - 0.2, pitPlacement.z + 22);
  g.rotation.y = pitPlacement.rotationY;

  const whiteMat = trackD(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.44 }));
  const redMat = trackD(new THREE.MeshStandardMaterial({ color: 0xc81e1e, roughness: 0.38 }));
  const darkMat = trackD(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.5 }));
  const glassMat = trackD(
    new THREE.MeshStandardMaterial({
      color: isNight ? 0x38bdf8 : 0x1e354d,
      emissive: isNight ? new THREE.Color(0x0284c7) : new THREE.Color(0x000000),
      emissiveIntensity: isNight ? 0.45 : 0,
      roughness: 0.16,
      metalness: 0.8,
    })
  );

  // Deep plinth foundation reaching valley floor
  const baseH = Math.max(4, pitPlacement.y - groundY);
  const foot = new THREE.Mesh(trackD(new THREE.BoxGeometry(9.5, baseH, 9.5)), darkMat);
  foot.position.set(0, -baseH * 0.5, 0);
  g.add(foot);

  const shaft = new THREE.Mesh(trackD(new THREE.BoxGeometry(7.2, 29, 7.2)), whiteMat);
  shaft.position.set(0, 14.5, 0);
  g.add(shaft);

  // Bold vertical Spa red branding band
  const band = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.42, 29, 2.2)), redMat);
  band.position.set(3.65, 14.5, -1.6);
  g.add(band);

  // Elevated cantilevered glass race-control deck
  const deck = new THREE.Mesh(trackD(new THREE.BoxGeometry(11.8, 4.4, 11.8)), glassMat);
  deck.position.set(0, 27.5, 0);
  g.add(deck);
  const crown = new THREE.Mesh(trackD(new THREE.BoxGeometry(12.6, 1.35, 12.6)), redMat);
  crown.position.set(0, 30.2, 0);
  g.add(crown);

  const signTex = trackD(
    createSponsorBoardTexture('BELGIAN GP', '#111827', '#facc15', '#dc2626', maxAniso, 'SPA-FRANCORCHAMPS')
  );
  const sign = new THREE.Mesh(
    trackD(new THREE.PlaneGeometry(11.2, 2.2)),
    trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, map: signTex, roughness: 0.34 }))
  );
  sign.position.set(6.36, 30.2, 0);
  sign.rotation.y = Math.PI / 2;
  g.add(sign);

  group.add(g);
}

/** Builds Belgian GP overhead sponsor gantries & corner name signboards matching official Spa maps. */
function buildSpaGantriesAndSigns(opts: SpaEnvOptions): void {
  const { track, group, wallDist, maxAniso, trackD } = opts;
  const steelMat = trackD(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.72 })
  );

  const gantries: Array<{ t: number; label: string; sub: string; bg: string; fg: string; ac: string }> = [
    { t: 0.088, label: 'LA SOURCE', sub: 'SPA-FRANCORCHAMPS · T1', bg: '#111827', fg: '#facc15', ac: '#dc2626' },
    { t: 0.20, label: 'EAU ROUGE', sub: 'RAIDILLON · CLIMB', bg: '#b91c1c', fg: '#ffffff', ac: '#facc15' },
    { t: 0.31, label: 'KEMMEL STRAIGHT', sub: 'CORSA P ZERO · DRS ZONE', bg: '#0b0f17', fg: '#facc15', ac: '#facc15' },
    { t: 0.38, label: 'LES COMBES', sub: 'BELGIAN GRAND PRIX', bg: '#064e3b', fg: '#ecfdf5', ac: '#10b981' },
    { t: 0.59, label: 'POUHON', sub: 'DOUBLE GAUCHE · T10–T11', bg: '#0c1e3e', fg: '#ffffff', ac: '#38bdf8' },
    { t: 0.81, label: 'BLANCHIMONT', sub: 'FLAT OUT · ARDENNES', bg: '#7f1d1d', fg: '#fef3c7', ac: '#facc15' },
  ];

  const span = track.circuit.trackWidth + 6.2;
  const pillarGeo = trackD(new THREE.BoxGeometry(0.95, 9.0, 0.95));
  const beamGeo = trackD(new THREE.BoxGeometry(span + 1.5, 1.9, 1.6));
  const bannerGeo = trackD(new THREE.PlaneGeometry(span - 0.8, 1.7));

  for (const gs of gantries) {
    const s = sampleAtT(track, gs.t);
    const gg = new THREE.Group();
    gg.position.set(s.x, s.y, s.z);
    gg.rotation.y = s.heading;

    for (const sx of [-1, 1]) {
      const p = new THREE.Mesh(pillarGeo, steelMat);
      p.position.set(sx * (span * 0.5), 4.5, 0);
      gg.add(p);
    }
    const beam = new THREE.Mesh(beamGeo, steelMat);
    beam.position.set(0, 8.4, 0);
    gg.add(beam);

    const tex = trackD(createSponsorBoardTexture(gs.label, gs.bg, gs.fg, gs.ac, maxAniso, gs.sub));
    const bMat = trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex, roughness: 0.35 }));
    const front = new THREE.Mesh(bannerGeo, bMat);
    front.position.set(0, 8.4, -0.84);
    front.rotation.y = Math.PI;
    const back = new THREE.Mesh(bannerGeo, bMat);
    back.position.set(0, 8.4, 0.84);
    gg.add(front, back);
    group.add(gg);
  }

  // Trackside corner name signboards matching the official attached Spa maps
  const signs: Array<{ t: number; title: string; turn: string; side: 1 | -1 }> = [
    { t: 0.095, title: 'LA SOURCE', turn: 'T1', side: -1 },
    { t: 0.188, title: 'EAU ROUGE', turn: 'T2', side: 1 },
    { t: 0.25, title: 'RAIDILLON', turn: 'T3–T4', side: -1 },
    { t: 0.375, title: 'LES COMBES', turn: 'T5–T7', side: -1 },
    { t: 0.50, title: 'BRUXELLES', turn: 'T8', side: -1 },
    { t: 0.595, title: 'POUHON', turn: 'T10–T11', side: 1 },
    { t: 0.688, title: 'CAMPUS', turn: 'T12–T13', side: -1 },
    { t: 0.72, title: 'STAVELOT', turn: 'T14', side: -1 },
    { t: 0.78, title: 'PAUL FRERE', turn: 'T15', side: -1 },
    { t: 0.813, title: 'BLANCHIMONT', turn: 'T16–T17', side: -1 },
    { t: 0.891, title: 'CHICANE', turn: 'T18–T19', side: -1 },
  ];

  const postGeo = trackD(new THREE.CylinderGeometry(0.11, 0.13, 3.6, 6));
  const boardGeo = trackD(new THREE.BoxGeometry(0.24, 1.35, 3.8));
  for (const sc of signs) {
    const s = sampleAtT(track, sc.t);
    const sg = new THREE.Group();
    sg.position.set(s.x + s.rx * sc.side * (wallDist + 1.9), s.y, s.z + s.rz * sc.side * (wallDist + 1.9));
    sg.rotation.y = s.heading;
    const post = new THREE.Mesh(postGeo, steelMat);
    post.position.set(0, 1.8, 0);
    const tex = trackD(createCornerSignTexture(sc.turn, sc.title, '#facc15', maxAniso, 'SPA-FRANCORCHAMPS'));
    const board = new THREE.Mesh(
      boardGeo,
      trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex, roughness: 0.38 }))
    );
    board.position.set(0, 3.25, 0);
    board.rotation.y = sc.side > 0 ? -Math.PI * 0.18 : Math.PI * 0.18;
    sg.add(post, board);
    group.add(sg);
  }
}

/** Builds lush surrounding Ardennes forested ridge horizon strictly outside the entire Spa loop. */
function buildArdennesMountainRing(opts: SpaEnvOptions): void {
  const { track, group, groundY, trackD } = opts;
  const { minX, maxX, minZ, maxZ } = track.bounds;
  const midX = (minX + maxX) * 0.5;
  const midZ = (minZ + maxZ) * 0.5;
  const halfSpan = Math.max(maxX - minX, maxZ - minZ) * 0.5;
  const innerR = halfSpan + 195;
  const outerR = innerR + 380;

  const segs = 72;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const ang = (i / segs) * Math.PI * 2;
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const wave =
      Math.sin(ang * 3 + 0.4) * 32 +
      Math.cos(ang * 5 - 0.8) * 20 +
      Math.sin(ang * 8 + 1.1) * 11;
    const peakY = Math.max(24, 58 + wave);
    pos.push(midX + c * innerR, groundY - 2, midZ + s * innerR);
    pos.push(midX + c * (innerR + 180), peakY, midZ + s * (innerR + 180));
    pos.push(midX + c * outerR, groundY - 4, midZ + s * outerR);
    if (i < segs) {
      const a = i * 3;
      const b = a + 3;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
      idx.push(a + 1, a + 2, b + 1, a + 2, b + 2, b + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = trackD(new THREE.MeshStandardMaterial({ color: 0x264430, roughness: 0.96, metalness: 0.0 }));
  group.add(new THREE.Mesh(trackD(geo), mat));
}

export function buildSpaEnvironment(opts: SpaEnvOptions): void {
  buildArdennesEmbankments(opts);
  buildEauRougeStream(opts);
  buildRaidillonGrandstand(opts);
  buildSpaTower(opts);
  buildSpaGantriesAndSigns(opts);
  buildArdennesMountainRing(opts);
}
