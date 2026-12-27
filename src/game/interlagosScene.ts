import * as THREE from 'three';
import { sampleAtT, TrackData, TracksidePlacement } from './trackMath';
import { WeatherMode } from './types';
import {
  createCornerSignTexture,
  createSponsorBoardTexture,
} from './textures';

export interface InterlagosEnvOptions {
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
 * Grounds every elevated section of Autódromo José Carlos Pace (Senna S, Reta dos Boxes,
 * Subida dos Boxes, Ferradura, Pinheirinho) down to groundY so the undulating 13m São Paulo
 * amphitheater bowl feels solid from every angle.
 */
function buildInterlagosEmbankments(opts: InterlagosEnvOptions): void {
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
      const topX = s.x + s.rx * side * (wallDist + 0.12);
      const topZ = s.z + s.rz * side * (wallDist + 0.12);
      const hAbove = Math.max(0, s.y - groundY);
      const skirtOut = 3.2 + hAbove * 1.18;
      const botX = s.x + s.rx * side * (wallDist + skirtOut);
      const botZ = s.z + s.rz * side * (wallDist + skirtOut);

      pos.push(topX, s.y - 0.1, topZ);
      pos.push(botX, groundY - 0.35, botZ);
      uvs.push(i * 0.14, 1, i * 0.14, 0);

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
      color: 0x3b6e33,
      roughness: 0.94,
      metalness: 0.0,
      side: THREE.DoubleSide,
    })
  );
  group.add(new THREE.Mesh(trackD(geo), mat));
}

/**
 * Builds the iconic twin Interlagos ("between the lakes") infield reservoirs tucked inside
 * the wide lower bowl between Reta Oposta, Descida do Lago (T4), and T5.
 */
function buildInterlagosLakes(opts: InterlagosEnvOptions): void {
  const { group, groundY, weather, isNight, trackD } = opts;
  const isWet = weather === 'wet';
  const waterMat = trackD(
    new THREE.MeshPhysicalMaterial({
      color: isNight ? 0x0b3350 : isWet ? 0x1e4e65 : 0x0c78a6,
      roughness: 0.12,
      metalness: 0.2,
      clearcoat: 0.95,
      transparent: true,
      opacity: 0.92,
    })
  );
  const bankMat = trackD(
    new THREE.MeshStandardMaterial({ color: 0x857f73, roughness: 0.92 })
  );

  // Two natural organic lake basins inside the Reta Oposta / T4-T5 infield pocket
  const lakes: Array<{ x: number; z: number; rx: number; rz: number; rot: number }> = [
    { x: -66, z: 96, rx: 46, rz: 24, rot: 0.12 },
    { x: 38, z: 92, rx: 38, rz: 20, rot: -0.18 },
  ];

  for (const l of lakes) {
    const g = new THREE.Group();
    g.position.set(l.x, groundY + 0.18, l.z);
    g.rotation.y = l.rot;

    const rim = new THREE.Mesh(trackD(new THREE.CylinderGeometry(1.06, 1.12, 0.36, 28)), bankMat);
    rim.scale.set(l.rx, 1, l.rz);
    g.add(rim);

    const water = new THREE.Mesh(trackD(new THREE.CylinderGeometry(1.0, 1.0, 0.42, 28)), waterMat);
    water.scale.set(l.rx, 1, l.rz);
    water.position.y = 0.08;
    g.add(water);

    group.add(g);
  }
}

/**
 * Builds the vibrant Brazilian green/yellow/blue cantilevered Arquibancada Principal
 * overlooking Reta dos Boxes & T15, plus the bold yellow/green Senna S grandstand facing T1-T2.
 */
