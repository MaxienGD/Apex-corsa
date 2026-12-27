import * as THREE from 'three';
import { TrackData } from './trackMath';
import { WeatherMode } from './types';
import {
  createContactShadowTexture,
  createCornerSignTexture,
  createMediterraneanWaterTexture,
  createPalmBarkTexture,
  createPalmFrondTexture,
  createPoolWaterTexture,
  createRivieraFacadeTexture,
  createSponsorBoardTexture,
  createStoneQuayTexture,
} from './textures';

export interface MonacoEnvOptions {
  track: TrackData;
  group: THREE.Group;
  wallDist: number;
  maxAniso: number;
  weather: WeatherMode;
  isNight: boolean;
  receiveShadow: boolean;
  trackD: <T extends { dispose: () => void }>(d: T) => T;
  isTooCloseToTrack: (x: number, z: number, minClearance: number) => boolean;
  isInsideBuildingFootprint: (x: number, z: number, pad?: number) => boolean;
  rand: () => number;
}

function buildCausewaySkirt(
  track: TrackData,
  halfSpan: number,
  topYOffset: number,
  bottomY: number
): THREE.BufferGeometry {
  const samples = track.samples;
  const n = samples.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let side of [-1, 1]) {
    const baseVertex = positions.length / 3;
    for (let i = 0; i <= n; i++) {
      const s = samples[i % n];
      const u = (i * (track.totalLength / n)) / 18;
      const px = s.x + s.rx * side * halfSpan;
      const pz = s.z + s.rz * side * halfSpan;
      const topY = s.y + topYOffset;
      positions.push(px, bottomY, pz);
      uvs.push(u, 0);
      positions.push(px, topY, pz);
      uvs.push(u, 1);
    }
    for (let i = 0; i < n; i++) {
      const b = baseVertex + i * 2;
      if (side > 0) {
        indices.push(b, b + 2, b + 1);
        indices.push(b + 1, b + 2, b + 3);
      } else {
        indices.push(b, b + 1, b + 2);
        indices.push(b + 1, b + 3, b + 2);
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

function buildRoadDeckCap(track: TrackData, halfSpan: number, yOffset: number): THREE.BufferGeometry {
  const samples = track.samples;
  const n = samples.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= n; i++) {
    const s = samples[i % n];
    const v = (i * (track.totalLength / n)) / 12;
    positions.push(s.x - s.rx * halfSpan, s.y + yOffset, s.z - s.rz * halfSpan);
    uvs.push(0, v);
    positions.push(s.x + s.rx * halfSpan, s.y + yOffset, s.z + s.rz * halfSpan);
    uvs.push(1, v);
  }
  for (let i = 0; i < n; i++) {
    const b = i * 2;
    indices.push(b, b + 1, b + 2);
    indices.push(b + 1, b + 3, b + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Builds a curved Louis II Tunnel shell strictly aligned to a slice of track samples. */
function buildLouisTunnel(
  opts: MonacoEnvOptions,
  startIdx: number,
  endIdx: number
): void {
  const { track, group, wallDist, maxAniso, isNight, trackD } = opts;
  const samples = track.samples;
  const n = samples.length;
  const count = endIdx - startIdx;
  if (count < 8) return;

  const tunHalfW = wallDist + 1.4;
  const tunH = 10.6; // Generous headroom so chase cameras never clip the tunnel roof!
  const wallThick = 1.6;

  // Inner vaulted arch profile (u: 0 -> 1 across left wall, curved ceiling, right wall)
  const archPts = [
    { x: -tunHalfW, y: -0.3 },
    { x: -tunHalfW, y: 6.4 },
    { x: -tunHalfW * 0.86, y: 8.8 },
    { x: -tunHalfW * 0.48, y: tunH },
    { x: 0, y: tunH + 0.4 },
    { x: tunHalfW * 0.48, y: tunH },
    { x: tunHalfW * 0.86, y: 8.8 },
    { x: tunHalfW, y: 6.4 },
    { x: tunHalfW, y: -0.3 },
  ];

  const outerPts = [
    { x: -tunHalfW - wallThick, y: -0.8 },
    { x: -tunHalfW - wallThick, y: 7.4 },
    { x: -tunHalfW * 0.82, y: 10.2 },
    { x: 0, y: tunH + 2.0 },
    { x: tunHalfW * 0.82, y: 10.2 },
    { x: tunHalfW + wallThick, y: 7.4 },
    { x: tunHalfW + wallThick, y: -0.8 },
  ];

  const buildTubeShell = (profile: Array<{ x: number; y: number }>, flip: boolean) => {
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const m = profile.length;
    for (let k = 0; k <= count; k++) {
      const s = samples[(startIdx + k) % n];
      const v = k * 0.14;
      for (let j = 0; j < m; j++) {
        const pt = profile[j];
        positions.push(s.x + s.rx * pt.x, s.y + pt.y, s.z + s.rz * pt.x);
        uvs.push(j / (m - 1), v);
      }
    }
    for (let k = 0; k < count; k++) {
      for (let j = 0; j < m - 1; j++) {
        const a = k * m + j;
        const b = a + 1;
        const c = (k + 1) * m + j;
        const d = c + 1;
        if (flip) {
          indices.push(a, b, c, b, d, c);
        } else {
          indices.push(a, c, b, b, c, d);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return trackD(geo);
  };

  const innerConcreteMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0x3b4450,
      roughness: 0.88,
      metalness: 0.06,
      side: THREE.DoubleSide,
    })
  );
  const outerConcreteMat = trackD(
    new THREE.MeshStandardMaterial({
      color: isNight ? 0x2c3645 : 0xc6bba8,
      roughness: 0.82,
      metalness: 0.06,
      side: THREE.DoubleSide,
    })
  );

  group.add(new THREE.Mesh(buildTubeShell(archPts, false), innerConcreteMat));
  group.add(new THREE.Mesh(buildTubeShell(outerPts, true), outerConcreteMat));

  // Green rooftop landscaped promenade over the tunnel (Fairmont / Boulevard du Larvotto terrace vibe!)
  const tunRoofGardenMat = trackD(
    new THREE.MeshStandardMaterial({
      color: isNight ? 0x1a3022 : 0x3e6b38,
      roughness: 0.94,
      side: THREE.DoubleSide,
    })
  );
  const roofPositions: number[] = [];
  const roofIndices: number[] = [];
  const roofHalf = tunHalfW * 0.76;
  for (let k = 0; k <= count; k++) {
    const s = samples[(startIdx + k) % n];
    roofPositions.push(s.x - s.rx * roofHalf, s.y + tunH + 1.88, s.z - s.rz * roofHalf);
    roofPositions.push(s.x + s.rx * roofHalf, s.y + tunH + 1.88, s.z + s.rz * roofHalf);
  }
  for (let k = 0; k < count; k++) {
    const b = k * 2;
    roofIndices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
  }
  const roofGardenGeo = new THREE.BufferGeometry();
  roofGardenGeo.setAttribute('position', new THREE.Float32BufferAttribute(roofPositions, 3));
  roofGardenGeo.setIndex(roofIndices);
  roofGardenGeo.computeVertexNormals();
  group.add(new THREE.Mesh(trackD(roofGardenGeo), tunRoofGardenMat));

  // Fairmont-style tiered hotel terrace blocks + crisp stone parapet curbs framing the tunnel roof garden
  const fairmontMat = trackD(
    new THREE.MeshStandardMaterial({
      color: isNight ? 0x334155 : 0xe5d8c2,
      roughness: 0.76,
    })
  );
  const fairmontTrimMat = trackD(
    new THREE.MeshStandardMaterial({
      color: isNight ? 0x1e293b : 0xb5593c,
      roughness: 0.85,
    })
  );
  const parapetPositions: number[] = [];
  const parapetIndices: number[] = [];
  for (const sideS of [-1, 1]) {
    const baseV = parapetPositions.length / 3;
    for (let k = 0; k <= count; k++) {
      const s = samples[(startIdx + k) % n];
      const ox = s.x + s.rx * sideS * roofHalf;
      const oz = s.z + s.rz * sideS * roofHalf;
      parapetPositions.push(ox, s.y + tunH + 1.88, oz);
      parapetPositions.push(ox, s.y + tunH + 3.05, oz);
    }
    for (let k = 0; k < count; k++) {
      const b = baseV + k * 2;
      parapetIndices.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
    }
  }
  const parapetGeo = new THREE.BufferGeometry();
  parapetGeo.setAttribute('position', new THREE.Float32BufferAttribute(parapetPositions, 3));
  parapetGeo.setIndex(parapetIndices);
  parapetGeo.computeVertexNormals();
  group.add(new THREE.Mesh(trackD(parapetGeo), outerConcreteMat));

  for (let k = 6; k < count - 6; k += 14) {
    const s = samples[(startIdx + k) % n];
    const terraceBlock = new THREE.Mesh(trackD(new THREE.BoxGeometry(7.2, 4.6, 13.5)), fairmontMat);
    terraceBlock.position.set(s.x - s.rx * 3.8, s.y + tunH + 4.1, s.z - s.rz * 3.8);
    terraceBlock.rotation.y = s.heading;
    const cap = new THREE.Mesh(trackD(new THREE.BoxGeometry(7.6, 0.55, 13.9)), fairmontTrimMat);
    cap.position.set(s.x - s.rx * 3.8, s.y + tunH + 6.55, s.z - s.rz * 3.8);
    cap.rotation.y = s.heading;
    group.add(terraceBlock, cap);
  }

  // Ribbed interior structural arches (strictly INSIDE the shell — zero poke-through!) + glowing recessed LEDs
  const ribMat = trackD(new THREE.MeshStandardMaterial({ color: 0x222933, roughness: 0.85 }));
  const ledMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xfff8e1,
      emissive: new THREE.Color(0xffefc2),
      emissiveIntensity: isNight ? 2.4 : 1.75,
      roughness: 0.15,
    })
  );
  const ledGeo = trackD(new THREE.BoxGeometry(0.95, 0.24, 3.6));
  const sideReflectorGeo = trackD(new THREE.BoxGeometry(0.18, 0.55, 1.4));
  const amberMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: new THREE.Color(0xf59e0b),
      emissiveIntensity: isNight ? 1.8 : 0.9,
      roughness: 0.2,
    })
  );

  const ribCount = Math.floor(count / 4) + 1;
  // Narrower ceiling beam tucked cleanly beneath the inner arch vault
  const ribGeo = trackD(new THREE.BoxGeometry(tunHalfW * 1.12, 0.42, 0.65));
  const ribs = new THREE.InstancedMesh(ribGeo, ribMat, ribCount);
  const leds = new THREE.InstancedMesh(ledGeo, ledMat, ribCount * 2);
  const reflectors = new THREE.InstancedMesh(sideReflectorGeo, amberMat, ribCount * 2);
  const dummy = new THREE.Object3D();

  let ri = 0;
  let li = 0;
  let rfi = 0;
  for (let k = 0; k <= count; k += 4) {
    const s = samples[(startIdx + k) % n];
    dummy.position.set(s.x, s.y + tunH - 0.12, s.z);
    dummy.rotation.set(0, s.heading, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    if (ri < ribCount) ribs.setMatrixAt(ri++, dummy.matrix);

    // Dual rows of overhead warm-white tunnel lighting bars
    for (const lx of [-3.6, 3.6]) {
      dummy.position.set(s.x + s.rx * lx, s.y + tunH - 0.28, s.z + s.rz * lx);
      dummy.rotation.set(0, s.heading, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      if (li < ribCount * 2) leds.setMatrixAt(li++, dummy.matrix);
    }

    // Subtle amber side-wall guide markers
    for (const sd of [-1, 1]) {
      dummy.position.set(s.x + s.rx * sd * (tunHalfW - 0.14), s.y + 1.85, s.z + s.rz * sd * (tunHalfW - 0.14));
      dummy.rotation.set(0, s.heading, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      if (rfi < ribCount * 2) reflectors.setMatrixAt(rfi++, dummy.matrix);
    }
  }
  ribs.count = ri;
  leds.count = li;
  reflectors.count = rfi;
  ribs.computeBoundingSphere();
  leds.computeBoundingSphere();
  reflectors.computeBoundingSphere();
  group.add(ribs, leds, reflectors);

  // Portals with clean limestone fascia & "TUNNEL LOUIS II" signage
  const portalTex = trackD(createSponsorBoardTexture('TUNNEL LOUIS II', '#111827', '#ffffff', '#e11d48', maxAniso));
  const portalSignMat = trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, map: portalTex, roughness: 0.4 }));
  for (const [idx, isExit] of [
    [startIdx, false],
    [endIdx, true],
  ] as const) {
    const s = samples[idx % n];
    const portal = new THREE.Group();
    portal.position.set(s.x, s.y, s.z);
    portal.rotation.y = s.heading;

    const beam = new THREE.Mesh(
      trackD(new THREE.BoxGeometry(tunHalfW * 2 + wallThick * 2 + 1.2, 2.2, 2.2)),
      outerConcreteMat
    );
    beam.position.set(0, tunH + 1.2, 0);
    portal.add(beam);

    const sign = new THREE.Mesh(trackD(new THREE.PlaneGeometry(14, 1.55)), portalSignMat);
    sign.position.set(0, tunH + 0.9, isExit ? 1.15 : -1.15);
    if (!isExit) sign.rotation.y = Math.PI;
    portal.add(sign);

    // Side abutment columns anchoring cleanly into harbor quay
    for (const sd of [-1, 1]) {
      const col = new THREE.Mesh(
        trackD(new THREE.BoxGeometry(wallThick + 1.0, tunH + 2.4, 2.4)),
        outerConcreteMat
      );
      col.position.set(sd * (tunHalfW + wallThick * 0.5 + 0.2), tunH * 0.5 - 0.1, 0);
      portal.add(col);
    }
    group.add(portal);
  }
}

