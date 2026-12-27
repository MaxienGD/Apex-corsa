import * as THREE from 'three';
import { sampleAtT, TrackData, TracksidePlacement } from './trackMath';
import { WeatherMode } from './types';
import {
  createBarkTexture,
  createCornerSignTexture,
  createFoliageTexture,
  createSponsorBoardTexture,
} from './textures';

export interface SuzukaEnvOptions {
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

/** Finds the Figure-8 crossing indices (underpass & elevated overpass) on Suzuka's spline. */
export function findSuzukaCrossover(track: TrackData): {
  underIdx: number;
  overIdx: number;
  x: number;
  z: number;
  underY: number;
  overY: number;
} {
  const s = track.samples;
  const n = s.length;
  let bestD = Infinity;
  let uIdx = Math.floor(n * 0.435);
  let oIdx = Math.floor(n * 0.839);
  for (let i = 0; i < n; i++) {
    for (let j = i + 80; j < n; j++) {
      if (Math.min(j - i, n - (j - i)) < 80) continue;
      const d = Math.hypot(s[i].x - s[j].x, s[i].z - s[j].z);
      if (d < bestD) {
        bestD = d;
        uIdx = i;
        oIdx = j;
      }
    }
  }
  const under = s[uIdx].y <= s[oIdx].y ? uIdx : oIdx;
  const over = s[uIdx].y <= s[oIdx].y ? oIdx : uIdx;
  return {
    underIdx: under,
    overIdx: over,
    x: s[under].x,
    z: s[under].z,
    underY: s[under].y,
    overY: s[over].y,
  };
}

/** Builds a concrete + red/white striped chevron canvas texture for Suzuka bridge piers and abutments. */
function createHazardChevronTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#dc2626';
  for (let x = -128; x < 384; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 32, 0);
    ctx.lineTo(x - 16, 128);
    ctx.lineTo(x - 48, 128);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 256, 10);
  ctx.fillRect(0, 118, 256, 10);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

/**
 * Builds Suzuka's iconic engineered Figure-8 Crossover Bridge:
 * concrete underpass abutments, chevron-marked twin piers, structural box-girder deck,
 * illuminated sponsor parapet fascia, and sloped earthen embankments on both elevated approaches.
 */