function buildInterlagosGrandstands(opts: InterlagosEnvOptions): void {
  const { track, group, wallDist, maxAniso, isNight, groundY, trackD } = opts;

  const greenMat = trackD(new THREE.MeshStandardMaterial({ color: 0x009739, roughness: 0.42 }));
  const yellowMat = trackD(new THREE.MeshStandardMaterial({ color: 0xfedd00, roughness: 0.44 }));
  const blueMat = trackD(new THREE.MeshStandardMaterial({ color: 0x012169, roughness: 0.44 }));
  const whiteMat = trackD(new THREE.MeshStandardMaterial({ color: 0xf4f7fb, roughness: 0.36 }));
  const concreteMat = trackD(new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.88 }));
  const darkMat = trackD(new THREE.MeshStandardMaterial({ color: 0x1e242d, roughness: 0.65 }));

  const addStand = (
    t: number,
    side: 1 | -1,
    len: number,
    title: string,
    sub: string,
    outOff: number
  ) => {
    const s = sampleAtT(track, t);
    const stand = new THREE.Group();
    const off = wallDist + outOff;
    stand.position.set(s.x + s.rx * side * off, s.y - 0.3, s.z + s.rz * side * off);
    stand.rotation.y = s.heading + (side > 0 ? 0 : Math.PI);

    const plinthH = Math.max(6, s.y - groundY + 2);
    const plinth = new THREE.Mesh(trackD(new THREE.BoxGeometry(15, plinthH, len)), concreteMat);
    plinth.position.set(-2, -plinthH * 0.5 + 0.6, 0);
    stand.add(plinth);

    for (let row = 0; row < 6; row++) {
      const mat = row % 3 === 0 ? greenMat : row % 3 === 1 ? yellowMat : blueMat;
      const tier = new THREE.Mesh(trackD(new THREE.BoxGeometry(2.5, 1.3, len - 2)), mat);
      tier.position.set(4.8 - row * 2.0, 1.2 + row * 1.4, 0);
      stand.add(tier);
    }

    const roof = new THREE.Mesh(trackD(new THREE.BoxGeometry(18, 0.72, len + 2)), whiteMat);
    roof.position.set(-0.6, 13.4, 0);
    roof.rotation.z = -0.12;
    stand.add(roof);

    const colGeo = trackD(new THREE.BoxGeometry(0.62, 14, 0.62));
    for (let i = -3; i <= 3; i++) {
      const col = new THREE.Mesh(colGeo, darkMat);
      col.position.set(-6.4, 6.6, i * (len / 7));
      stand.add(col);
    }

    // Brazilian GP canopy banner
    const bannerTex = trackD(
      createSponsorBoardTexture(title, '#012169', '#fedd00', '#009739', maxAniso, sub)
    );
    const banner = new THREE.Mesh(
      trackD(new THREE.PlaneGeometry(len - 2, 2.4)),
      trackD(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: bannerTex,
          emissive: isNight ? new THREE.Color(0x0a2540) : new THREE.Color(0x000000),
          emissiveIntensity: isNight ? 0.35 : 0,
          roughness: 0.34,
        })
      )
    );
    banner.position.set(8.2, 12.1, 0);
    banner.rotation.y = Math.PI / 2;
    stand.add(banner);

    // Brazilian tricolor trim across lower parapet wall
    for (const [yy, m] of [[0.9, greenMat], [0.46, yellowMat], [0.02, blueMat]] as const) {
      const bar = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.28, 0.4, len)), m);
      bar.position.set(6.2, yy, 0);
      stand.add(bar);
    }

    group.add(stand);
  };

  // Grandstand overlooking Senna S entry (outside right of T1/T2)
  addStand(0.088, 1, 52, 'SENNA S', 'SETOR A · SÃO PAULO GP', 16.5);
  // Massive main grandstand above Reta dos Boxes / T15 approach
  addStand(0.925, 1, 64, 'INTERLAGOS', 'AUTÓDROMO JOSÉ CARLOS PACE', 17.0);
  // Grandstand overlooking Junção / Subida dos Boxes climb
  addStand(0.755, 1, 44, 'SUBIDA DOS BOXES', 'GRANDE PRÊMIO DE SÃO PAULO', 16.0);
}

/**
 * Builds the São Paulo GP Speed Trap arch right before T1 braking (matches official maps),
 * plus Interlagos overhead gantries & corner nameboards for T1–T15.
 */