/** Builds a composite luxury multi-deck Mediterranean superyacht. */
function buildSuperyacht(
  length: number,
  isNight: boolean,
  trackD: <T extends { dispose: () => void }>(d: T) => T,
  hullWhiteMat: THREE.MeshPhysicalMaterial,
  hullAccentMat: THREE.MeshStandardMaterial,
  teakMat: THREE.MeshStandardMaterial,
  glassMat: THREE.MeshPhysicalMaterial,
  glowMat: THREE.MeshStandardMaterial
): THREE.Group {
  const g = new THREE.Group();
  const beam = length * 0.24;

  // Sleek pointed bow hull shape extruded upward
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-beam * 0.5, -length * 0.48);
  hullShape.lineTo(beam * 0.5, -length * 0.48);
  hullShape.quadraticCurveTo(beam * 0.54, length * 0.12, 0, length * 0.54);
  hullShape.quadraticCurveTo(-beam * 0.54, length * 0.12, -beam * 0.5, -length * 0.48);
  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: length * 0.085,
    bevelEnabled: true,
    bevelThickness: 0.22,
    bevelSize: 0.18,
    bevelSegments: 2,
  });
  hullGeo.rotateX(-Math.PI / 2);
  const hull = new THREE.Mesh(trackD(hullGeo), hullWhiteMat);
  hull.position.y = 0.05;
  g.add(hull);

  // Dark waterline stripe
  const stripeGeo = new THREE.BoxGeometry(beam * 0.96, 0.34, length * 0.78);
  const stripe = new THREE.Mesh(trackD(stripeGeo), hullAccentMat);
  stripe.position.set(0, 0.42, -length * 0.06);
  g.add(stripe);

  // Warm teak main deck inlay
  const teak = new THREE.Mesh(
    trackD(new THREE.BoxGeometry(beam * 0.78, 0.12, length * 0.68)),
    teakMat
  );
  teak.position.set(0, length * 0.085 + 0.18, -length * 0.06);
  g.add(teak);

  // Main saloon superstructure deck
  const d1 = new THREE.Mesh(
    trackD(new THREE.BoxGeometry(beam * 0.72, length * 0.075, length * 0.46)),
    hullWhiteMat
  );
  d1.position.set(0, length * 0.125 + 0.15, -length * 0.05);
  g.add(d1);

  const w1 = new THREE.Mesh(
    trackD(new THREE.BoxGeometry(beam * 0.75, length * 0.032, length * 0.38)),
    isNight ? glowMat : glassMat
  );
  w1.position.set(0, length * 0.13 + 0.15, -length * 0.04);
  g.add(w1);

  // Upper flybridge deck
  const d2 = new THREE.Mesh(
    trackD(new THREE.BoxGeometry(beam * 0.56, length * 0.062, length * 0.3)),
    hullWhiteMat
  );
  d2.position.set(0, length * 0.188 + 0.18, -length * 0.08);
  g.add(d2);

  const w2 = new THREE.Mesh(
    trackD(new THREE.BoxGeometry(beam * 0.59, length * 0.025, length * 0.24)),
    isNight ? glowMat : glassMat
  );
  w2.position.set(0, length * 0.192 + 0.18, -length * 0.07);
  g.add(w2);

  // Radar arch mast & satcom domes
  const mast = new THREE.Mesh(
    trackD(new THREE.CylinderGeometry(0.14, 0.26, length * 0.16, 6)),
    hullWhiteMat
  );
  mast.position.set(0, length * 0.29, -length * 0.08);
  mast.rotation.x = -0.25;
  g.add(mast);

  const domeGeo = trackD(new THREE.SphereGeometry(0.38, 8, 6));
  for (const sx of [-0.65, 0.65]) {
    const dome = new THREE.Mesh(domeGeo, hullWhiteMat);
    dome.position.set(sx, length * 0.245, -length * 0.08);
    g.add(dome);
  }

  return g;
}