function buildCrossoverBridge(opts: SuzukaEnvOptions): void {
  const { track, group, wallDist, maxAniso, isNight, trackD } = opts;
  const cross = findSuzukaCrossover(track);
  const samples = track.samples;
  const n = samples.length;
  const overSample = samples[cross.overIdx];
  const underSample = samples[cross.underIdx];

  const concreteMat = trackD(
    new THREE.MeshStandardMaterial({ color: 0xcbd2d9, roughness: 0.86, metalness: 0.04 })
  );
  const darkConcreteMat = trackD(
    new THREE.MeshStandardMaterial({ color: 0x8b95a2, roughness: 0.9, metalness: 0.06 })
  );
  const steelMat = trackD(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.65 })
  );
  const chevronTex = trackD(createHazardChevronTexture(maxAniso));
  const chevronMat = trackD(
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: chevronTex, roughness: 0.62 })
  );

  // 1. Concrete deck soffit & structural box-girder spanning cleanly along the overpass spline
  const bridgeLen = 48;
  const deckW = wallDist * 2 + 1.8;
  const girderDepth = 1.45;
  const deckGroup = new THREE.Group();
  deckGroup.position.set(overSample.x, overSample.y, overSample.z);
  deckGroup.rotation.y = overSample.heading;

  // Main underside structural slab (kept tight under over.y so underpass gets >7.5m headroom!)
  const soffit = new THREE.Mesh(
    trackD(new THREE.BoxGeometry(deckW, girderDepth, bridgeLen)),
    concreteMat
  );
  soffit.position.set(0, -girderDepth * 0.5 - 0.16, 0);
  deckGroup.add(soffit);

  // Dual steel I-beam side girders framing the bridge silhouette
  const beamGeo = trackD(new THREE.BoxGeometry(0.65, 1.85, bridgeLen + 0.6));
  for (const sx of [-1, 1]) {
    const beam = new THREE.Mesh(beamGeo, steelMat);
    beam.position.set(sx * (deckW * 0.5 - 0.25), -0.42, 0);
    deckGroup.add(beam);

    // Trackside elevated bridge parapet fence rail
    const rail = new THREE.Mesh(
      trackD(new THREE.BoxGeometry(0.32, 1.15, bridgeLen + 0.4)),
      concreteMat
    );
    rail.position.set(sx * (deckW * 0.5 - 0.18), 0.72, 0);
    deckGroup.add(rail);

    // Red-and-white Japanese racing top trim strip along parapet
    const trim = new THREE.Mesh(
      trackD(new THREE.BoxGeometry(0.38, 0.28, bridgeLen + 0.4)),
      trackD(
        new THREE.MeshStandardMaterial({
          color: 0xd91c2b,
          emissive: isNight ? new THREE.Color(0xb91c1c) : new THREE.Color(0x000000),
          emissiveIntensity: isNight ? 0.5 : 0,
          roughness: 0.4,
        })
      )
    );
    trim.position.set(sx * (deckW * 0.5 - 0.18), 1.42, 0);
    deckGroup.add(trim);
  }

  // Iconic massive sponsor fascia banners mounted on both outer sides of the Crossover Bridge!
  const bridgeBannerA = trackD(
    createSponsorBoardTexture(
      'SUZUKA CIRCUIT',
      '#0b203f',
      '#ffffff',
      '#e10600',
      maxAniso,
      'FIGURE-8 CROSSOVER · JAPANESE GP'
    )
  );
  const bridgeBannerB = trackD(
    createSponsorBoardTexture(
      'CORSA P ZERO',
      '#111827',
      '#facc15',
      '#facc15',
      maxAniso,
      'NIPPON MOTORSPORT · SUZUKA'
    )
  );
  const fasciaGeo = trackD(new THREE.PlaneGeometry(bridgeLen - 2, 2.35));
  for (const sx of [-1, 1]) {
    const mat = trackD(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: sx > 0 ? bridgeBannerA : bridgeBannerB,
        roughness: 0.35,
      })
    );
    const panel = new THREE.Mesh(fasciaGeo, mat);
    panel.position.set(sx * (deckW * 0.5 + 0.16), -0.05, 0);
    panel.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
    deckGroup.add(panel);
  }

  // 2. Sculpted concrete piers & chevron abutments standing safely outside the lower track barriers
  const pierHalfSpan = wallDist + 2.6;
  const pierHeight = Math.max(4.5, overSample.y - girderDepth - (underSample.y - 1.0));
  const pierGeo = trackD(new THREE.BoxGeometry(3.2, pierHeight, deckW - 1.2));
  const plinthGeo = trackD(new THREE.BoxGeometry(4.0, 2.0, deckW + 0.4));
  const chevronGeo = trackD(new THREE.PlaneGeometry(deckW - 1.4, 1.55));
  for (const side of [-1, 1]) {
    // Underpass pier aligned along the underpass heading so zero intrusion onto lower runoff
    const pier = new THREE.Group();
    pier.position.set(
      underSample.x + underSample.rx * side * pierHalfSpan,
      underSample.y,
      underSample.z + underSample.rz * side * pierHalfSpan
    );
    pier.rotation.y = underSample.heading;

    const col = new THREE.Mesh(pierGeo, darkConcreteMat);
    col.position.set(0, pierHeight * 0.5 - 0.8, 0);
    pier.add(col);

    const base = new THREE.Mesh(plinthGeo, concreteMat);
    base.position.set(0, 0.25, 0);
    pier.add(base);

    // Hazard red/white chevron strips facing the lower track
    const chev = new THREE.Mesh(chevronGeo, chevronMat);
    chev.position.set(-side * 1.66, 1.35, 0);
    chev.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    pier.add(chev);

    group.add(pier);
  }

  // Overhead clearance portal banner hanging slightly over underpass entrance facing Degner 2 exit
  const portalMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: trackD(
        createSponsorBoardTexture('CROSSOVER BRIDGE', '#dc2626', '#ffffff', '#facc15', maxAniso, 'SUZUKA · 7.5M CLEARANCE')
      ),
      roughness: 0.36,
    })
  );
  const underPortal = new THREE.Mesh(trackD(new THREE.PlaneGeometry(16, 1.35)), portalMat);
  underPortal.position.set(
    underSample.x - underSample.tx * (deckW * 0.5 + 0.45),
    overSample.y - 0.2,
    underSample.z - underSample.tz * (deckW * 0.5 + 0.45)
  );
  underPortal.rotation.y = underSample.heading + Math.PI;
  group.add(underPortal);

  group.add(deckGroup);

  // 3. Elevated concrete retaining-wall embankments beneath the approaches to/from the bridge
  //    (stops strictly outside the underpass corridor so lower track stays wide open!)
  const wallSideMat = trackD(
    new THREE.MeshStandardMaterial({ color: 0x9aa4af, roughness: 0.88, metalness: 0.05 })
  );
  const buildApproachEmbankment = (startOffset: number, endOffset: number) => {
    const pos: number[] = [];
    const idx: number[] = [];
    const uvs: number[] = [];
    const steps: number[] = [];
    for (let o = startOffset; o <= endOffset; o++) steps.push(o);
    const halfEmbank = wallDist + 0.45;
    for (const side of [-1, 1]) {
      const baseV = pos.length / 3;
      steps.forEach((off, k) => {
        const s = samples[(cross.overIdx + off + n) % n];
        const px = s.x + s.rx * side * halfEmbank;
        const pz = s.z + s.rz * side * halfEmbank;
        pos.push(px, s.y - 0.1, pz);
        pos.push(px, -0.5, pz);
        uvs.push(k * 0.2, 1, k * 0.2, 0);
        if (k < steps.length - 1) {
          const i0 = baseV + k * 2;
          const i1 = i0 + 1;
          const i2 = i0 + 2;
          const i3 = i0 + 3;
          if (side > 0) idx.push(i0, i1, i2, i1, i3, i2);
          else idx.push(i0, i2, i1, i1, i2, i3);
        }
      });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(trackD(geo), wallSideMat);
    mesh.material.side = THREE.DoubleSide;
    group.add(mesh);
  };
  buildApproachEmbankment(-68, -11);
  buildApproachEmbankment(11, 68);
}