function buildInterlagosGantriesAndSigns(opts: InterlagosEnvOptions): void {
  const { track, group, wallDist, maxAniso, isNight, trackD } = opts;
  const steelMat = trackD(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.72 })
  );

  // Iconic Speed Trap portal before T1 (red marker on both official attached maps)
  const stSample = sampleAtT(track, 0.056);
  const stGroup = new THREE.Group();
  stGroup.position.set(stSample.x, stSample.y, stSample.z);
  stGroup.rotation.y = stSample.heading;
  const trapSpan = track.circuit.trackWidth + 5.8;
  const trapMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xe11d48,
      emissive: isNight ? new THREE.Color(0xe11d48) : new THREE.Color(0x000000),
      emissiveIntensity: isNight ? 0.45 : 0,
      roughness: 0.36,
    })
  );
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.6, 6.2, 0.6)), trapMat);
    post.position.set(sx * (trapSpan * 0.5), 3.1, 0);
    stGroup.add(post);
  }
  const trapTex = trackD(
    createSponsorBoardTexture('SPEED TRAP', '#be123c', '#ffffff', '#fedd00', maxAniso, 'SENNA S BRAKING · MAX 752m')
  );
  const trapBeam = new THREE.Mesh(
    trackD(new THREE.BoxGeometry(trapSpan + 0.8, 1.35, 0.9)),
    trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, map: trapTex, roughness: 0.32 }))
  );
  trapBeam.position.set(0, 5.9, 0);
  stGroup.add(trapBeam);
  group.add(stGroup);

  const gantries: Array<{ t: number; label: string; sub: string; bg: string; fg: string; ac: string }> = [
    { t: 0.112, label: 'S DO SENNA', sub: 'INTERLAGOS · T1–T2', bg: '#009739', fg: '#fedd00', ac: '#012169' },
    { t: 0.228, label: 'RETA OPOSTA', sub: 'CORSA P ZERO · DRS ZONE 1', bg: '#0b0f17', fg: '#fedd00', ac: '#009739' },
    { t: 0.305, label: 'DESCIDA DO LAGO', sub: 'SÃO PAULO GP · T4', bg: '#012169', fg: '#ffffff', ac: '#fedd00' },
    { t: 0.635, label: 'BICO DE PATO', sub: 'INTERLAGOS · T10', bg: '#064e3b', fg: '#fedd00', ac: '#f8fafc' },
    { t: 0.725, label: 'JUNÇÃO', sub: 'CLIMB TO THE LINE · T12', bg: '#0f172a', fg: '#ffffff', ac: '#009739' },
    { t: 0.852, label: 'SUBIDA DOS BOXES', sub: 'GRANDE PRÊMIO DE SÃO PAULO', bg: '#012169', fg: '#fedd00', ac: '#009739' },
  ];

  const span = track.circuit.trackWidth + 6.0;
  const pillarGeo = trackD(new THREE.BoxGeometry(0.95, 9.0, 0.95));
  const beamGeo = trackD(new THREE.BoxGeometry(span + 1.5, 1.85, 1.55));
  const bannerGeo = trackD(new THREE.PlaneGeometry(span - 0.8, 1.65));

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
    beam.position.set(0, 8.35, 0);
    gg.add(beam);

    const tex = trackD(createSponsorBoardTexture(gs.label, gs.bg, gs.fg, gs.ac, maxAniso, gs.sub));
    const bMat = trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex, roughness: 0.35 }));
    const front = new THREE.Mesh(bannerGeo, bMat);
    front.position.set(0, 8.35, -0.82);
    front.rotation.y = Math.PI;
    const back = new THREE.Mesh(bannerGeo, bMat);
    back.position.set(0, 8.35, 0.82);
    gg.add(front, back);
    group.add(gg);
  }

  // Trackside corner nameboards matching T1–T15 in the official attached maps
  const signs: Array<{ t: number; title: string; turn: string; side: 1 | -1 }> = [
    { t: 0.072, title: 'S DO SENNA', turn: 'T1', side: 1 },
    { t: 0.105, title: 'SENNA S EXIT', turn: 'T2', side: -1 },
    { t: 0.14, title: 'CURVA DO SOL', turn: 'T3', side: 1 },
    { t: 0.295, title: 'DESCIDA DO LAGO', turn: 'T4', side: 1 },
    { t: 0.345, title: 'LAGO', turn: 'T5', side: 1 },
    { t: 0.435, title: 'FERRADURA', turn: 'T6', side: -1 },
    { t: 0.475, title: 'LARANJINHA', turn: 'T7', side: -1 },
    { t: 0.518, title: 'PINHEIRINHO', turn: 'T8', side: -1 },
    { t: 0.57, title: 'PINHEIRINHO', turn: 'T9', side: 1 },
    { t: 0.642, title: 'BICO DE PATO', turn: 'T10', side: -1 },
    { t: 0.682, title: 'MERGULHO', turn: 'T11', side: 1 },
    { t: 0.722, title: 'JUNÇÃO', turn: 'T12', side: 1 },
    { t: 0.768, title: 'SUBIDA', turn: 'T13', side: 1 },
    { t: 0.838, title: 'CAFÉ', turn: 'T14', side: 1 },
    { t: 0.913, title: 'ARQUIBANCADAS', turn: 'T15', side: 1 },
  ];

  const postGeo = trackD(new THREE.CylinderGeometry(0.11, 0.13, 3.55, 6));
  const boardGeo = trackD(new THREE.BoxGeometry(0.24, 1.35, 3.9));
  for (const sc of signs) {
    const s = sampleAtT(track, sc.t);
    const sg = new THREE.Group();
    sg.position.set(s.x + s.rx * sc.side * (wallDist + 1.85), s.y, s.z + s.rz * sc.side * (wallDist + 1.85));
    sg.rotation.y = s.heading;
    const post = new THREE.Mesh(postGeo, steelMat);
    post.position.set(0, 1.77, 0);
    const tex = trackD(createCornerSignTexture(sc.turn, sc.title, '#fedd00', maxAniso, 'INTERLAGOS · SP'));
    const board = new THREE.Mesh(
      boardGeo,
      trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex, roughness: 0.36 }))
    );
    board.position.set(0, 3.2, 0);
    board.rotation.y = sc.side > 0 ? -Math.PI * 0.18 : Math.PI * 0.18;
    sg.add(post, board);
    group.add(sg);
  }
}