/** Builds lush instanced Mediterranean palms with curved ringed trunks, coconut clusters, and 11 feathery arching fronds. */
function addPalmGroves(
  opts: MonacoEnvOptions,
  positions: Array<{ x: number; y: number; z: number; scale: number }>
): void {
  if (positions.length === 0) return;
  const { group, maxAniso, trackD } = opts;
  const count = positions.length;

  // Tapered gently curving palm trunk with flared base collar
  const trunkH = 7.9;
  const segsY = 12;
  const radSegs = 8;
  const trunkPos: number[] = [];
  const trunkUvs: number[] = [];
  const trunkIdx: number[] = [];
  for (let iy = 0; iy <= segsY; iy++) {
    const t = iy / segsY;
    const y = t * trunkH;
    const curveX = Math.sin(t * Math.PI * 0.85) * 0.42 + t * 0.25;
    const baseFlare = t < 0.16 ? (1 - t / 0.16) * 0.2 : 0;
    const radius = 0.34 * (1 - t * 0.42) + baseFlare;
    for (let ix = 0; ix <= radSegs; ix++) {
      const a = (ix / radSegs) * Math.PI * 2;
      trunkPos.push(curveX + Math.cos(a) * radius, y, Math.sin(a) * radius);
      trunkUvs.push(ix / radSegs, t);
    }
  }
  for (let iy = 0; iy < segsY; iy++) {
    for (let ix = 0; ix < radSegs; ix++) {
      const a = iy * (radSegs + 1) + ix;
      const b = a + 1;
      const c = a + (radSegs + 1);
      const d = c + 1;
      trunkIdx.push(a, c, b, b, c, d);
    }
  }
  const trunkGeo = trackD(new THREE.BufferGeometry());
  trunkGeo.setAttribute('position', new THREE.Float32BufferAttribute(trunkPos, 3));
  trunkGeo.setAttribute('uv', new THREE.Float32BufferAttribute(trunkUvs, 2));
  trunkGeo.setIndex(trunkIdx);
  trunkGeo.computeVertexNormals();

  const trunkTex = trackD(createPalmBarkTexture(maxAniso));
  const trunkMat = trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, map: trunkTex, roughness: 0.94 }));

  // Crown tip offset matching top of curved trunk (t = 1)
  const topCurveX = Math.sin(Math.PI * 0.85) * 0.42 + 0.25;

  // Compact coconut cluster nestled under the fronds
  const cocoGeo = trackD(new THREE.SphereGeometry(0.24, 7, 6));
  const cocoMat = trackD(new THREE.MeshStandardMaterial({ color: 0x5c3e1e, roughness: 0.82 }));

  // Graceful arching V-folded feathery palm frond blade (UV v=0 base, v=1 tip)
  const fSegs = 8;
  const fPos: number[] = [];
  const fUv: number[] = [];
  const fIdx: number[] = [];
  const fLen = 4.6;
  const fHalfW = 1.25;
  for (let i = 0; i <= fSegs; i++) {
    const t = i / fSegs;
    const z = t * fLen;
    // Arches gracefully upward then droops at tip
    const archY = Math.sin(t * Math.PI * 0.82) * 1.15 - t * t * 1.45;
    const widthScale = 0.55 + Math.sin(t * Math.PI * 0.9) * 0.6;
    const w = fHalfW * widthScale;
    const droop = -0.22 * widthScale; // gentle V-fold ridge along center spine
    fPos.push(-w, archY + droop, z);
    fPos.push(0, archY + 0.08, z);
    fPos.push(w, archY + droop, z);
    fUv.push(0, t, 0.5, t, 1, t);
  }
  for (let i = 0; i < fSegs; i++) {
    const r = i * 3;
    fIdx.push(r, r + 3, r + 1, r + 1, r + 3, r + 4);
    fIdx.push(r + 1, r + 4, r + 2, r + 2, r + 4, r + 5);
  }
  const frondGeo = trackD(new THREE.BufferGeometry());
  frondGeo.setAttribute('position', new THREE.Float32BufferAttribute(fPos, 3));
  frondGeo.setAttribute('uv', new THREE.Float32BufferAttribute(fUv, 2));
  frondGeo.setIndex(fIdx);
  frondGeo.computeVertexNormals();

  const frondTex = trackD(createPalmFrondTexture(maxAniso));
  const frondMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: frondTex,
      alphaTest: 0.34,
      side: THREE.DoubleSide,
      roughness: 0.78,
      metalness: 0.02,
    })
  );

  // Soft feathered radial contact shadow under each palm
  const shadowTex = trackD(createContactShadowTexture());
  const shadowGeo = trackD(new THREE.PlaneGeometry(6.8, 6.8));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = trackD(
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.42, depthWrite: false })
  );

  const frondPerTree = 11;
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  const fronds = new THREE.InstancedMesh(frondGeo, frondMat, count * frondPerTree);
  const coconuts = new THREE.InstancedMesh(cocoGeo, cocoMat, count * 3);
  const shadows = new THREE.InstancedMesh(shadowGeo, shadowMat, count);

  const dummy = new THREE.Object3D();
  const c = new THREE.Color();
  const upperShades = [0x3d9950, 0x4aaa5b, 0x358c48];
  const lowerShades = [0x246b36, 0x2a783d, 0x1f5c2f];

  let fi = 0;
  let ci = 0;
  positions.forEach((p, i) => {
    const yawTree = (i * 2.13) % (Math.PI * 2);
    const hScale = p.scale * (0.88 + (i % 5) * 0.055);
    const leanZ = ((i * 29) % 7 - 3) * 0.018;
    dummy.position.set(p.x, p.y - 0.16, p.z);
    dummy.rotation.set(0, yawTree, leanZ);
    dummy.scale.set(p.scale, hScale, p.scale);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    // Exact world-space crown tip matching the curved trunk top
    const localTipX = topCurveX * p.scale;
    const localTipY = trunkH * hScale;
    const worldTipX = p.x + Math.cos(yawTree) * localTipX - Math.sin(leanZ) * localTipY * Math.cos(yawTree);
    const worldTipZ = p.z - Math.sin(yawTree) * localTipX + Math.sin(leanZ) * localTipY * Math.sin(yawTree);
    const worldTipY = p.y - 0.16 + Math.cos(leanZ) * localTipY;

    // Grounded soft shadow disc
    dummy.position.set(p.x + (worldTipX - p.x) * 0.35, p.y + 0.04, p.z + (worldTipZ - p.z) * 0.35);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(p.scale * 1.15);
    dummy.updateMatrix();
    shadows.setMatrixAt(i, dummy.matrix);

    // 3 coconuts nestled directly beneath frond crown
    for (let k = 0; k < 3; k++) {
      const ca = (k / 3) * Math.PI * 2 + i * 0.7;
      dummy.position.set(
        worldTipX + Math.cos(ca) * 0.32 * p.scale,
        worldTipY - 0.35 * p.scale,
        worldTipZ + Math.sin(ca) * 0.32 * p.scale
      );
      dummy.rotation.set(0, ca, 0);
      dummy.scale.setScalar(p.scale * 0.95);
      dummy.updateMatrix();
      coconuts.setMatrixAt(ci++, dummy.matrix);
    }

    // 5 upright sunlit upper fronds + 6 drooping lush lower fronds
    for (let f = 0; f < frondPerTree; f++) {
      const isUpper = f < 5;
      const ringIdx = isUpper ? f : f - 5;
      const ringCount = isUpper ? 5 : 6;
      const yaw = (ringIdx / ringCount) * Math.PI * 2 + (isUpper ? 0.31 : 0) + i * 0.52;
      const pitch = isUpper ? -0.44 + (ringIdx % 2) * 0.12 : 0.14 + (ringIdx % 2) * 0.16;
      const lenScale = (isUpper ? 0.86 : 1.08) * (0.92 + ((i + f) % 3) * 0.09);

      dummy.position.set(worldTipX, worldTipY - (isUpper ? 0.02 : 0.18) * p.scale, worldTipZ);
      dummy.rotation.order = 'YXZ';
      dummy.rotation.set(pitch, yaw, ((i + f) % 2 === 0 ? 1 : -1) * 0.08);
      dummy.scale.set(p.scale * (isUpper ? 0.92 : 1.04), p.scale, p.scale * lenScale);
      dummy.updateMatrix();
      fronds.setMatrixAt(fi, dummy.matrix);

      const palette = isUpper ? upperShades : lowerShades;
      c.setHex(palette[(i + f) % palette.length]);
      fronds.setColorAt(fi, c);
      fi++;
    }
    dummy.rotation.order = 'XYZ';
  });

  trunks.computeBoundingSphere();
  coconuts.count = ci;
  coconuts.instanceMatrix.needsUpdate = true;
  coconuts.computeBoundingSphere();
  shadows.computeBoundingSphere();
  fronds.count = fi;
  fronds.instanceMatrix.needsUpdate = true;
  if (fronds.instanceColor) fronds.instanceColor.needsUpdate = true;
  fronds.computeBoundingSphere();
  group.add(shadows, trunks, coconuts, fronds);
}