/** Builds Suzuka's iconic Motopia Giant Ferris Wheel & adjacent amusement park coaster silhouette. */
function buildSuzukaFerrisWheel(opts: SuzukaEnvOptions, x: number, z: number): void {
  const { group, isNight, maxAniso, trackD } = opts;
  const g = new THREE.Group();
  g.position.set(x, -0.35, z);
  g.rotation.y = 0.72;

  const whiteMat = trackD(
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.34, metalness: 0.55 })
  );
  const redMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: isNight ? new THREE.Color(0xef4444) : new THREE.Color(0x000000),
      emissiveIntensity: isNight ? 0.85 : 0,
      roughness: 0.36,
      metalness: 0.4,
    })
  );
  const blueRimMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      emissive: isNight ? new THREE.Color(0x38bdf8) : new THREE.Color(0x000000),
      emissiveIntensity: isNight ? 0.65 : 0,
      roughness: 0.38,
    })
  );

  const radius = 26;
  const centerY = 32;

  // Heavy plaza base pad
  const pad = new THREE.Mesh(
    trackD(new THREE.CylinderGeometry(20, 22, 1.2, 24)),
    trackD(new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.85 }))
  );
  pad.position.set(0, 0.5, 0);
  g.add(pad);

  // Dual A-frame supporting legs
  const legGeo = trackD(new THREE.BoxGeometry(1.15, 38, 1.15));
  for (const sx of [-5.2, 5.2]) {
    for (const ang of [-0.34, 0.34]) {
      const leg = new THREE.Mesh(legGeo, whiteMat);
      leg.position.set(sx, 17, Math.sin(ang) * 11.5);
      leg.rotation.x = ang;
      g.add(leg);
    }
    const cross = new THREE.Mesh(trackD(new THREE.BoxGeometry(1.0, 1.0, 19)), redMat);
    cross.position.set(sx, 12, 0);
    g.add(cross);
  }

  // Outer twin rings + inner structural ring
  const outerRingGeo = trackD(new THREE.TorusGeometry(radius, 0.55, 8, 48));
  const innerRingGeo = trackD(new THREE.TorusGeometry(radius * 0.68, 0.35, 8, 36));
  for (const sx of [-1.7, 1.7]) {
    const rOut = new THREE.Mesh(outerRingGeo, whiteMat);
    rOut.position.set(sx, centerY, 0);
    rOut.rotation.y = Math.PI / 2;
    g.add(rOut);

    const rIn = new THREE.Mesh(innerRingGeo, blueRimMat);
    rIn.position.set(sx, centerY, 0);
    rIn.rotation.y = Math.PI / 2;
    g.add(rIn);
  }

  // Central hub drum with glowing crimson Suzuka emblem face
  const hub = new THREE.Mesh(trackD(new THREE.CylinderGeometry(4.2, 4.2, 4.6, 20)), redMat);
  hub.position.set(0, centerY, 0);
  hub.rotation.z = Math.PI / 2;
  g.add(hub);

  const spokeGeo = trackD(new THREE.BoxGeometry(0.28, radius * 2, 0.28));
  const podColors = [0xdc2626, 0x2563eb, 0xfacc15, 0xf8fafc, 0x10b981];
  const podMats = podColors.map((c) =>
    trackD(
      new THREE.MeshStandardMaterial({
        color: c,
        emissive: isNight ? new THREE.Color(c) : new THREE.Color(0x000000),
        emissiveIntensity: isNight ? 0.38 : 0,
        roughness: 0.4,
      })
    )
  );
  const podGeo = trackD(new THREE.BoxGeometry(2.6, 2.5, 2.6));
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI;
    const sp = new THREE.Mesh(spokeGeo, whiteMat);
    sp.position.set(0, centerY, 0);
    sp.rotation.x = ang;
    g.add(sp);
  }
  for (let i = 0; i < 24; i++) {
    const ang = (i / 24) * Math.PI * 2;
    const pod = new THREE.Mesh(podGeo, podMats[i % podMats.length]);
    pod.position.set(0, centerY + Math.sin(ang) * (radius + 0.6), Math.cos(ang) * (radius + 0.6));
    g.add(pod);
  }

  // Suzuka Motopia welcome signboard at the base plaza
  const motopiaTex = trackD(
    createSponsorBoardTexture('SUZUKA CIRCUIT PARK', '#dc2626', '#ffffff', '#facc15', maxAniso, 'FERRIS WHEEL · MOTOPIA')
  );
  const sign = new THREE.Mesh(
    trackD(new THREE.PlaneGeometry(18, 2.6)),
    trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, map: motopiaTex, roughness: 0.36 }))
  );
  sign.position.set(0, 3.6, 17);
  g.add(sign);

  // Adjacent graceful roller coaster track arch silhouette behind the wheel
  const coasterPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 24; i++) {
    const u = i / 24;
    const cx = -34 + u * 68;
    const cz = -22 + Math.sin(u * Math.PI * 2) * 14;
    const cy = 6 + Math.pow(Math.sin(u * Math.PI), 1.4) * 20;
    coasterPts.push(new THREE.Vector3(cx, cy, cz));
  }
  const curve = new THREE.CatmullRomCurve3(coasterPts);
  const railTube = new THREE.Mesh(
    trackD(new THREE.TubeGeometry(curve, 36, 0.55, 6, false)),
    blueRimMat
  );
  g.add(railTube);
  const pillarGeo = trackD(new THREE.CylinderGeometry(0.32, 0.45, 1, 6));
  for (let i = 2; i < coasterPts.length - 1; i += 3) {
    const p = coasterPts[i];
    const pil = new THREE.Mesh(pillarGeo, whiteMat);
    pil.scale.set(1, p.y, 1);
    pil.position.set(p.x, p.y * 0.5, p.z);
    g.add(pil);
  }

  group.add(g);
}