/**
 * Builds São Paulo's unmistakable dense high-rise apartment skyline rising beyond the
 * northern & western perimeter behind Reta dos Boxes and Subida dos Boxes.
 */
function buildSaoPauloSkyline(opts: InterlagosEnvOptions): void {
  const { group, groundY, isNight, rand, trackD } = opts;

  const palettes = [0xd6d3cb, 0xe5e0d6, 0xc7ccd1, 0xe6cbb2, 0xbec8d4, 0xd8cec2];
  const mats = palettes.map((c) =>
    trackD(
      new THREE.MeshStandardMaterial({
        color: c,
        roughness: 0.72,
        metalness: 0.08,
      })
    )
  );
  const winMat = trackD(
    new THREE.MeshStandardMaterial({
      color: isNight ? 0xfde68a : 0x334155,
      emissive: isNight ? new THREE.Color(0xf59e0b) : new THREE.Color(0x000000),
      emissiveIntensity: isNight ? 0.52 : 0,
      roughness: 0.25,
      metalness: 0.6,
    })
  );

  // Place tall residential towers strictly outside the northern/western backdrop ring
  const arcs: Array<{ cx: number; cz: number; count: number; spreadX: number; spreadZ: number }> = [
    { cx: -320, cz: -260, count: 22, spreadX: 280, spreadZ: 120 },
    { cx: 120, cz: -310, count: 26, spreadX: 340, spreadZ: 110 },
    { cx: 430, cz: -140, count: 18, spreadX: 110, spreadZ: 260 },
  ];

  const stripGeo = trackD(new THREE.BoxGeometry(1.02, 0.04, 1.02));
  for (const arc of arcs) {
    for (let i = 0; i < arc.count; i++) {
      const bx = arc.cx + (rand() - 0.5) * arc.spreadX;
      const bz = arc.cz + (rand() - 0.5) * arc.spreadZ;
      const bw = 14 + rand() * 18;
      const bd = 14 + rand() * 18;
      const bh = 38 + rand() * 78;
      const mat = mats[Math.floor(rand() * mats.length)];
      const tower = new THREE.Mesh(trackD(new THREE.BoxGeometry(bw, bh, bd)), mat);
      tower.position.set(bx, groundY + bh * 0.5 - 1, bz);
      tower.rotation.y = (rand() - 0.5) * 0.35;
      group.add(tower);

      // Subtle window band accents near top & mid floors
      const bandLevels = [0.35, 0.6, 0.85];
      for (const lv of bandLevels) {
        const band = new THREE.Mesh(stripGeo, winMat);
        band.scale.set(bw, 42, bd);
        band.position.set(bx, groundY + bh * lv, bz);
        band.rotation.y = tower.rotation.y;
        group.add(band);
      }
    }
  }
}