export function buildMonacoEnvironment(opts: MonacoEnvOptions): void {
  const { track, group, wallDist, maxAniso, weather, isNight, receiveShadow, trackD, isTooCloseToTrack, rand } = opts;
  const isWet = weather === 'wet';
  const seaY = -1.6;

  // =====================================================================
  // 1. LUMINOUS MEDITERRANEAN SEA (now fully visible — NOT buried!)
  // =====================================================================
  const waterTex = trackD(createMediterraneanWaterTexture(maxAniso, isWet));
  const seaGeo = trackD(new THREE.PlaneGeometry(3800, 3800));
  seaGeo.rotateX(-Math.PI / 2);
  const seaMat = trackD(
    new THREE.MeshPhysicalMaterial({
      color: isNight ? 0x092438 : 0xffffff,
      map: isNight ? null : waterTex,
      roughness: isWet ? 0.22 : 0.12,
      metalness: 0.22,
      clearcoat: 0.92,
      clearcoatRoughness: 0.15,
    })
  );
  const sea = new THREE.Mesh(seaGeo, seaMat);
  sea.position.set(160, seaY, 90);
  sea.receiveShadow = receiveShadow;
  group.add(sea);

  // =====================================================================
  // 2. SOLID STONE QUAY CAUSEWAY UNDER ENTIRE CIRCUIT + COASTAL HILLS
  // =====================================================================
  const quayTex = trackD(createStoneQuayTexture(maxAniso));
  const quayWallMat = trackD(
    new THREE.MeshStandardMaterial({
      color: isNight ? 0x475569 : 0xffffff,
      map: quayTex,
      roughness: 0.88,
    })
  );
  const deckStoneMat = trackD(
    new THREE.MeshStandardMaterial({
      color: isNight ? 0x283240 : 0xb3a48e,
      roughness: 0.92,
      side: THREE.DoubleSide,
    })
  );
  const hillsideGrassMat = trackD(
    new THREE.MeshStandardMaterial({
      color: isNight ? 0x1b3324 : 0x3b6935,
      roughness: 0.95,
    })
  );
  const cliffRockMat = trackD(
    new THREE.MeshStandardMaterial({
      color: isNight ? 0x334155 : 0x877d6d,
      roughness: 0.96,
    })
  );

  // Every meter of road, runoff & barrier sits on a solid masonry seawall deck dropping into the sea!
  group.add(new THREE.Mesh(trackD(buildRoadDeckCap(track, wallDist + 3.2, -0.35)), deckStoneMat));
  group.add(new THREE.Mesh(trackD(buildCausewaySkirt(track, wallDist + 3.2, -0.3, seaY - 0.8)), quayWallMat));

  // Shaped Riviera landmass surrounding NORTH & WEST (leaves Port Hercule bay wide OPEN!)
  const makeLandMass = (pts: Array<[number, number]>, topY: number, mat: THREE.Material) => {
    const sh = new THREE.Shape();
    pts.forEach(([x, z], idx) => {
      // RotateX(-PI/2) maps shape (x, y) -> world (x, 0, -y)
      if (idx === 0) sh.moveTo(x, -z);
      else sh.lineTo(x, -z);
    });
    sh.closePath();
    const depth = topY - (seaY - 1.0);
    const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(trackD(geo), mat);
    mesh.position.y = seaY - 1.0;
    mesh.receiveShadow = receiveShadow;
    group.add(mesh);
  };

  // Western mainland behind Pit Straight / Sainte-Devote / Rascasse (La Condamine)
  makeLandMass(
    [
      [-920, -920],
      [620, -920],
      [620, -190],
      [295, -180],
      [270, -155],
      [212, -162],
      [160, -172],
      [96, -162],
      [-18, -142],
      [-26, 200],
      [26, 255],
      [-10, 320],
      [-140, 420],
      [-920, 460],
    ],
    -0.38,
    cliffRockMat
  );

  // Elevated terraced Riviera mountain ridge framing the distant Monaco backdrop (Tête de Chien vibe)
  makeLandMass(
    [
      [-920, -920],
      [620, -920],
      [620, -290],
      [220, -260],
      [40, -250],
      [-130, -190],
      [-180, 140],
      [-160, 420],
      [-920, 460],
    ],
    22,
    hillsideGrassMat
  );
  makeLandMass(
    [
      [-920, -920],
      [620, -920],
      [620, -400],
      [160, -370],
      [-150, -310],
      [-290, -120],
      [-290, 380],
      [-920, 420],
    ],
    64,
    cliffRockMat
  );

  // Casino Plateau & Parkland strictly INSIDE the Beau Rivage -> Casino -> Mirabeau -> Portier loop (min 16m clear!)
  makeLandMass(
    [
      [68, -122],
      [122, -130],
      [176, -126],
      [186, -106],
      [196, -84],
      [164, -72],
      [112, -88],
      [68, -96],
    ],
    4.8,
    hillsideGrassMat
  );

  // Pit straight / Quai Albert 1er promenade deck extending toward Port Hercule
  makeLandMass(
    [
      [10, -82],
      [42, -82],
      [48, 128],
      [40, 212],
      [12, 212],
    ],
    -0.4,
    deckStoneMat
  );

  // Le Rocher (Prince's Palace headland safely SOUTH of Rascasse & Anthony Noghes — 27m+ clear of track!)
  makeLandMass(
    [
      [-56, 258],
      [46, 262],
      [110, 302],
      [48, 368],
      [-170, 340],
    ],
    4.6,
    hillsideGrassMat
  );

  // =====================================================================
  // 3. PORT HERCULE PIERS, OUTER BREAKWATER & SUPER YACHTS
  // =====================================================================
  const addPier = (x: number, z: number, len: number, width: number, rotY = 0) => {
    const p = new THREE.Mesh(trackD(new THREE.BoxGeometry(width, 2.2, len)), quayWallMat);
    p.position.set(x, seaY + 0.8, z);
    p.rotation.y = rotY;
    p.receiveShadow = receiveShadow;
    group.add(p);

    const cap = new THREE.Mesh(trackD(new THREE.BoxGeometry(width + 0.4, 0.3, len + 0.4)), deckStoneMat);
    cap.position.set(x, seaY + 1.98, z);
    cap.rotation.y = rotY;
    group.add(cap);
  };

  // Parallel floating jetty piers extending cleanly out into Port Hercule (aligned to east-west slips!)
  addPier(90, 26, 62, 4.4, 1.57);
  addPier(90, 62, 62, 4.4, 1.57);
  // Long iconic Digue (harbor breakwater arm) extending out east past Rascasse
  addPier(176, 258, 165, 11, 1.48);
  // Mini breakwater lighthouse beacon
  const lhTower = new THREE.Mesh(
    trackD(new THREE.CylinderGeometry(1.1, 1.8, 9.5, 10)),
    trackD(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 }))
  );
  lhTower.position.set(252, seaY + 6.4, 265);
  const lhBeacon = new THREE.Mesh(
    trackD(new THREE.SphereGeometry(1.2, 8, 8)),
    trackD(
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: new THREE.Color(0xef4444),
        emissiveIntensity: isNight ? 2.4 : 0.9,
      })
    )
  );
  lhBeacon.position.set(252, seaY + 11.4, 265);
  group.add(lhTower, lhBeacon);

  // Shared materials for composite superyachts
  const hullWhiteMat = trackD(
    new THREE.MeshPhysicalMaterial({ color: 0xf3f6fa, roughness: 0.2, metalness: 0.08, clearcoat: 0.85 })
  );
  const hullAccentMat = trackD(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.4 }));
  const teakMat = trackD(new THREE.MeshStandardMaterial({ color: 0x8f6239, roughness: 0.82 }));
  const yachtGlassMat = trackD(
    new THREE.MeshPhysicalMaterial({ color: 0x1e3a5f, roughness: 0.08, metalness: 0.72, clearcoat: 0.9 })
  );
  const yachtGlowMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: new THREE.Color(0xfde68a),
      emissiveIntensity: 1.5,
      roughness: 0.2,
    })
  );

  // Moored luxury superyachts cleanly slotted in water BETWEEN the piers (zero hull/pier clipping!)
  const yachtSpecs: Array<[number, number, number, number]> = [
    // North of Pier 1 (z = 26)
    [76, 12, 22, 1.57],
    [108, 12, 24, 1.57],
    [140, 8, 22, 1.57],
    // Between Pier 1 (z = 26) and Pier 2 (z = 62)
    [74, 40, 22, 1.57],
    [108, 40, 24, 1.57],
    [78, 50, 20, 1.57],
    [114, 50, 22, 1.57],
    // South of Pier 2 (z = 62)
    [76, 76, 22, 1.57],
    [108, 76, 20, 1.57],
    [68, 96, 18, 1.57],
    // Offshore mega-yachts moored off Piscine & breakwater
    [164, 186, 30, 0.05],
    [186, 198, 34, 0.05],
    [214, 174, 36, -0.1],
    [238, 194, 32, -0.05],
  ];
  for (const [yx, yz, ylen, yrot] of yachtSpecs) {
    if (isTooCloseToTrack(yx, yz, wallDist + 9)) continue;
    const yacht = buildSuperyacht(ylen, isNight, trackD, hullWhiteMat, hullAccentMat, teakMat, yachtGlassMat, yachtGlowMat);
    yacht.position.set(yx, seaY + 0.05, yz);
    yacht.rotation.y = yrot;
    group.add(yacht);
  }

  // =====================================================================
  // 4. LOUIS II HARBOR TUNNEL (auto-fitted from Portier to Nouvelle Chicane)
  // =====================================================================
  let tunStart = -1;
  let tunEnd = -1;
  for (let i = 0; i < track.samples.length; i++) {
    const s = track.samples[i];
    if (s.t > 0.38 && s.t < 0.72 && s.x > 130 && s.z > -4 && s.z < 116) {
      if (tunStart < 0) tunStart = i;
      tunEnd = i;
    }
  }
  if (tunStart >= 0 && tunEnd - tunStart >= 12) {
    buildLouisTunnel(opts, tunStart, tunEnd);
  }

  // =====================================================================
  // 5. HERO LANDMARKS: CASINO SQUARE, PISCINE, SAINTE-DÉVOTE, RASCASSE
  // =====================================================================
  const creamMat = trackD(new THREE.MeshStandardMaterial({ color: isNight ? 0x475569 : 0xe3d3b8, roughness: 0.72 }));
  const copperDomeMat = trackD(new THREE.MeshStandardMaterial({ color: 0x2f7d6e, roughness: 0.42, metalness: 0.55 }));
  const terracottaMat = trackD(new THREE.MeshStandardMaterial({ color: isNight ? 0x7c2d12 : 0xb85637, roughness: 0.78 }));
  const trimWhiteMat = trackD(new THREE.MeshStandardMaterial({ color: 0xded7cb, roughness: 0.62 }));
  const poolTileMat = trackD(
    new THREE.MeshPhysicalMaterial({
      color: 0x06b6d4,
      map: trackD(createPoolWaterTexture(maxAniso)),
      roughness: 0.26,
      metalness: 0.08,
      clearcoat: 0.35,
    })
  );

  // 5a. Casino de Monte-Carlo + Place du Casino fountain plaza
  const casino = new THREE.Group();
  casino.position.set(174, 13.0, -196);
  const cBase = new THREE.Mesh(trackD(new THREE.BoxGeometry(58, 16, 26)), creamMat);
  cBase.position.y = 8;
  casino.add(cBase);
  const cPlinth = new THREE.Mesh(trackD(new THREE.BoxGeometry(62, 2.2, 30)), deckStoneMat);
  cPlinth.position.y = 1.1;
  casino.add(cPlinth);
  const cPortico = new THREE.Mesh(trackD(new THREE.BoxGeometry(24, 13, 8)), creamMat);
  cPortico.position.set(0, 6.5, 16);
  casino.add(cPortico);
  // Grand red-carpet entrance marquee & gilded steps facing Place du Casino
  const cCarpet = new THREE.Mesh(
    trackD(new THREE.BoxGeometry(10, 0.5, 7)),
    trackD(new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.85 }))
  );
  cCarpet.position.set(0, 0.35, 22);
  casino.add(cCarpet);
  const cPediment = new THREE.Mesh(trackD(new THREE.ConeGeometry(14, 5.5, 4)), trimWhiteMat);
  cPediment.rotation.y = Math.PI / 4;
  cPediment.scale.set(1.4, 1, 0.7);
  cPediment.position.set(0, 15.2, 16);
  casino.add(cPediment);
  // Beaux-Arts vertical pilasters across front facade
  const pilasterGeo = trackD(new THREE.BoxGeometry(1.4, 14, 1.4));
  for (const px of [-24, -14, -6, 6, 14, 24]) {
    const pil = new THREE.Mesh(pilasterGeo, trimWhiteMat);
    pil.position.set(px, 8, 13.1);
    casino.add(pil);
  }
  // Iconic twin green copper Beaux-Arts domes
  for (const dx of [-19, 19]) {
    const tower = new THREE.Mesh(trackD(new THREE.CylinderGeometry(5.6, 6.2, 18, 12)), creamMat);
    tower.position.set(dx, 15, 2);
    casino.add(tower);
    const dome = new THREE.Mesh(
      trackD(new THREE.SphereGeometry(5.8, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55)),
      copperDomeMat
    );
    dome.position.set(dx, 24, 2);
    casino.add(dome);
  }
  const cMainRoof = new THREE.Mesh(trackD(new THREE.BoxGeometry(52, 3.2, 22)), copperDomeMat);
  cMainRoof.position.y = 17.6;
  casino.add(cMainRoof);
  // Warm illuminated arched windows at night
  const winBand = new THREE.Mesh(
    trackD(new THREE.BoxGeometry(54, 4.2, 0.6)),
    isNight ? yachtGlowMat : yachtGlassMat
  );
  winBand.position.set(0, 8.8, 13.1);
  casino.add(winBand);
  group.add(casino);

  // Place du Casino circular marble fountain plaza inside the T4 loop (seated flush on trimmed 4.8m plateau)
  const plaza = new THREE.Group();
  plaza.position.set(144, 4.85, -104);
  const plazaDisc = new THREE.Mesh(trackD(new THREE.CylinderGeometry(16, 16.5, 0.5, 24)), trimWhiteMat);
  plaza.add(plazaDisc);
  const ftnRim = new THREE.Mesh(trackD(new THREE.CylinderGeometry(8.5, 8.9, 1.1, 20)), deckStoneMat);
  ftnRim.position.y = 0.65;
  plaza.add(ftnRim);
  const ftnWater = new THREE.Mesh(trackD(new THREE.CylinderGeometry(7.6, 7.6, 0.9, 20)), poolTileMat);
  ftnWater.position.y = 0.72;
  plaza.add(ftnWater);
  const ftnSpire = new THREE.Mesh(trackD(new THREE.CylinderGeometry(0.9, 1.8, 4.5, 10)), trimWhiteMat);
  ftnSpire.position.y = 2.6;
  plaza.add(ftnSpire);
  group.add(plaza);

  // 5b. Piscine Rainier III Swimming Pool Complex (twin luminous Olympic pools beside T13-T16!)
  const poolComplex = new THREE.Group();
  poolComplex.position.set(112, 0.4, 186);
  const pDeck = new THREE.Mesh(trackD(new THREE.BoxGeometry(36, 2.2, 62)), trimWhiteMat);
  pDeck.position.y = -0.7;
  pDeck.receiveShadow = receiveShadow;
  poolComplex.add(pDeck);
  for (const pz of [-16, 15]) {
    const pWater = new THREE.Mesh(trackD(new THREE.PlaneGeometry(24, 24)), poolTileMat);
    pWater.rotation.x = -Math.PI / 2;
    pWater.position.set(0, 0.45, pz);
    poolComplex.add(pWater);
  }
  // Pool diving tower & crisp white shade umbrellas
  const diveTower = new THREE.Mesh(trackD(new THREE.BoxGeometry(2.8, 5.2, 3.2)), trimWhiteMat);
  diveTower.position.set(14, 2.8, -16);
  poolComplex.add(diveTower);
  const umbGeo = trackD(new THREE.ConeGeometry(2.1, 0.85, 8));
  const umbPoleGeo = trackD(new THREE.CylinderGeometry(0.1, 0.1, 2.5, 5));
  for (const uz of [-24, -8, 6, 22]) {
    const pole = new THREE.Mesh(umbPoleGeo, hullAccentMat);
    pole.position.set(-14.5, 1.6, uz);
    const top = new THREE.Mesh(umbGeo, trimWhiteMat);
    top.position.set(-14.5, 2.9, uz);
    poolComplex.add(pole, top);
  }
  group.add(poolComplex);

  // 5c. Chapelle Sainte-Dévote (tucked beside T1 Sainte-Devote escape road)
  const chapel = new THREE.Group();
  chapel.position.set(-18, 0.6, -126);
  chapel.rotation.y = 0.55;
  const chBody = new THREE.Mesh(trackD(new THREE.BoxGeometry(10, 8.2, 16)), creamMat);
  chBody.position.y = 4.1;
  chapel.add(chBody);
  const chRoof = new THREE.Mesh(trackD(new THREE.ConeGeometry(8.5, 4.2, 4)), terracottaMat);
  chRoof.rotation.y = Math.PI / 4;
  chRoof.scale.set(0.95, 1, 1.45);
  chRoof.position.y = 10.1;
  chapel.add(chRoof);
  const chTower = new THREE.Mesh(trackD(new THREE.BoxGeometry(3.8, 13.5, 3.8)), creamMat);
  chTower.position.set(0, 6.75, 8.5);
  chapel.add(chTower);
  const chSpire = new THREE.Mesh(trackD(new THREE.ConeGeometry(2.8, 4.8, 4)), terracottaMat);
  chSpire.rotation.y = Math.PI / 4;
  chSpire.position.set(0, 15.8, 8.5);
  chapel.add(chSpire);
  group.add(chapel);

  // 5d. La Rascasse Harbor Café (detailed terracotta harbor pavilion overlooking T17 hairpin!)
  const rascasse = new THREE.Group();
  rascasse.position.set(42, 0.4, 260);
  const rPlinth = new THREE.Mesh(trackD(new THREE.CylinderGeometry(12.2, 12.6, 1.0, 20)), deckStoneMat);
  rPlinth.scale.set(1.36, 1, 0.88);
  rPlinth.position.y = 0.2;
  rascasse.add(rPlinth);
  const rBody = new THREE.Mesh(trackD(new THREE.CylinderGeometry(11.0, 11.4, 8.2, 20)), terracottaMat);
  rBody.scale.set(1.35, 1, 0.85);
  rBody.position.y = 4.6;
  rascasse.add(rBody);
  // Dark café ground-floor window & glass terrace doors band
  const rGlass = new THREE.Mesh(
    trackD(new THREE.CylinderGeometry(11.25, 11.25, 2.7, 20)),
    isNight ? yachtGlowMat : yachtGlassMat
  );
  rGlass.scale.set(1.35, 1, 0.85);
  rGlass.position.y = 2.4;
  rascasse.add(rGlass);
  // Cream upper cornice & balcony floor ring
  const rMidTrim = new THREE.Mesh(trackD(new THREE.CylinderGeometry(11.8, 11.8, 0.55, 20)), trimWhiteMat);
  rMidTrim.scale.set(1.35, 1, 0.85);
  rMidTrim.position.y = 4.2;
  rascasse.add(rMidTrim);
  // Upper-floor tinted windows band
  const rUpperWin = new THREE.Mesh(
    trackD(new THREE.CylinderGeometry(11.15, 11.15, 1.85, 20)),
    isNight ? yachtGlowMat : yachtGlassMat
  );
  rUpperWin.scale.set(1.35, 1, 0.85);
  rUpperWin.position.y = 6.35;
  rascasse.add(rUpperWin);
  // Iconic crimson waterfront café awning
  const rAwning = new THREE.Mesh(
    trackD(new THREE.CylinderGeometry(12.6, 13.0, 0.85, 20)),
    trackD(new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.62 }))
  );
  rAwning.scale.set(1.35, 1, 0.85);
  rAwning.position.y = 4.55;
  rascasse.add(rAwning);
  // Rooftop terrace deck slab & low white parapet railing
  const rRoof = new THREE.Mesh(trackD(new THREE.CylinderGeometry(11.6, 11.8, 0.9, 20)), trimWhiteMat);
  rRoof.scale.set(1.35, 1, 0.85);
  rRoof.position.y = 8.6;
  rascasse.add(rRoof);
  const rRail = new THREE.Mesh(
    trackD(new THREE.CylinderGeometry(11.4, 11.4, 0.75, 20, 1, true)),
    trackD(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5, side: THREE.DoubleSide, transparent: true, opacity: 0.88 }))
  );
  rRail.scale.set(1.35, 1, 0.85);
  rRail.position.y = 9.4;
  rascasse.add(rRail);
  // Rooftop VIP terrace umbrellas
  const rUmbPole = trackD(new THREE.CylinderGeometry(0.08, 0.08, 2.2, 5));
  const rUmbTop = trackD(new THREE.ConeGeometry(1.9, 0.65, 8));
  const rUmbRedMat = trackD(new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.65 }));
  for (const ux of [-8, -2, 4, 9.5]) {
    const up = new THREE.Mesh(rUmbPole, hullAccentMat);
    up.position.set(ux, 10.1, 2.5);
    const ut = new THREE.Mesh(rUmbTop, ux < 0 ? trimWhiteMat : rUmbRedMat);
    ut.position.set(ux, 11.2, 2.5);
    rascasse.add(up, ut);
  }
  // LA RASCASSE sign anchored solidly on steel stanchions directly to the roof parapet
  const rSign = new THREE.Mesh(
    trackD(new THREE.BoxGeometry(11.2, 1.5, 0.34)),
    trackD(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: trackD(createSponsorBoardTexture('LA RASCASSE', '#7f1d1d', '#fef3c7', '#fbbf24', maxAniso, 'MONACO HARBOR')),
        roughness: 0.42,
      })
    )
  );
  rSign.position.set(0, 9.95, -8.8);
  rascasse.add(rSign);
  const rStanchionGeo = trackD(new THREE.BoxGeometry(0.28, 1.4, 0.28));
  const rStanchionMat = trackD(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.7 }));
  for (const sx of [-4.2, 0, 4.2]) {
    const st = new THREE.Mesh(rStanchionGeo, rStanchionMat);
    st.position.set(sx, 9.0, -8.8);
    rascasse.add(st);
  }
  group.add(rascasse);

  // =====================================================================
  // 6. TERRACED RIVIERA HILLSIDE APARTMENTS (warm cream/ochre/terracotta)
  // =====================================================================
  const facade = createRivieraFacadeTexture(maxAniso, isNight);
  trackD(facade.map);
  trackD(facade.emissiveMap);
  const bMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: facade.map,
      emissive: isNight ? new THREE.Color(0xffffff) : new THREE.Color(0x000000),
      emissiveMap: isNight ? facade.emissiveMap : null,
      emissiveIntensity: isNight ? 1.15 : 0,
      roughness: isNight ? 0.56 : 0.72,
      metalness: 0.06,
    })
  );
  const roofMat = trackD(
    new THREE.MeshStandardMaterial({ color: isNight ? 0x3b1f18 : 0xb85a3a, roughness: 0.88 })
  );
  const bGeo = trackD(new THREE.BoxGeometry(1, 1, 1));
  bGeo.translate(0, 0.5, 0);
  const maxBuildings = 120;
  const buildings = new THREE.InstancedMesh(bGeo, [bMat, bMat, roofMat, roofMat, bMat, bMat], maxBuildings);
  const palettes = isNight
    ? [0x334155, 0x2b3648, 0x3b3536, 0x2a3342]
    : [0xf7efe3, 0xefd7be, 0xe8b99a, 0xf2e4c9, 0xead4cb, 0xf8f4ec];

  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  let placed = 0;

  for (let attempt = 0; attempt < 580 && placed < maxBuildings; attempt++) {
    // Cluster densely along northern cliff (Casino/Beau Rivage/Mirabeau) and western La Condamine hillside
    const zone = rand();
    let bx = 0;
    let bz = 0;
    let by = -0.4;
    if (zone < 0.52) {
      bx = -140 + rand() * 440;
      bz = -168 - rand() * 140;
      by = Math.max(2, Math.min(24, (-bz - 140) * 0.14));
    } else if (zone < 0.88) {
      bx = -42 - rand() * 145;
      bz = -145 + rand() * 380;
      by = Math.max(0.5, Math.min(26, (-bx - 32) * 0.15));
    } else {
      bx = -100 + rand() * 140;
      bz = 265 + rand() * 85;
      by = 4.2;
    }

    // Keep Casino Square plaza & chapel footprint clean
    if (Math.hypot(bx - 174, bz + 196) < 42) continue;
    if (Math.hypot(bx + 18, bz + 126) < 20) continue;
    if (isTooCloseToTrack(bx, bz, wallDist + 16)) continue;
    if (opts.isInsideBuildingFootprint(bx, bz, 10)) continue;

    dummy.position.set(bx, by, bz);
    dummy.rotation.set(0, (Math.floor(rand() * 4) * Math.PI) / 8, 0);
    dummy.scale.set(12 + rand() * 14, 14 + rand() * 30, 12 + rand() * 12);
    dummy.updateMatrix();
    buildings.setMatrixAt(placed, dummy.matrix);
    cTmp.setHex(palettes[Math.floor(rand() * palettes.length)]);
    buildings.setColorAt(placed, cTmp);
    placed++;
  }
  buildings.count = placed;
  buildings.instanceMatrix.needsUpdate = true;
  if (buildings.instanceColor) buildings.instanceColor.needsUpdate = true;
  buildings.computeBoundingSphere();
  group.add(buildings);

  // =====================================================================
  // 7. MEDITERRANEAN PALM BOULEVARDS & CASINO GARDENS
  // =====================================================================
  const palmPositions: Array<{ x: number; y: number; z: number; scale: number }> = [];
  // Ring around Place du Casino fountain plaza (flush on 4.8m plateau)
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    palmPositions.push({ x: 144 + Math.cos(a) * 20, y: 4.85, z: -104 + Math.sin(a) * 20, scale: 1.0 });
  }
  // Along Quai Albert 1er promenade & Le Rocher gardens (safely south of Rascasse!)
  for (let z = -60; z <= 100; z += 24) {
    if (!isTooCloseToTrack(28, z, wallDist + 6)) {
      palmPositions.push({ x: 32, y: -0.3, z, scale: 0.92 });
    }
  }
  for (let i = 0; i < 16; i++) {
    const px = -30 + rand() * 88;
    const pz = 268 + rand() * 52;
    if (isTooCloseToTrack(px, pz, wallDist + 10)) continue;
    palmPositions.push({ x: px, y: 4.6, z: pz, scale: 0.95 + rand() * 0.25 });
  }
  addPalmGroves(opts, palmPositions);

  // =====================================================================
  // 8. BROADCAST REALISM: OVERHEAD SPONSOR GANTRIES, CORNER SIGNS,
  //    MARSHAL LIGHT PANELS, QUAI LAMPOSTS & VIP HOSPITALITY TENTS
  // =====================================================================
  const trussMat = trackD(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.36, metalness: 0.8 }));
  const monacoGantries: Array<{ t: number; label: string; sub: string; bg: string; fg: string; ac: string }> = [
    { t: 0.21, label: 'BEAU RIVAGE', sub: 'MONTE-CARLO GP', bg: '#7f1d1d', fg: '#ffffff', ac: '#facc15' },
    { t: 0.54, label: 'PORTIER', sub: 'CHRONO MONACO', bg: '#064e3b', fg: '#fef3c7', ac: '#f59e0b' },
    { t: 0.77, label: 'PISCINE', sub: 'CORSA P ZERO', bg: '#0f172a', fg: '#facc15', ac: '#facc15' },
  ];
  for (const gSpec of monacoGantries) {
    const gs = track.samples[Math.floor(gSpec.t * track.samples.length) % track.samples.length];
    const gBridge = new THREE.Group();
    gBridge.position.set(gs.x, gs.y, gs.z);
    gBridge.rotation.y = gs.heading;
    const span = track.circuit.trackWidth + 6.2;
    const pGeo = trackD(new THREE.BoxGeometry(0.65, 7.6, 0.85));
    for (const sd of [-1, 1]) {
      const pil = new THREE.Mesh(pGeo, trussMat);
      pil.position.set(sd * (span * 0.5), 3.8, 0);
      gBridge.add(pil);
    }
    const beam = new THREE.Mesh(trackD(new THREE.BoxGeometry(span + 0.8, 1.45, 0.95)), trussMat);
    beam.position.set(0, 7.2, 0);
    gBridge.add(beam);
    const bTex = trackD(createSponsorBoardTexture(gSpec.label, gSpec.bg, gSpec.fg, gSpec.ac, maxAniso, gSpec.sub));
    const bMatG = trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, map: bTex, roughness: 0.38 }));
    const planeGeo = trackD(new THREE.PlaneGeometry(span - 0.8, 1.32));
    const fSide = new THREE.Mesh(planeGeo, bMatG);
    fSide.position.set(0, 7.2, -0.49);
    fSide.rotation.y = Math.PI;
    const bSide = new THREE.Mesh(planeGeo, bMatG);
    bSide.position.set(0, 7.2, 0.49);
    gBridge.add(fSide, bSide);
    group.add(gBridge);
  }

  // Iconic Corner Name Boards + FIA Marshal LED Flag Panels on key turns
  const cornerSpecs: Array<{ t: number; turn: string; name: string; side: 1 | -1; ac: string }> = [
    { t: 0.17, turn: 'T1', name: 'SAINTE-DÉVOTE', side: -1, ac: '#dc2626' },
    { t: 0.34, turn: 'T4', name: 'CASINO SQUARE', side: -1, ac: '#d97706' },
    { t: 0.48, turn: 'T6', name: 'GRAND HOTEL', side: -1, ac: '#dc2626' },
    { t: 0.72, turn: 'T10', name: 'NOUVELLE CHICANE', side: -1, ac: '#0284c7' },
    { t: 0.76, turn: 'T12', name: 'TABAC', side: 1, ac: '#dc2626' },
    { t: 0.81, turn: 'T14', name: 'PISCINE', side: -1, ac: '#0284c7' },
    { t: 0.87, turn: 'T17', name: 'LA RASCASSE', side: -1, ac: '#dc2626' },
    { t: 0.92, turn: 'T19', name: 'ANTHONY NOGHES', side: -1, ac: '#f59e0b' },
  ];
  const signPoleGeo = trackD(new THREE.CylinderGeometry(0.08, 0.1, 3.2, 6));
  // Realistic FIA digital flag panel: matte black housing with recessed slim green LED face only on front
  const ledHousingGeo = trackD(new THREE.BoxGeometry(0.92, 0.92, 0.18));
  const ledFaceGeo = trackD(new THREE.PlaneGeometry(0.7, 0.7));
  const ledHousingMat = trackD(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55, metalness: 0.5 }));
  const ledFaceMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0x052e16,
      emissive: new THREE.Color(isNight ? 0x38bdf8 : 0x22c55e),
      emissiveIntensity: isNight ? 1.05 : 0.75,
      roughness: 0.25,
    })
  );
  for (const cs of cornerSpecs) {
    const s = track.samples[Math.floor(cs.t * track.samples.length) % track.samples.length];
    const cGroup = new THREE.Group();
    const off = wallDist + 0.95;
    cGroup.position.set(s.x + s.rx * cs.side * off, s.y, s.z + s.rz * cs.side * off);
    cGroup.rotation.y = s.heading;
    const pole = new THREE.Mesh(signPoleGeo, trussMat);
    pole.position.set(0, 1.6, 0);
    cGroup.add(pole);
    const cTex = trackD(createCornerSignTexture(cs.turn, cs.name, cs.ac, maxAniso));
    const cMat = trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, map: cTex, roughness: 0.38 }));
    const board = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.18, 1.12, 4.4)), cMat);
    board.position.set(0, 2.95, 0);
    cGroup.add(board);
    // Compact FIA digital flag panel mounted on the opposing inside barrier post facing oncoming drivers (-Z)
    const mGroup = new THREE.Group();
    mGroup.position.set(s.x - s.rx * cs.side * (wallDist + 0.35), s.y + 2.35, s.z - s.rz * cs.side * (wallDist + 0.35));
    mGroup.rotation.y = s.heading;
    const mPole = new THREE.Mesh(trackD(new THREE.CylinderGeometry(0.06, 0.08, 2.4, 5)), trussMat);
    mPole.position.set(0, -1.2, 0);
    const mHousing = new THREE.Mesh(ledHousingGeo, ledHousingMat);
    const mFace = new THREE.Mesh(ledFaceGeo, ledFaceMat);
    mFace.position.set(0, 0, -0.095);
    mFace.rotation.y = Math.PI;
    mGroup.add(mPole, mHousing, mFace);
    group.add(cGroup, mGroup);
  }

  // Harborfront white & crimson hospitality marquee tents + promenade lampposts along Quai Albert 1er
  const tentTopGeo = trackD(new THREE.ConeGeometry(3.4, 1.6, 4));
  tentTopGeo.rotateY(Math.PI / 4);
  const tentBaseGeo = trackD(new THREE.BoxGeometry(4.6, 2.4, 4.6));
  const tentTopRedMat = trackD(new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.65 }));
  const tentWallMat = trackD(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.6 }));
  for (const [tx, tz] of [
    [28, -42],
    [32, -24],
    [32, 6],
    [34, 86],
    [32, 112],
    [32, 138],
  ]) {
    if (isTooCloseToTrack(tx, tz, wallDist + 6)) continue;
    const tGroup = new THREE.Group();
    tGroup.position.set(tx, -0.35, tz);
    const base = new THREE.Mesh(tentBaseGeo, tentWallMat);
    base.position.y = 1.2;
    const top = new THREE.Mesh(tentTopGeo, tx % 4 === 0 ? trimWhiteMat : tentTopRedMat);
    top.position.y = 3.2;
    tGroup.add(base, top);
    group.add(tGroup);
  }

  // Waterfront quay bollards & warm promenade lanterns lining the piers
  const bollardGeo = trackD(new THREE.CylinderGeometry(0.22, 0.28, 0.72, 6));
  const lanternBulbMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: new THREE.Color(0xfde68a),
      emissiveIntensity: isNight ? 2.2 : 0.3,
    })
  );
  for (const pz of [26, 62]) {
    for (let px = 64; px <= 116; px += 13) {
      const b = new THREE.Mesh(bollardGeo, trussMat);
      b.position.set(px, seaY + 2.45, pz - 1.9);
      const l = new THREE.Mesh(trackD(new THREE.SphereGeometry(0.24, 6, 6)), lanternBulbMat);
      l.position.set(px, seaY + 2.95, pz - 1.9);
      group.add(b, l);
    }
  }
}