/** Builds a traditional vermilion Japanese Torii gate welcoming fans to the Suzuka hillside plaza. */
function buildToriiGate(opts: SuzukaEnvOptions, x: number, y: number, z: number, rotY: number): void {
  const { group, trackD } = opts;
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;

  const vermilionMat = trackD(
    new THREE.MeshStandardMaterial({ color: 0xc82320, roughness: 0.42, metalness: 0.08 })
  );
  const darkMat = trackD(
    new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.55, metalness: 0.15 })
  );
  const goldMat = trackD(
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3, metalness: 0.72 })
  );

  for (const sx of [-4.4, 4.4]) {
    const base = new THREE.Mesh(trackD(new THREE.CylinderGeometry(0.72, 0.85, 1.8, 10)), darkMat);
    base.position.set(sx, 0.9, 0);
    g.add(base);
    const pillar = new THREE.Mesh(trackD(new THREE.CylinderGeometry(0.52, 0.62, 10.6, 10)), vermilionMat);
    pillar.position.set(sx, 6.2, 0);
    g.add(pillar);
  }
  const nuki = new THREE.Mesh(trackD(new THREE.BoxGeometry(12.8, 0.75, 0.65)), vermilionMat);
  nuki.position.set(0, 8.9, 0);
  g.add(nuki);
  const kasagi = new THREE.Mesh(trackD(new THREE.BoxGeometry(15.2, 0.95, 1.35)), vermilionMat);
  kasagi.position.set(0, 11.4, 0);
  g.add(kasagi);
  const cap = new THREE.Mesh(trackD(new THREE.BoxGeometry(15.6, 0.42, 1.5)), darkMat);
  cap.position.set(0, 12.05, 0);
  g.add(cap);
  const tablet = new THREE.Mesh(trackD(new THREE.BoxGeometry(1.5, 2.2, 0.45)), darkMat);
  tablet.position.set(0, 10.1, 0);
  g.add(tablet);
  const trim = new THREE.Mesh(trackD(new THREE.BoxGeometry(1.1, 1.7, 0.5)), goldMat);
  trim.position.set(0, 10.1, 0);
  g.add(trim);

  group.add(g);
}