/** Builds a tall lush rolling hillside horizon enclosing São Paulo's outer green park bowl. */
function buildInterlagosOuterHills(opts: InterlagosEnvOptions): void {
  const { track, group, groundY, trackD } = opts;
  const { minX, maxX, minZ, maxZ } = track.bounds;
  const midX = (minX + maxX) * 0.5;
  const midZ = (minZ + maxZ) * 0.5;
  const halfSpan = Math.max(maxX - minX, maxZ - minZ) * 0.5;
  const innerR = halfSpan + 240;
  const outerR = innerR + 360;

  const segs = 72;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const ang = (i / segs) * Math.PI * 2;
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const wave =
      Math.sin(ang * 3 + 0.6) * 26 +
      Math.cos(ang * 5 - 0.3) * 16 +
      Math.sin(ang * 7 + 1.4) * 9;
    const peakY = Math.max(22, 48 + wave);
    pos.push(midX + c * innerR, groundY - 2, midZ + s * innerR);
    pos.push(midX + c * (innerR + 170), peakY, midZ + s * (innerR + 170));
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
  const mat = trackD(new THREE.MeshStandardMaterial({ color: 0x305a2d, roughness: 0.96, metalness: 0.0 }));
  group.add(new THREE.Mesh(trackD(geo), mat));
}

/** Places tropical Brazilian palms & green canopies around the twin infield lakes. */
function buildInterlagosLakePalms(opts: InterlagosEnvOptions): void {
  const { group, groundY, rand, trackD } = opts;
  const trunkMat = trackD(new THREE.MeshStandardMaterial({ color: 0x6b533e, roughness: 0.94 }));
  const frondMat = trackD(new THREE.MeshStandardMaterial({ color: 0x2f7a2c, roughness: 0.85, side: THREE.DoubleSide }));
  const trunkGeo = trackD(new THREE.CylinderGeometry(0.18, 0.3, 6.2, 6));
  const frondGeo = trackD(new THREE.ConeGeometry(2.3, 1.3, 6));

  const clusters = [
    { x: -120, z: 98, count: 6 },
    { x: -16, z: 98, count: 7 },
    { x: 84, z: 94, count: 6 },
    { x: -64, z: 122, count: 5 },
    { x: 38, z: 122, count: 5 },
  ];

  for (const cl of clusters) {
    for (let i = 0; i < cl.count; i++) {
      const px = cl.x + (rand() - 0.5) * 18;
      const pz = cl.z + (rand() - 0.5) * 12;
      const sc = 0.85 + rand() * 0.45;
      const g = new THREE.Group();
      g.position.set(px, groundY, pz);
      g.scale.setScalar(sc);

      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.y = 3.1;
      trunk.rotation.z = (rand() - 0.5) * 0.14;
      g.add(trunk);

      const crown = new THREE.Mesh(frondGeo, frondMat);
      crown.position.set(trunk.rotation.z * -2.2, 6.3, 0);
      crown.rotation.x = Math.PI;
      g.add(crown);

      group.add(g);
    }
  }
}

export function buildInterlagosEnvironment(opts: InterlagosEnvOptions): void {
  buildInterlagosEmbankments(opts);
  buildInterlagosLakes(opts);
  buildInterlagosGrandstands(opts);
  buildInterlagosGantriesAndSigns(opts);
  buildInterlagosLakePalms(opts);
  buildSaoPauloSkyline(opts);
  buildInterlagosOuterHills(opts);
}