/** Builds Suzuka's tall white-and-crimson Control/Timing Tower overlooking the Main Straight. */
function buildSuzukaTower(opts: SuzukaEnvOptions): void {
  const { group, pitPlacement, maxAniso, isNight, trackD } = opts;
  const g = new THREE.Group();
  g.position.set(pitPlacement.x - 14.5, pitPlacement.y - 0.2, pitPlacement.z + 20);
  g.rotation.y = pitPlacement.rotationY;

  const whiteMat = trackD(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.42 }));
  const redMat = trackD(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.36 }));
  const glassMat = trackD(
    new THREE.MeshStandardMaterial({
      color: isNight ? 0x38bdf8 : 0x1e3a5f,
      emissive: isNight ? new THREE.Color(0x0284c7) : new THREE.Color(0x000000),
      emissiveIntensity: isNight ? 0.5 : 0,
      roughness: 0.16,
      metalness: 0.8,
    })
  );

  // Tapered main concrete tower shaft
  const shaft = new THREE.Mesh(trackD(new THREE.BoxGeometry(6.8, 34, 6.8)), whiteMat);
  shaft.position.set(0, 17, 0);
  g.add(shaft);

  // Crimson racing stripe fins running vertically up the shaft
  const fin = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.45, 34, 7.2)), redMat);
  fin.position.set(3.45, 17, 0);
  g.add(fin);

  // Cantilevered VIP observation decks
  for (const [yy, w] of [[24, 10.6], [30, 12.2]] as const) {
    const slab = new THREE.Mesh(trackD(new THREE.BoxGeometry(w, 1.0, w)), whiteMat);
    slab.position.set(0, yy, 0);
    g.add(slab);
    const glass = new THREE.Mesh(trackD(new THREE.BoxGeometry(w - 0.8, 3.6, w - 0.8)), glassMat);
    glass.position.set(0, yy + 2.3, 0);
    g.add(glass);
  }
  const crown = new THREE.Mesh(trackD(new THREE.BoxGeometry(12.8, 1.2, 12.8)), redMat);
  crown.position.set(0, 34.6, 0);
  g.add(crown);

  const signTex = trackD(
    createSponsorBoardTexture('SUZUKA', '#0b203f', '#ffffff', '#e10600', maxAniso, 'RACE CONTROL')
  );
  const sign = new THREE.Mesh(
    trackD(new THREE.PlaneGeometry(11.2, 2.2)),
    trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, map: signTex, roughness: 0.34 }))
  );
  sign.position.set(6.48, 34.6, 0);
  sign.rotation.y = Math.PI / 2;
  g.add(sign);

  // Tall broadcast antenna mast
  const mast = new THREE.Mesh(trackD(new THREE.CylinderGeometry(0.14, 0.32, 12, 6)), whiteMat);
  mast.position.set(0, 41, 0);
  g.add(mast);

  group.add(g);
}

/** Builds blooming Japanese Sakura (cherry blossom) and Autumn Momiji maple groves around Suzuka. */
function buildSakuraAndMapleGroves(opts: SuzukaEnvOptions): void {
  const { track, group, wallDist, maxAniso, trackD, isTooCloseToTrack, isInsideBuildingFootprint, rand } = opts;

  const barkTex = trackD(createBarkTexture(maxAniso, '#3c2e2a'));
  const trunkMat = trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, map: barkTex, roughness: 0.94 }));
  const sakuraTex = trackD(createFoliageTexture(maxAniso, false));
  const sakuraMat = trackD(
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: sakuraTex, roughness: 0.86, metalness: 0.0 })
  );

  const sakuraSpots: Array<{ x: number; z: number; y: number; s: number; pink: boolean }> = [];

  // Curated clusters flanking First Turn, 'S' Curves, Casio Triangle, Hairpin, and Spoon Curve spectator banks
  const anchors: Array<{ t: number; side: 1 | -1; count: number; spread: number; pinkRatio: number }> = [
    { t: 0.08, side: -1, count: 14, spread: 26, pinkRatio: 0.78 },
    { t: 0.13, side: -1, count: 18, spread: 34, pinkRatio: 0.72 },
    { t: 0.21, side: 1, count: 16, spread: 28, pinkRatio: 0.55 },
    { t: 0.28, side: -1, count: 14, spread: 28, pinkRatio: 0.65 },
    { t: 0.51, side: 1, count: 16, spread: 30, pinkRatio: 0.7 },
    { t: 0.68, side: 1, count: 18, spread: 32, pinkRatio: 0.62 },
    { t: 0.94, side: -1, count: 16, spread: 26, pinkRatio: 0.85 },
    { t: 0.97, side: -1, count: 12, spread: 22, pinkRatio: 0.8 },
  ];

  for (const a of anchors) {
    const base = sampleAtT(track, a.t);
    for (let k = 0; k < a.count; k++) {
      const distOut = wallDist + 9 + rand() * a.spread;
      const along = (rand() - 0.5) * 42;
      const px = base.x + base.rx * a.side * distOut + base.tx * along;
      const pz = base.z + base.rz * a.side * distOut + base.tz * along;
      if (isTooCloseToTrack(px, pz, wallDist + 5.5)) continue;
      if (isInsideBuildingFootprint(px, pz, 4.0)) continue;
      sakuraSpots.push({
        x: px,
        z: pz,
        y: Math.max(-0.2, base.y * 0.25),
        s: 0.8 + rand() * 0.65,
        pink: rand() < a.pinkRatio,
      });
    }
  }

  if (sakuraSpots.length === 0) return;

  const trunkGeo = trackD(new THREE.CylinderGeometry(0.24, 0.52, 4.8, 7));
  trunkGeo.translate(0, 2.4, 0);
  const crownGeo = trackD(new THREE.DodecahedronGeometry(3.4, 1));
  crownGeo.scale(1.18, 0.72, 1.18);
  crownGeo.translate(0, 5.4, 0);

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, sakuraSpots.length);
  const crowns = new THREE.InstancedMesh(crownGeo, sakuraMat, sakuraSpots.length);
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const sakuraPalette = [0xf9a8d4, 0xfbcfe8, 0xf472b6, 0xfce7f3];
  const maplePalette = [0xdc2626, 0xea580c, 0xf59e0b];

  sakuraSpots.forEach((sp, i) => {
    dummy.position.set(sp.x, sp.y, sp.z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.setScalar(sp.s);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    crowns.setMatrixAt(i, dummy.matrix);
    const pal = sp.pink ? sakuraPalette : maplePalette;
    col.setHex(pal[Math.floor(rand() * pal.length)]);
    crowns.setColorAt(i, col);
  });
  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  group.add(trunks, crowns);
}

/** Builds authentic Japanese Grand Prix overhead sponsor gantries & tire bridges across key corners. */
function buildSuzukaGantriesAndSigns(opts: SuzukaEnvOptions): void {
  const { track, group, wallDist, maxAniso, trackD } = opts;
  const steelMat = trackD(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.72 })
  );

  const gantries: Array<{ t: number; label: string; sub: string; bg: string; fg: string; ac: string }> = [
    { t: 0.12, label: 'FIRST CURVE', sub: 'SUZUKA CIRCUIT · JAPANESE GP', bg: '#0b203f', fg: '#ffffff', ac: '#e10600' },
    { t: 0.22, label: "'S' CURVES", sub: 'CORSA P ZERO', bg: '#0f172a', fg: '#facc15', ac: '#facc15' },
    { t: 0.305, label: 'DUNLOP', sub: 'DUNLOP CURVE · SUZUKA', bg: '#facc15', fg: '#111827', ac: '#dc2626' },
    { t: 0.36, label: 'NIPPON AIR', sub: 'DEGNER 1 – 2', bg: '#0369a1', fg: '#ffffff', ac: '#f8fafc' },
    { t: 0.515, label: 'FUJI CHRONO', sub: 'HAIRPIN · SECTOR 2', bg: '#064e3b', fg: '#fef3c7', ac: '#10b981' },
    { t: 0.685, label: 'VELOCE ENERGY', sub: 'SPOON CURVE', bg: '#7f1d1d', fg: '#ffffff', ac: '#facc15' },
    { t: 0.90, label: 'KANSAI AERO', sub: '130R · FLAT OUT', bg: '#0f172a', fg: '#38bdf8', ac: '#e10600' },
  ];

  const span = track.circuit.trackWidth + 5.8;
  const pillarGeo = trackD(new THREE.BoxGeometry(0.9, 8.8, 0.9));
  const beamGeo = trackD(new THREE.BoxGeometry(span + 1.4, 1.85, 1.55));
  const bannerGeo = trackD(new THREE.PlaneGeometry(span - 0.8, 1.68));

  for (const gs of gantries) {
    const s = sampleAtT(track, gs.t);
    const gg = new THREE.Group();
    gg.position.set(s.x, s.y, s.z);
    gg.rotation.y = s.heading;

    for (const sx of [-1, 1]) {
      const p = new THREE.Mesh(pillarGeo, steelMat);
      p.position.set(sx * (span * 0.5), 4.4, 0);
      gg.add(p);
    }
    const beam = new THREE.Mesh(beamGeo, steelMat);
    beam.position.set(0, 8.2, 0);
    gg.add(beam);

    const tex = trackD(createSponsorBoardTexture(gs.label, gs.bg, gs.fg, gs.ac, maxAniso, gs.sub));
    const bMat = trackD(
      new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex, roughness: 0.35 })
    );
    const front = new THREE.Mesh(bannerGeo, bMat);
    front.position.set(0, 8.2, -0.82);
    front.rotation.y = Math.PI;
    const back = new THREE.Mesh(bannerGeo, bMat);
    back.position.set(0, 8.2, 0.82);
    gg.add(front, back);
    group.add(gg);
  }

  // Iconic trackside corner nameplates
  const signs: Array<{ t: number; title: string; turn: string; side: 1 | -1 }> = [
    { t: 0.134, title: 'FIRST CURVE', turn: 'T1–T2', side: -1 },
    { t: 0.219, title: 'S CURVES', turn: 'T3–T6', side: 1 },
    { t: 0.306, title: 'DUNLOP', turn: 'T7', side: -1 },
    { t: 0.353, title: 'DEGNER 1', turn: 'T8', side: -1 },
    { t: 0.392, title: 'DEGNER 2', turn: 'T9', side: -1 },
    { t: 0.519, title: 'HAIRPIN', turn: 'T11', side: 1 },
    { t: 0.595, title: '200R', turn: 'T12', side: -1 },
    { t: 0.687, title: 'SPOON', turn: 'T13–T14', side: 1 },
    { t: 0.898, title: '130R', turn: 'T15', side: -1 },
    { t: 0.947, title: 'CASIO TRIANGLE', turn: 'T16–T18', side: -1 },
  ];

  const postGeo = trackD(new THREE.CylinderGeometry(0.11, 0.13, 3.6, 6));
  const boardGeo = trackD(new THREE.BoxGeometry(0.24, 1.35, 3.6));
  for (const sc of signs) {
    const s = sampleAtT(track, sc.t);
    const sg = new THREE.Group();
    sg.position.set(s.x + s.rx * sc.side * (wallDist + 1.8), s.y, s.z + s.rz * sc.side * (wallDist + 1.8));
    sg.rotation.y = s.heading;
    const post = new THREE.Mesh(postGeo, steelMat);
    post.position.set(0, 1.8, 0);
    const tex = trackD(createCornerSignTexture(sc.turn, sc.title, '#dc2626', maxAniso, 'SUZUKA CIRCUIT'));
    const board = new THREE.Mesh(
      boardGeo,
      trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex, roughness: 0.38 }))
    );
    board.position.set(0, 3.2, 0);
    board.rotation.y = sc.side > 0 ? -Math.PI * 0.18 : Math.PI * 0.18;
    sg.add(post, board);
    group.add(sg);
  }
}

/** Builds soft rolling Mie Prefecture mountain horizon hills strictly outside the entire Suzuka circuit. */
function buildMieMountainRing(opts: SuzukaEnvOptions): void {
  const { track, group, trackD } = opts;
  const { minX, maxX, minZ, maxZ } = track.bounds;
  const midX = (minX + maxX) * 0.5;
  const midZ = (minZ + maxZ) * 0.5;
  const halfSpan = Math.max(maxX - minX, maxZ - minZ) * 0.5;
  const innerR = halfSpan + 240; // guaranteed far outside entire Figure-8
  const outerR = innerR + 360;

  const segs = 72;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const ang = (i / segs) * Math.PI * 2;
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const wave =
      Math.sin(ang * 3 + 0.6) * 28 +
      Math.cos(ang * 5 - 1.1) * 18 +
      Math.sin(ang * 9 + 0.3) * 10;
    const peakY = Math.max(16, 46 + wave);
    // Inner skirt buried gently below ground
    pos.push(midX + c * innerR, -2, midZ + s * innerR);
    // Mid ridge peak
    pos.push(midX + c * (innerR + 170), peakY, midZ + s * (innerR + 170));
    // Outer dropoff
    pos.push(midX + c * outerR, -4, midZ + s * outerR);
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
  const mat = trackD(
    new THREE.MeshStandardMaterial({ color: 0x355c3c, roughness: 0.96, metalness: 0.0 })
  );
  group.add(new THREE.Mesh(trackD(geo), mat));
}

/** Builds clean Japanese GP marshal stations and white festival vendor pavilions around the Fanzone. */
function buildSuzukaPavilions(opts: SuzukaEnvOptions): void {
  const { group, isNight, trackD } = opts;
  const whiteMat = trackD(new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.5 }));
  const redRoofMat = trackD(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.48 }));
  const lanternMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: new THREE.Color(0xf59e0b),
      emissiveIntensity: isNight ? 1.15 : 0.2,
      roughness: 0.4,
    })
  );

  // Small row of clean red/white Japanese GP fanzone vendor booths near Ferris wheel & Main Straight
  const tentGeo = trackD(new THREE.BoxGeometry(8, 3.8, 6));
  const roofGeo = trackD(new THREE.ConeGeometry(6.2, 2.6, 4));
  const lanternGeo = trackD(new THREE.SphereGeometry(0.45, 8, 8));
  for (let i = 0; i < 4; i++) {
    const t = new THREE.Group();
    t.position.set(-46 - i * 11, -0.35, 118 + i * 7);
    t.rotation.y = 0.58;
    const body = new THREE.Mesh(tentGeo, whiteMat);
    body.position.y = 1.9;
    const roof = new THREE.Mesh(roofGeo, redRoofMat);
    roof.position.y = 5.1;
    roof.rotation.y = Math.PI / 4;
    const l1 = new THREE.Mesh(lanternGeo, lanternMat);
    l1.position.set(4.1, 3.2, 2.6);
    const l2 = new THREE.Mesh(lanternGeo, lanternMat);
    l2.position.set(4.1, 3.2, -2.6);
    t.add(body, roof, l1, l2);
    group.add(t);
  }
}

export function buildSuzukaEnvironment(opts: SuzukaEnvOptions): void {
  // 1. Iconic engineered Figure-8 Crossover Bridge + underpass piers & embankments
  buildCrossoverBridge(opts);

  // 2. Massive Motopia Giant Ferris Wheel + coaster silhouette overlooking Main Straight / Casio Triangle
  buildSuzukaFerrisWheel(opts, -74, 198);

  // 3. Traditional Vermilion Japanese Torii gate at the Turn 1 hillside plaza
  buildToriiGate(opts, -48, -0.35, -38, Math.PI * 0.48);

  // 4. Suzuka Circuit Timing & Control Tower overlooking the Main Straight
  buildSuzukaTower(opts);

  // 5. Blooming pink Sakura & Momiji maple groves flanking spectator banks
  buildSakuraAndMapleGroves(opts);

  // 6. Authentic Japanese GP overhead sponsor gantries & corner nameplates
  buildSuzukaGantriesAndSigns(opts);

  // 7. Fanzone festival pavilions & glowing lanterns
  buildSuzukaPavilions(opts);

  // 8. Soft Mie-prefecture valley mountain ring strictly outside the entire Figure-8
  buildMieMountainRing(opts);
}
