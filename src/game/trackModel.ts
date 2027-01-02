import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { findClearTracksidePlacement, TrackData } from './trackMath';
import { WeatherMode } from './types';
import {
  createAsphaltTextures,
  createBarkTexture,
  createBarrierTexture,
  createCatchFenceTexture,
  createCheckeredLineTexture,
  createContactShadowTexture,
  createCrowdTexture,
  createFoliageTexture,
  createGroundTexture,
  createKerbTexture,
  createMonacoBarrierTexture,
  createPitFacadeTexture,
  createRunoffTexture,
  createSilverstoneBarrierTexture,
  createSilverstoneGroundTexture,
  createSponsorBoardTexture,
  createSunbeamTexture,
  createWetGlowTexture,
} from './textures';
import { buildMonacoEnvironment } from './monacoScene';
import { buildSilverstoneEnvironment } from './silverstoneScene';
import { buildSuzukaEnvironment } from './suzukaScene';
import { buildSpaEnvironment } from './spaScene';
import { buildInterlagosEnvironment } from './interlagosScene';
import { buildMontrealEnvironment, isInsideMontrealWater } from './montrealScene';
import { buildMonzaEnvironment } from './monzaScene';
import { buildSingaporeEnvironment } from './singaporeScene';
import { buildMugelloEnvironment } from './mugelloScene';
import { buildNurburgringEnvironment } from './nurburgringScene';
import { isNurburgringId } from './nurburgringLayouts';
import { createVolumetricSkyMaterial } from './volumetricSky';
import {
  createAsphaltNormalMap,
  createBarrierNormalMap,
  createConcretePbrMaps,
  createKerbNormalMap,
  heightCanvasToNormalTexture,
} from './pbrMaterials';

export interface BuiltTrackScene {
  group: THREE.Group;
  startLightMats: THREE.MeshStandardMaterial[];
  roadMat?: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
  skyUniforms: {
    topColor: { value: THREE.Color };
    bottomColor: { value: THREE.Color };
    sunDir: { value: THREE.Vector3 };
    sunColor: { value: THREE.Color };
    cloudOpacity: { value: number };
    time: { value: number };
    sunbreak: { value: number };
    cloudSteps?: { value: number };
    cloudQuality?: { value: number };
  };
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Merges multiple geometries safely as non-indexed buffers and disposes intermediates. */
function mergeNormalized(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const nonIdx = parts.map((p) => {
    const g = p.index ? p.toNonIndexed() : p.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      const cnt = g.attributes.position.count;
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(cnt * 2), 2));
    }
    // Strip extraneous attributes so mergeGeometries always succeeds
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        g.deleteAttribute(key);
      }
    }
    p.dispose();
    return g;
  });
  const merged = mergeGeometries(nonIdx, false);
  for (const g of nonIdx) g.dispose();
  if (!merged) {
    throw new Error('Failed to merge procedural geometries');
  }
  return merged;
}

/** Sculpted organic leaf-cluster puff with deterministic soft noise displacement. */
function makeOrganicLobe(
  radius: number,
  sx: number,
  sy: number,
  sz: number,
  tx: number,
  ty: number,
  tz: number,
  seed: number
): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(radius, 1);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const n =
      0.86 +
      0.16 * Math.sin(vx * 1.45 + seed) * Math.cos(vz * 1.35 - seed * 0.7) +
      0.08 * Math.sin(vy * 2.1 + seed * 1.3);
    pos.setXYZ(i, vx * sx * n + tx, vy * sy * n + ty, vz * sz * n + tz);
  }
  g.computeVertexNormals();
  return g;
}

/** Scalloped drooping conifer bough tier so forest spruce silhouettes feel natural and layered. */
function makeScallopedCone(
  radius: number,
  height: number,
  radialSegs: number,
  ty: number,
  seed: number
): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(radius, height, radialSegs, 3, false);
  const pos = g.attributes.position;
  const halfH = height * 0.5;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const r = Math.hypot(vx, vz);
    if (r > 0.05) {
      const ang = Math.atan2(vz, vx);
      const tDown = Math.max(0, Math.min(1, (halfH - vy) / height));
      const boughWave = 0.84 + 0.22 * Math.abs(Math.sin(ang * 3.5 + seed));
      const flare = 1 + tDown * tDown * 0.16;
      const droop = -Math.pow(tDown, 1.8) * (0.28 + 0.24 * Math.sin(ang * 7 + seed * 1.7));
      pos.setXYZ(i, vx * boughWave * flare, vy + droop + ty, vz * boughWave * flare);
    } else {
      pos.setY(i, vy + ty);
    }
  }
  g.computeVertexNormals();
  return g;
}

function buildRibbonGeometry(
  track: TrackData,
  innerOffset: number,
  outerOffset: number,
  yOffset: number,
  uvRepeatLen: number,
  sideMask?: (i: number) => boolean
): THREE.BufferGeometry {
  const samples = track.samples;
  const n = samples.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= n; i++) {
    const s = samples[i % n];
    const v = (i * (track.totalLength / n)) / uvRepeatLen;

    const ix = s.x + s.rx * innerOffset;
    const iz = s.z + s.rz * innerOffset;
    const ox = s.x + s.rx * outerOffset;
    const oz = s.z + s.rz * outerOffset;

    positions.push(ix, s.y + yOffset, iz);
    uvs.push(0, v);
    positions.push(ox, s.y + yOffset, oz);
    uvs.push(1, v);
  }

  for (let i = 0; i < n; i++) {
    if (sideMask && !sideMask(i)) continue;
    const base = i * 2;
    indices.push(base, base + 1, base + 2);
    indices.push(base + 1, base + 3, base + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildWallGeometry(track: TrackData, offset: number, height: number, yBaseOffset = -0.35): THREE.BufferGeometry {
  const samples = track.samples;
  const n = samples.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= n; i++) {
    const s = samples[i % n];
    const x = s.x + s.rx * offset;
    const z = s.z + s.rz * offset;
    const u = (i * (track.totalLength / n)) / 12;

    positions.push(x, s.y + yBaseOffset, z);
    uvs.push(u, 0);
    positions.push(x, s.y + height, z);
    uvs.push(u, 1);
  }

  for (let i = 0; i < n; i++) {
    const b = i * 2;
    indices.push(b, b + 2, b + 1);
    indices.push(b + 1, b + 2, b + 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Builds a curved sponsor panel strictly following the barrier spline so it never clips or z-fights on tight corners. */
function buildCurvedSponsorGeometry(
  track: TrackData,
  startIdx: number,
  spanSteps: number,
  side: 1 | -1,
  offsetDist: number,
  yBottom: number,
  yTop: number
): THREE.BufferGeometry {
  const samples = track.samples;
  const n = samples.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let k = 0; k <= spanSteps; k++) {
    const s = samples[(startIdx + k) % n];
    const x = s.x + s.rx * side * offsetDist;
    const z = s.z + s.rz * side * offsetDist;
    // Flip U on right barrier (+1) so text reads left-to-right from driver POV
    const u = side > 0 ? 1 - k / spanSteps : k / spanSteps;

    positions.push(x, s.y + yBottom, z);
    uvs.push(u, 0);
    positions.push(x, s.y + yTop, z);
    uvs.push(u, 1);
  }

  for (let k = 0; k < spanSteps; k++) {
    const b = k * 2;
    if (side < 0) {
      // Face inward (+right)
      indices.push(b, b + 2, b + 1);
      indices.push(b + 1, b + 2, b + 3);
    } else {
      // Face inward (-right)
      indices.push(b, b + 1, b + 2);
      indices.push(b + 1, b + 3, b + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildTrackEnvironment(
  track: TrackData,
  weather: WeatherMode,
  maxAniso: number,
  receiveShadow: boolean,
  options?: {
    isNight?: boolean;
    neonHex?: string;
    sunPos?: [number, number, number];
    sunColor?: string;
    isGoldenHour?: boolean;
    cloudSteps?: number;
    cloudQuality?: 0 | 1 | 2;
  }
): BuiltTrackScene {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const trackD = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  const { circuit, samples } = track;
  const { biome } = circuit;
  const isWet = weather === 'wet';
  const isNight = options?.isNight !== undefined ? options.isNight : Boolean(biome.isNight);
  const neonHex = options?.neonHex ?? '#00e5ff';
  const activeSunPos = options?.sunPos ?? biome.sunPos;
  const activeSunColor = options?.sunColor ?? biome.sunColor;
  const isGoldenHour = Boolean(options?.isGoldenHour);
  const halfW = circuit.trackWidth * 0.5;
  const wallDist = halfW + circuit.runoffWidth + 0.6;
  const rand = seededRand(circuit.id.charCodeAt(0) * 131 + 17);

  // 1. Vibrant Procedural Sky Dome with subtle sunlit horizon & wispy clouds
  const skyTopColor = new THREE.Color(isWet ? '#2c3d4f' : weather === 'overcast' ? '#63788f' : biome.skyTop);
  const skyHorizColor = new THREE.Color(isWet ? '#647687' : weather === 'overcast' ? '#b8cad8' : biome.skyHorizon);

  const skyGeo = trackD(new THREE.SphereGeometry(1950, 32, 20));
  const skyMat = trackD(
    createVolumetricSkyMaterial({
      topColor: skyTopColor,
      bottomColor: skyHorizColor,
      sunDir: new THREE.Vector3(...biome.sunPos).normalize(),
      sunColor: new THREE.Color(isWet ? '#cbd5e1' : biome.sunColor),
      cloudOpacity: isWet ? 0.56 : weather === 'overcast' ? 0.42 : 0.24,
      cloudSteps: options?.cloudSteps,
      cloudQuality: options?.cloudQuality,
      isSoftwareGl: !receiveShadow,
    })
  );
  group.add(new THREE.Mesh(skyGeo, skyMat));

  const isSingapore = circuit.id === 'singapore';
  const isMonza = circuit.id === 'monza';
  const isMonaco = circuit.id === 'monaco' || (!isSingapore && biome.scenery === 'harbor');
  const isSilverstone = circuit.id === 'silverstone' || biome.scenery === 'airfield';
  const isSuzuka = circuit.id === 'suzuka';
  const isSpa = circuit.id === 'spa';
  const isInterlagos = circuit.id === 'interlagos';
  const isMontreal = circuit.id === 'montreal';
  const isMugello = circuit.id === 'mugello';
  const isNurburgring = isNurburgringId(circuit.id);
  const isNurburgringLong =
    circuit.id === 'nurburgring_nordschleife' ||
    circuit.id === 'nurburgring_combined' ||
    circuit.id === 'nurburgring_gesamtstrecke';
  const minTrackY = samples.reduce((m, s) => Math.min(m, s.y), 0);
  const spaGroundY = Math.min(-0.45, minTrackY - 0.85);

  // 2. Vast Surrounding Terrain Ground Plane (skipped for Monaco & Montreal so surrounding sea/river & sculpted islands show cleanly!)
  if (!isMonaco && !isMontreal) {
    let groundSize = 3800;
    let groundCenterX = 110;
    let groundCenterZ = 0;
    if (isNurburgring) {
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const s of samples) {
        if (s.x < minX) minX = s.x;
        if (s.x > maxX) maxX = s.x;
        if (s.z < minZ) minZ = s.z;
        if (s.z > maxZ) maxZ = s.z;
      }
      groundCenterX = (minX + maxX) * 0.5;
      groundCenterZ = (minZ + maxZ) * 0.5;
      groundSize = Math.max(3800, Math.max(maxX - minX, maxZ - minZ) * 2.15 + 1400);
    }
    const groundTex = trackD(
      isSilverstone
        ? createSilverstoneGroundTexture(maxAniso, biome.groundColor, biome.groundAccent)
        : createGroundTexture(maxAniso, biome.groundColor, biome.groundAccent)
    );
    const groundGeo = trackD(new THREE.PlaneGeometry(groundSize, groundSize));
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = trackD(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: groundTex,
        roughness: 0.94,
        metalness: 0.0,
      })
    );
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.position.set(
      groundCenterX,
      isSpa || isInterlagos || isMontreal || isSingapore || isMugello || isNurburgring ? spaGroundY : -0.45,
      groundCenterZ
    );
    groundMesh.receiveShadow = receiveShadow;
    group.add(groundMesh);

    if (biome.hasWater && !isSingapore) {
      const waterGeo = trackD(new THREE.PlaneGeometry(3800, 3800));
      waterGeo.rotateX(-Math.PI / 2);
      const waterMat = trackD(
        new THREE.MeshStandardMaterial({
          color: isWet ? 0x1e3f52 : 0x0b6b94,
          roughness: 0.16,
          metalness: 0.42,
        })
      );
      const water = new THREE.Mesh(waterGeo, waterMat);
      water.position.set(160, biome.waterY ?? -1.8, 120);
      group.add(water);
    }
  }

  // 3. Layered Runoff Apron (painted green/slate FIA track-limit shoulder + raked gravel trap)
  const runoffCol = isNight ? '#334155' : biome.scenery === 'park' ? '#b0a084' : biome.runoffColor;
  const runoffTex = trackD(createRunoffTexture(runoffCol, maxAniso));
  const runoffGeo = trackD(buildRibbonGeometry(track, -(wallDist + 1.2), wallDist + 1.2, -0.08, 10));
  const runoffMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: runoffTex,
      roughness: 0.96,
      metalness: 0.0,
    })
  );
  const runoffMesh = new THREE.Mesh(runoffGeo, runoffMat);
  runoffMesh.receiveShadow = receiveShadow;
  group.add(runoffMesh);

  // Crisp FIA track-limit shoulder strips (slate tarmac apron on Monaco, painted green on road courses)
  const shoulderColor = isNight
    ? isMonaco
      ? '#26303d'
      : '#0e7490'
    : isMonaco
      ? '#5b6169'
      : biome.scenery === 'park'
        ? '#1f6e43'
        : biome.scenery === 'forest'
          ? '#1e4d36'
          : '#1e3a5f';
  const shoulderMat = trackD(
    new THREE.MeshStandardMaterial({
      color: shoulderColor,
      roughness: 0.88,
      metalness: 0.02,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  const sWidth = Math.min(2.1, Math.max(0.9, circuit.runoffWidth * 0.28));
  group.add(
    new THREE.Mesh(trackD(buildRibbonGeometry(track, -halfW - sWidth, -halfW + 0.05, -0.055, 10)), shoulderMat),
    new THREE.Mesh(trackD(buildRibbonGeometry(track, halfW - 0.05, halfW + sWidth, -0.055, 10)), shoulderMat)
  );

  // 4. High-Resolution Asphalt Road Surface with tangent-space PBR normal relief
  const asphaltTex = createAsphaltTextures(maxAniso, biome.asphaltTint, isWet);
  trackD(asphaltTex.map);
  trackD(asphaltTex.bumpMap);
  trackD(asphaltTex.roughnessMap);
  // In wet mode convert the puddle-smoothed bump canvas directly so standing water pools stay glassy flat
  const roadNormalMap = trackD(
    isWet
      ? heightCanvasToNormalTexture(asphaltTex.bumpMap.image as HTMLCanvasElement, 1.15, maxAniso, 1, 1)
      : createAsphaltNormalMap(maxAniso, 1, 1)
  );
  const roadGeo = trackD(buildRibbonGeometry(track, -halfW, halfW, 0.0, 14));
  const roadMat = trackD(
    isWet
      ? new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          map: asphaltTex.map,
          normalMap: roadNormalMap,
          normalScale: new THREE.Vector2(0.32, 0.32),
          roughnessMap: asphaltTex.roughnessMap,
          roughness: 0.24,
          metalness: 0.36,
          clearcoat: 1.0,
          clearcoatRoughness: 0.08,
          clearcoatRoughnessMap: asphaltTex.roughnessMap,
          envMapIntensity: 2.4,
          side: THREE.DoubleSide,
        })
      : new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: asphaltTex.map,
          normalMap: roadNormalMap,
          normalScale: new THREE.Vector2(0.36, 0.36),
          roughnessMap: asphaltTex.roughnessMap,
          roughness: 0.95,
          metalness: 0.04,
          side: THREE.DoubleSide,
        })
  );
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = receiveShadow;
  group.add(roadMesh);

  // Wet track mirror puddle reflection pools + warm golden-hour road glare sheen
  if (isWet || (!isNight && isGoldenHour && weather !== 'overcast')) {
    const wetGlowTex = trackD(createWetGlowTexture());
    const skyPoolColor = isWet
      ? isNight
        ? 0x93c5fd
        : isGoldenHour
          ? 0xffcf87
          : 0xdbeafe
      : new THREE.Color(activeSunColor).getHex();
    const skyPoolMat = trackD(
      new THREE.MeshBasicMaterial({
        color: skyPoolColor,
        map: wetGlowTex,
        transparent: true,
        opacity: isWet ? (isNight ? 0.42 : 0.3) : 0.12,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      })
    );
    const poolGeo = trackD(new THREE.PlaneGeometry(isWet ? 6.2 : 8.4, isWet ? 13.5 : 18.0));
    poolGeo.rotateX(-Math.PI / 2);
    const step = isWet ? 16 : 36;
    for (let i = 0; i < samples.length; i += step) {
      const s = samples[i];
      const lat = ((i * 7) % 11 - 5) * (isWet ? 0.85 : 0.55);
      const pool = new THREE.Mesh(poolGeo, skyPoolMat);
      pool.position.set(s.x + s.rx * lat, s.y + 0.025, s.z + s.rz * lat);
      pool.rotation.y = s.heading;
      pool.scale.set(0.85 + (i % 3) * 0.32, 1, 0.9 + (i % 4) * 0.28);
      group.add(pool);
    }
    if (isWet) {
      // Secondary sunlit/amber specular glare ribbons mirroring the sky glow down wet straights
      const glareMat = trackD(
        new THREE.MeshBasicMaterial({
          color: isNight ? 0x38bdf8 : isGoldenHour ? 0xffa64c : 0xffe4b5,
          map: wetGlowTex,
          transparent: true,
          opacity: isNight ? 0.22 : isGoldenHour ? 0.28 : 0.14,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        })
      );
      const glareGeo = trackD(new THREE.PlaneGeometry(4.6, 20.0));
      glareGeo.rotateX(-Math.PI / 2);
      for (let i = 8; i < samples.length; i += 28) {
        const s = samples[i];
        const lat = ((i * 5) % 9 - 4) * 0.7;
        const gMesh = new THREE.Mesh(glareGeo, glareMat);
        gMesh.position.set(s.x + s.rx * lat, s.y + 0.028, s.z + s.rz * lat);
        gMesh.rotation.y = s.heading;
        group.add(gMesh);
      }
      // Crisp crimson/amber gantry puddle reflection under start/finish lights
      const gantryReflMat = trackD(
        new THREE.MeshBasicMaterial({
          color: 0xff3b30,
          map: wetGlowTex,
          transparent: true,
          opacity: 0.28,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        })
      );
      const gRefl = new THREE.Mesh(trackD(new THREE.PlaneGeometry(7.6, 17.5)), gantryReflMat);
      gRefl.rotateX(-Math.PI / 2);
      const sf = samples[0];
      gRefl.position.set(sf.x, sf.y + 0.03, sf.z);
      gRefl.rotation.y = sf.heading;
      group.add(gRefl);
    }
  }

  // 5. Apex Sawtooth Kerbs (ribbed rumble-strip PBR normal map on real corners)
  const kerbTex = trackD(createKerbTexture(maxAniso, biome.kerbA, biome.kerbB));
  const kerbNormalMap = trackD(createKerbNormalMap(maxAniso));
  const kerbMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: kerbTex,
      normalMap: kerbNormalMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 0.46,
      metalness: 0.06,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const kerbMask = (i: number) => {
    const t = samples[i].t;
    if (t < 0.035 || t > (isMonaco ? 0.945 : 0.92)) return false; // clean main start/finish straight
    return Math.abs(samples[i].curvature) > 0.01;
  };
  const leftKerbs = new THREE.Mesh(
    trackD(buildRibbonGeometry(track, -halfW - 1.15, -halfW + 0.18, 0.042, 3.8, kerbMask)),
    kerbMat
  );
  const rightKerbs = new THREE.Mesh(
    trackD(buildRibbonGeometry(track, halfW - 0.18, halfW + 1.15, 0.042, 3.8, kerbMask)),
    kerbMat
  );
  leftKerbs.receiveShadow = receiveShadow;
  rightKerbs.receiveShadow = receiveShadow;
  group.add(leftKerbs, rightKerbs);

  // 6. Outer Safety Barriers (embossed concrete/Tecpro, Monaco red/white Armco, or Silverstone blue/red/white)
  const isArmcoBarrier = isMonaco || isSilverstone;
  const barrierTex = trackD(
    isMonaco
      ? createMonacoBarrierTexture(maxAniso)
      : isSilverstone
        ? createSilverstoneBarrierTexture(maxAniso)
        : createBarrierTexture(biome.barrierColor, maxAniso)
  );
  const barrierNormalMap = trackD(createBarrierNormalMap(maxAniso, isArmcoBarrier));
  const barrierMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: barrierTex,
      normalMap: barrierNormalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: isArmcoBarrier ? 0.38 : 0.56,
      metalness: isArmcoBarrier ? 0.48 : 0.24,
      side: THREE.DoubleSide,
    })
  );
  const leftBarrier = new THREE.Mesh(trackD(buildWallGeometry(track, -wallDist, 1.35)), barrierMat);
  const rightBarrier = new THREE.Mesh(trackD(buildWallGeometry(track, wallDist, 1.35)), barrierMat);
  leftBarrier.receiveShadow = receiveShadow;
  rightBarrier.receiveShadow = receiveShadow;
  group.add(leftBarrier, rightBarrier);
  // Low concrete/steel base plinth kick-rail anchoring every barrier flush into the apron
  const plinthMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0x3f4754,
      roughness: 0.72,
      metalness: 0.18,
      side: THREE.DoubleSide,
    })
  );
  group.add(
    new THREE.Mesh(trackD(buildWallGeometry(track, -wallDist + 0.08, 0.22, -0.02)), plinthMat),
    new THREE.Mesh(trackD(buildWallGeometry(track, wallDist - 0.08, 0.22, -0.02)), plinthMat)
  );
  const capMat = trackD(
    new THREE.MeshStandardMaterial({
      color: isMonaco ? 0xf8fafc : isSilverstone ? 0x0b4ea2 : 0xdc2626,
      roughness: isMonaco ? 0.34 : 0.42,
      metalness: isMonaco || isSilverstone ? 0.48 : 0.18,
      side: THREE.DoubleSide,
    })
  );
  group.add(
    new THREE.Mesh(trackD(buildWallGeometry(track, -wallDist + 0.04, 1.62, 1.32)), capMat),
    new THREE.Mesh(trackD(buildWallGeometry(track, wallDist - 0.04, 1.62, 1.32)), capMat)
  );

  // 6b. Grade 1 Catch Fencing (galvanized I-stanchions, flanged caps, diamond chain-link mesh & top rail)
  const fencePostGeo = trackD(new THREE.BoxGeometry(0.095, 2.95, 0.115));
  fencePostGeo.translate(0, 1.475, 0);
  const fencePostMat = trackD(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.42, metalness: 0.78 }));
  const fenceStride = 6;
  const postCount = Math.floor(samples.length / fenceStride) * 2;
  const fencePosts = new THREE.InstancedMesh(fencePostGeo, fencePostMat, postCount);
  const pDummy = new THREE.Object3D();
  let fp = 0;
  for (let i = 0; i < samples.length && fp + 1 < postCount; i += fenceStride) {
    const fs = samples[i];
    for (const side of [-1, 1]) {
      pDummy.position.set(fs.x + fs.rx * side * (wallDist + 0.25), fs.y + 1.1, fs.z + fs.rz * side * (wallDist + 0.25));
      pDummy.rotation.set(0, fs.heading, side * 0.14);
      pDummy.scale.set(1, 1, 1);
      pDummy.updateMatrix();
      fencePosts.setMatrixAt(fp++, pDummy.matrix);
    }
  }
  fencePosts.count = fp;
  fencePosts.instanceMatrix.needsUpdate = true;
  fencePosts.computeBoundingSphere();
  group.add(fencePosts);

  const catchFenceTex = trackD(createCatchFenceTexture(maxAniso));
  const wireMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xd8e0ea,
      map: catchFenceTex,
      transparent: true,
      alphaTest: 0.18,
      opacity: 0.85,
      roughness: 0.36,
      metalness: 0.72,
      side: THREE.DoubleSide,
    })
  );
  group.add(
    new THREE.Mesh(trackD(buildWallGeometry(track, -wallDist - 0.26, 3.85, 1.55)), wireMat),
    new THREE.Mesh(trackD(buildWallGeometry(track, wallDist + 0.26, 3.85, 1.55)), wireMat)
  );
  // Rigid galvanized steel top tension coping rail along the catch-fence crown
  const fenceRailMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.34,
      metalness: 0.84,
      side: THREE.DoubleSide,
    })
  );
  group.add(
    new THREE.Mesh(trackD(buildWallGeometry(track, -wallDist - 0.26, 3.94, 3.83)), fenceRailMat),
    new THREE.Mesh(trackD(buildWallGeometry(track, wallDist + 0.26, 3.94, 3.83)), fenceRailMat)
  );

  // 7. Checkered Start/Finish Line & Starting Grid Slots (exact slope- & heading-aligned quads!)
  const makeTrackAlignedQuad = (
    sample: typeof samples[number],
    latCenter: number,
    fwdOffset: number,
    width: number,
    length: number,
    yLift: number
  ): THREE.BufferGeometry => {
    const hw = width * 0.5;
    const hl = length * 0.5;
    const cx = sample.x + sample.rx * latCenter + sample.tx * fwdOffset;
    const cy = sample.y + sample.ty * fwdOffset + yLift;
    const cz = sample.z + sample.rz * latCenter + sample.tz * fwdOffset;
    const p = (lx: number, lz: number): [number, number, number] => [
      cx + sample.rx * lx + sample.tx * lz,
      cy + sample.ty * lz,
      cz + sample.rz * lx + sample.tz * lz,
    ];
    const v0 = p(-hw, -hl);
    const v1 = p(hw, -hl);
    const v2 = p(-hw, hl);
    const v3 = p(hw, hl);
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([...v0, ...v1, ...v2, ...v3], 3)
    );
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
    g.setIndex([0, 2, 1, 1, 2, 3]);
    g.computeVertexNormals();
    return trackD(g);
  };

  const s0 = samples[0];
  const finishTex = trackD(createCheckeredLineTexture(maxAniso));
  const finishMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: finishTex,
      roughness: 0.72,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    })
  );
  const finishLine = new THREE.Mesh(
    makeTrackAlignedQuad(s0, 0, 0, circuit.trackWidth - 0.8, 3.2, 0.032),
    finishMat
  );
  group.add(finishLine);

  const gridLineMat = trackD(
    new THREE.MeshBasicMaterial({
      color: 0xf1f5f9,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    })
  );
  for (let slot = 0; slot < 8; slot++) {
    const row = Math.floor(slot / 2);
    const col = slot % 2 === 0 ? -1 : 1;
    const distBehind = 8 + row * 9.5;
    const tSlot = (1 - distBehind / track.totalLength) % 1;
    const idx = Math.floor(tSlot * samples.length) % samples.length;
    const ss = samples[idx];
    const side = col * Math.min(3.4, circuit.trackWidth * 0.24);
    group.add(
      new THREE.Mesh(makeTrackAlignedQuad(ss, side, 2.55, 2.6, 0.24, 0.032), gridLineMat),
      new THREE.Mesh(makeTrackAlignedQuad(ss, side - 1.2, 1.75, 0.24, 1.65, 0.032), gridLineMat),
      new THREE.Mesh(makeTrackAlignedQuad(ss, side + 1.2, 1.75, 0.24, 1.65, 0.032), gridLineMat)
    );
  }

  // 8. Start/Finish Gantry Bridge + 5 Glowing Starting Lights (left-to-right from driver POV!)
  const gantry = new THREE.Group();
  gantry.position.set(s0.x, s0.y, s0.z);
  gantry.rotation.y = s0.heading;

  const steelMat = trackD(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.38, metalness: 0.78 }));
  const gantryBannerTex = trackD(
    isMonaco
      ? createSponsorBoardTexture('MONACO GP', '#b91c1c', '#ffffff', '#facc15', maxAniso)
      : isSilverstone
        ? createSponsorBoardTexture('BRITISH GP', '#0b2f66', '#ffffff', '#dc2626', maxAniso, 'SILVERSTONE CIRCUIT')
        : isSuzuka
          ? createSponsorBoardTexture('JAPANESE GP', '#0b203f', '#ffffff', '#e10600', maxAniso, 'SUZUKA CIRCUIT')
          : isSpa
            ? createSponsorBoardTexture('BELGIAN GP', '#111827', '#facc15', '#dc2626', maxAniso, 'SPA-FRANCORCHAMPS')
            : isInterlagos
              ? createSponsorBoardTexture('SÃO PAULO GP', '#012169', '#fedd00', '#009739', maxAniso, 'INTERLAGOS')
              : isMontreal
                ? createSponsorBoardTexture('GRAND PRIX DU CANADA', '#0f172a', '#ffffff', '#d91f26', maxAniso, 'CIRCUIT GILLES-VILLENEUVE')
                : isMugello
                  ? createSponsorBoardTexture('TUSCAN GP · MUGELLO', '#991b1b', '#ffffff', '#008c45', maxAniso, 'AUTODROMO INTERNAZIONALE DEL MUGELLO')
                  : isNurburgring
                    ? createSponsorBoardTexture(
                        circuit.shortName.toUpperCase(),
                        '#0f172a',
                        '#ffffff',
                        '#dc2626',
                        maxAniso,
                        circuit.name.toUpperCase()
                      )
                    : createSponsorBoardTexture('APEX CORSA GP', '#0f172a', '#ffffff', '#e10600', maxAniso)
  );
  const gantryBannerMat = trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, map: gantryBannerTex, roughness: 0.4 }));

  const gantrySpan = circuit.trackWidth + 5.5;
  const pillarGeo = trackD(new THREE.BoxGeometry(1.1, 8.4, 1.4));
  for (const s of [-1, 1]) {
    const pillar = new THREE.Mesh(pillarGeo, steelMat);
    pillar.position.set(s * (gantrySpan * 0.5), 4.2, 0);
    gantry.add(pillar);
  }
  const bridgeBeam = new THREE.Mesh(trackD(new THREE.BoxGeometry(gantrySpan + 1.4, 1.9, 1.6)), steelMat);
  bridgeBeam.position.set(0, 7.6, 0);
  gantry.add(bridgeBeam);

  const bannerGeo = trackD(new THREE.PlaneGeometry(gantrySpan - 1.2, 1.65));
  const bFront = new THREE.Mesh(bannerGeo, gantryBannerMat);
  bFront.position.set(0, 7.6, -0.82);
  bFront.rotation.y = Math.PI;
  const bBack = new THREE.Mesh(bannerGeo, gantryBannerMat);
  bBack.position.set(0, 7.6, 0.82);
  gantry.add(bFront, bBack);

  const startLightMats: THREE.MeshStandardMaterial[] = [];
  const podHousing = new THREE.Mesh(trackD(new THREE.BoxGeometry(5.8, 0.96, 0.48)), steelMat);
  podHousing.position.set(0, 6.2, -0.2);
  gantry.add(podHousing);

  const bulbGeo = trackD(new THREE.CylinderGeometry(0.25, 0.25, 0.14, 16));
  bulbGeo.rotateX(Math.PI / 2);
  for (let i = 0; i < 5; i++) {
    const lMat = trackD(
      new THREE.MeshStandardMaterial({
        color: 0x260808,
        emissive: 0xff1400,
        emissiveIntensity: 0.0,
        roughness: 0.2,
      })
    );
    startLightMats.push(lMat);
    // Reverse X ordering because cars approach from -Z looking toward +Z!
    const bulb = new THREE.Mesh(bulbGeo, lMat);
    bulb.position.set((2 - i) * 1.06, 6.2, -0.45);
    gantry.add(bulb);
  }
  group.add(gantry);

  // 9. DRS Zone Marker Boards (dark motorsport housing with emerald DRS accent stripe)
  const drsTex = trackD(createSponsorBoardTexture('DRS ZONE', '#0f172a', '#ecfdf5', '#10b981', maxAniso, 'DETECTION · ACTIVE'));
  const drsBannerMat = trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, map: drsTex, roughness: 0.36 }));
  for (const zone of circuit.drsZones) {
    const markerT = isMonaco ? 0.975 : zone.startT;
    const ds = samples[Math.floor(markerT * samples.length) % samples.length];
    const signGroup = new THREE.Group();
    const side = isMonaco ? 1 : 1;
    signGroup.position.set(ds.x + ds.rx * side * (wallDist + 0.35), ds.y, ds.z + ds.rz * side * (wallDist + 0.35));
    signGroup.rotation.y = ds.heading;
    const pole = new THREE.Mesh(trackD(new THREE.CylinderGeometry(0.11, 0.12, 4.4, 8)), steelMat);
    pole.position.set(0, 2.2, 0);
    signGroup.add(pole);
    const board = new THREE.Mesh(trackD(new THREE.BoxGeometry(3.8, 0.95, 0.22)), drsBannerMat);
    board.position.set(0, 4.1, 0);
    signGroup.add(board);
    group.add(signGroup);
  }

  // 9b. Overhead Sector Timing Arch Bridges (adds clear speed parallax & track landmarks)
  const sectorColors = [
    { lbl: 'SECTOR 1', bg: '#0f172a', fg: '#ffffff', ac: '#f87171' },
    { lbl: 'SECTOR 2', bg: '#0f172a', fg: '#ffffff', ac: '#38bdf8' },
  ];
  circuit.sectorSplits.forEach((splitT, sIdx) => {
    const ss = samples[Math.floor(splitT * samples.length) % samples.length];
    const arch = new THREE.Group();
    arch.position.set(ss.x, ss.y, ss.z);
    arch.rotation.y = ss.heading;
    const span = circuit.trackWidth + 5.6;
    const secPillarGeo = trackD(new THREE.BoxGeometry(0.85, 7.6, 1.1));
    for (const sd of [-1, 1]) {
      const p = new THREE.Mesh(secPillarGeo, steelMat);
      p.position.set(sd * (span * 0.5), 3.8, 0);
      arch.add(p);
    }
    const secBeam = new THREE.Mesh(trackD(new THREE.BoxGeometry(span + 1.0, 1.35, 1.2)), steelMat);
    secBeam.position.set(0, 7.2, 0);
    arch.add(secBeam);
    const sc = sectorColors[sIdx % sectorColors.length];
    const secTex = trackD(createSponsorBoardTexture(sc.lbl, sc.bg, sc.fg, sc.ac, maxAniso));
    const secMat = trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, map: secTex, roughness: 0.4 }));
    const secBannerGeo = trackD(new THREE.PlaneGeometry(span - 0.8, 1.15));
    const sb1 = new THREE.Mesh(secBannerGeo, secMat);
    sb1.position.set(0, 7.2, -0.62);
    sb1.rotation.y = Math.PI;
    const sb2 = new THREE.Mesh(secBannerGeo, secMat);
    sb2.position.set(0, 7.2, 0.62);
    arch.add(sb1, sb2);
    group.add(arch);
  });

  // 9c. Main-Straight Trackside Floodlight Masts (glowing brightly at night!)
  const mastPoleGeo = trackD(new THREE.CylinderGeometry(0.14, 0.22, 13.5, 6));
  const mastArmGeo = trackD(new THREE.BoxGeometry(2.8, 0.28, 0.35));
  const lampHeadMat = trackD(
    new THREE.MeshStandardMaterial({
      color: isNight ? 0xf8fafc : 0xe2e8f0,
      emissive: isNight ? new THREE.Color(0xdbeafe) : new THREE.Color(0x000000),
      emissiveIntensity: isNight ? 2.2 : 0,
      roughness: 0.25,
    })
  );
  const lampHeadGeo = trackD(new THREE.BoxGeometry(2.4, 0.52, 0.9));
  for (const tLight of [0.95, 0.99, 0.03, 0.07, 0.11]) {
    const ls = samples[Math.floor(tLight * samples.length) % samples.length];
    for (const sd of [-1, 1]) {
      const lg = new THREE.Group();
      lg.position.set(ls.x + ls.rx * sd * (wallDist + 1.5), ls.y, ls.z + ls.rz * sd * (wallDist + 1.5));
      lg.rotation.y = ls.heading + (sd > 0 ? 0 : Math.PI);
      const pole = new THREE.Mesh(mastPoleGeo, steelMat);
      pole.position.set(0, 6.75, 0);
      const arm = new THREE.Mesh(mastArmGeo, steelMat);
      arm.position.set(1.2, 13.4, 0);
      const lamp = new THREE.Mesh(lampHeadGeo, lampHeadMat);
      lamp.position.set(2.1, 13.25, 0);
      lamp.rotation.z = 0.28;
      lg.add(pole, arm, lamp);
      group.add(lg);
    }
  }

  // 10. Architectural Stepped Grandstands populated with true 3D instanced spectators!
  const crowdTex = trackD(createCrowdTexture(maxAniso));
  crowdTex.repeat.set(3, 1);
  const seatBackMat = trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, map: crowdTex, roughness: 0.86 }));
  const concretePbr = createConcretePbrMaps(maxAniso, 2, 2);
  trackD(concretePbr.normalMap);
  trackD(concretePbr.roughnessMap);
  const roofMat = trackD(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.36, metalness: 0.34, envMapIntensity: 0.9 }));
  const concreteMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0x3b495c,
      normalMap: concretePbr.normalMap,
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughnessMap: concretePbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.06,
      envMapIntensity: 0.85,
    })
  );
  const aisleMat = trackD(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.84 }));
  const railMat = trackD(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.35, metalness: 0.7 }));
  const darkRecessMat = trackD(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 }));
  const minStructClear = wallDist + 2.5;
  const buildingFootprints: Array<{ x: number; z: number; rx: number; rz: number; rot: number }> = [];

  interface SpectatorEntry {
    x: number;
    y: number;
    z: number;
    yaw: number;
    scale: number;
    shirtHex: number;
    skinHex: number;
    capHex: number;
    standing: boolean;
    hasFlag: boolean;
    flagHex: number;
  }
  const spectators: SpectatorEntry[] = [];
  const shirtPalette = isMonaco
    ? [0xdc2626, 0xef4444, 0xf8fafc, 0x0f172a, 0x1e3a8a, 0xfacc15, 0x00a896, 0xff8000, 0x64748b, 0xbe123c]
    : isSilverstone
      ? [0x0c3b7a, 0xf8fafc, 0xff8000, 0x00d2be, 0xdc2626, 0x1e293b, 0x00594f, 0x38bdf8, 0xfacc15, 0x1d4ed8]
      : isSuzuka
        ? [0xdc2626, 0xf8fafc, 0x0b203f, 0xff8000, 0xf472b6, 0x111827, 0x0284c7, 0xfacc15, 0xef4444, 0x00d2be]
        : isSpa
          ? [0xfacc15, 0xdc2626, 0x111827, 0xf8fafc, 0xff8000, 0x00d2be, 0x1e3a8a, 0xef4444, 0xeab308, 0x334155]
          : isInterlagos
            ? [0x009739, 0xfedd00, 0x012169, 0xf8fafc, 0x10b981, 0xfacc15, 0x00d2be, 0xff8000, 0x1d4ed8, 0x16a34a]
            : isMontreal
              ? [0xd91f26, 0xf8fafc, 0x991b1b, 0x0f172a, 0xff8000, 0x00d2be, 0x1d4ed8, 0xef4444, 0xfacc15, 0xe2e8f0]
              : isMugello
                ? [0xcd212a, 0x008c45, 0xf8fafc, 0xdc2626, 0xb91c1c, 0x0f172a, 0xfacc15, 0x16a34a, 0x991b1b, 0xe2e8f0]
                : isNurburgring
                  ? [0x111827, 0xdc2626, 0xfacc15, 0xf8fafc, 0x334155, 0xb91c1c, 0xeab308, 0x0f172a, 0x00d2be, 0x94a3b8]
                  : [0xdc2626, 0xff8000, 0x1e3a8a, 0x00d2be, 0xf8fafc, 0xfacc15, 0x10b981, 0x1f2937, 0x3b82f6, 0x991b1b];
  const skinPalette = [0xf5d0b5, 0xe8b895, 0xd19a72, 0xb0754d, 0x7c4f33, 0xf2c9a6, 0xdfaa84];
  const capHairPalette = [0x111827, 0x3f2a1d, 0x6b4226, 0xd4a359, 0x9ca3af, 0xdc2626, 0x00d2be, 0xff8000, 0x0c46c4, 0xf8fafc];
  const flagPalette = isSilverstone
    ? [0xff8000, 0x00d2be, 0x0c3b7a, 0xdc2626, 0xf8fafc]
    : isMonaco
      ? [0xdc2626, 0xf8fafc, 0xfacc15, 0x00d2be]
      : isSuzuka
        ? [0xdc2626, 0xf8fafc, 0xf472b6, 0x0b203f, 0xfacc15]
        : isSpa
          ? [0xfacc15, 0xdc2626, 0x111827, 0xff8000, 0xf8fafc]
          : isInterlagos
            ? [0x009739, 0xfedd00, 0x012169, 0xf8fafc, 0x00d2be]
            : isMontreal
              ? [0xd91f26, 0xf8fafc, 0x991b1b, 0xff8000, 0x00d2be]
              : isMugello
                ? [0xcd212a, 0xf8fafc, 0x008c45, 0xfacc15]
                : isNurburgring
                  ? [0x111827, 0xdc2626, 0xfacc15, 0xf8fafc]
                  : [0xdc2626, 0xfacc15, 0xff8000, 0x00d2be, 0x3b82f6];
  const fasciaRedMat = trackD(new THREE.MeshStandardMaterial({ color: 0xe10600, roughness: 0.42 }));

  const addGrandstand = (preferredT: number, sideSign: 1 | -1, length: number) => {
    const pl = findClearTracksidePlacement(track, preferredT, sideSign, 7.2, length * 0.5, wallDist + 10.6, minStructClear);
    buildingFootprints.push({ x: pl.x, z: pl.z, rx: 12.5, rz: length * 0.5 + 5.5, rot: pl.rotationY });
    const g = new THREE.Group();
    g.position.set(pl.x, pl.y - 0.2, pl.z);
    // Align local +X facing TOWARD the track centerline
    g.rotation.y = pl.rotationY;

    const cosY = Math.cos(pl.rotationY);
    const sinY = Math.sin(pl.rotationY);
    const toWorld = (lx: number, ly: number, lz: number) => ({
      x: pl.x + lx * cosY + lz * sinY,
      y: pl.y - 0.2 + ly,
      z: pl.z - lx * sinY + lz * cosY,
    });

    const aisleInterval = 13.0;
    const isInAisle = (lz: number) => {
      if (length < 24) return false;
      const distFromCenter = Math.abs(lz);
      return distFromCenter < 0.72 || Math.abs(distFromCenter - aisleInterval) < 0.72;
    };

    const concreteParts: THREE.BufferGeometry[] = [];
    const seatParts: THREE.BufferGeometry[] = [];
    const railParts: THREE.BufferGeometry[] = [];
    const aisleParts: THREE.BufferGeometry[] = [];
    const steelParts: THREE.BufferGeometry[] = [];

    // 4 crisp stepped architectural spectator terraces receding along -X away from track
    for (let step = 0; step < 4; step++) {
      const h = 1.6 + step * 1.45;
      const xPos = 1.5 - step * 2.2;
      const blockGeo = new THREE.BoxGeometry(2.3, h, length);
      blockGeo.translate(xPos, h * 0.5, 0);
      concreteParts.push(blockGeo);

      // Subtle stadium seating bench slab atop concrete terrace (shows molded seats & stair aisles!)
      const seatGeo = new THREE.BoxGeometry(2.05, 0.24, length - 0.6);
      seatGeo.translate(xPos + 0.06, h + 0.12, 0);
      seatParts.push(seatGeo);

      // Front metallic safety rail along the terrace lip
      const railGeo = new THREE.BoxGeometry(0.08, 0.08, length - 0.8);
      railGeo.translate(xPos + 1.06, h + 0.72, 0);
      railParts.push(railGeo);

      // Vertical rail stanchions spaced cleanly (merged into single rail draw call!)
      for (let pz = -length * 0.45; pz <= length * 0.45; pz += 6.5) {
        const postGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.72, 5);
        postGeo.translate(xPos + 1.06, h + 0.36, pz);
        railParts.push(postGeo);
      }

      // Populate TWO realistic staggered rows of 3D seated/cheering spectators per terrace step!
      for (const subRow of [0, 1]) {
        const rowX = xPos + 0.38 - subRow * 0.82;
        const rowY = h + 0.24 + subRow * 0.36;
        const zStart = -length * 0.5 + 1.4;
        const zEnd = length * 0.5 - 1.4;
        for (let lz = zStart; lz <= zEnd; lz += 0.92) {
          if (isInAisle(lz)) continue;
          // Natural ~88% occupancy so individual spectators & molded seats read sharply
          if (rand() < 0.12) continue;
          const jx = (rand() - 0.5) * 0.12;
          const jz = (rand() - 0.5) * 0.2;
          const wp = toWorld(rowX + jx, rowY, lz + jz);
          const standing = rand() < 0.18;
          const hasFlag = rand() < 0.075;
          const shirtHex = shirtPalette[Math.floor(rand() * shirtPalette.length)];
          spectators.push({
            x: wp.x,
            y: wp.y,
            z: wp.z,
            yaw: pl.rotationY + Math.PI * 0.5 + (rand() - 0.5) * 0.38, // facing toward track (+X local)
            scale: 0.9 + rand() * 0.2,
            shirtHex,
            skinHex: skinPalette[Math.floor(rand() * skinPalette.length)],
            capHex: rand() < 0.48 ? shirtHex : capHairPalette[Math.floor(rand() * capHairPalette.length)],
            standing,
            hasFlag,
            flagHex: flagPalette[Math.floor(rand() * flagPalette.length)],
          });
        }
      }
    }

    // Concrete vertical stair aisles dividing the grandstand into realistic bays
    const aisleOffsets = length >= 36 ? [-aisleInterval, 0, aisleInterval] : [0];
    for (const az of aisleOffsets) {
      for (let step = 0; step < 4; step++) {
        const h = 1.6 + step * 1.45;
        const xPos = 1.5 - step * 2.2;
        const stepGeo = new THREE.BoxGeometry(2.15, 0.28, 1.25);
        stepGeo.translate(xPos + 0.08, h + 0.14, az);
        aisleParts.push(stepGeo);
      }
    }

    // Back & side wind-break enclosure walls
    const backGeo = new THREE.BoxGeometry(0.9, 10.2, length + 0.4);
    backGeo.translate(-6.6, 5.1, 0);
    concreteParts.push(backGeo);
    for (const zSide of [-length * 0.5, length * 0.5]) {
      const sideGeo = new THREE.BoxGeometry(8.2, 8.8, 0.45);
      sideGeo.translate(-2.5, 4.4, zSide);
      concreteParts.push(sideGeo);
    }

    // Steel canopy pillars at ends and center
    for (const zOff of [-length * 0.46, 0, length * 0.46]) {
      const colGeo = new THREE.BoxGeometry(0.45, 10.4, 0.45);
      colGeo.translate(-6.2, 5.2, zOff);
      steelParts.push(colGeo);
    }

    const concreteMesh = new THREE.Mesh(trackD(mergeNormalized(concreteParts)), concreteMat);
    concreteMesh.castShadow = receiveShadow;
    concreteMesh.receiveShadow = receiveShadow;
    const seatMesh = new THREE.Mesh(trackD(mergeNormalized(seatParts)), seatBackMat);
    seatMesh.receiveShadow = receiveShadow;
    g.add(
      concreteMesh,
      seatMesh,
      new THREE.Mesh(trackD(mergeNormalized(railParts)), railMat),
      new THREE.Mesh(trackD(mergeNormalized(aisleParts)), aisleMat),
      new THREE.Mesh(trackD(mergeNormalized(steelParts)), steelMat)
    );

    // Sleek cantilevered grandstand roof
    const roof = new THREE.Mesh(trackD(new THREE.BoxGeometry(11.8, 0.55, length + 1.4)), roofMat);
    roof.position.set(-1.6, 10.4, 0);
    roof.rotation.z = -0.1;
    roof.castShadow = receiveShadow;
    roof.receiveShadow = receiveShadow;
    g.add(roof);

    // Red motorsport roof fascia strip facing the track
    const fascia = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.35, 0.85, length + 1.4)), fasciaRedMat);
    fascia.position.set(4.15, 9.85, 0);
    fascia.castShadow = receiveShadow;
    g.add(fascia);

    group.add(g);
  };

  if (isMontreal) {
    addGrandstand(0.035, -1, 56); // Tribune 1 Start/Finish (full 3D crowd + waving flags!)
    addGrandstand(0.145, -1, 52); // Tribune Senna 11 (Virage Senna T1-T2)
    addGrandstand(0.195, -1, 46); // Tribune 12 (T2 exit)
    addGrandstand(0.245, -1, 44); // Northern shore spectator stand
    addGrandstand(0.355, -1, 46); // T4-T5 Maple grandstand
    addGrandstand(0.515, -1, 48); // Back straight stand
    addGrandstand(0.708, -1, 52); // Tribune 15 (L'Épingle Hairpin entry)
    addGrandstand(0.742, -1, 56); // Tribune Lance Stroll 24 (Hairpin bowl)
    addGrandstand(0.845, -1, 52); // Droit du Casino riverside stand
    addGrandstand(0.942, -1, 44); // Tribune 46 (Wall of Champions)
  } else {
    addGrandstand(0.025, -1, 56);
    addGrandstand(0.09, -1, 44);
    if (isMonaco) {
      // Place Piscine grandstand on the west promenade side (+1) so the twin Olympic pools shine clearly on the east!
      addGrandstand(0.79, 1, 38);
    } else if (isSilverstone) {
      addGrandstand(0.365, -1, 42); // Luffield
      addGrandstand(0.47, -1, 48);  // National Pits Straight
      addGrandstand(0.535, -1, 44); // Copse
      addGrandstand(0.675, -1, 48); // Becketts
      addGrandstand(0.84, -1, 50);  // Stowe / Landostand
      addGrandstand(0.94, -1, 42);  // Vale
    } else {
      addGrandstand(0.5, -1, 48);
    }
  }

  // Build shared high-efficiency 3D InstancedMesh spectators (torsos, heads, caps/hair, cheering flag poles & flags!)
  if (spectators.length > 0) {
    // Sculpted seated/standing torso with rounded shoulders & slightly tapered waist
    const torsoCore = new THREE.CylinderGeometry(0.27, 0.21, 0.72, 7);
    torsoCore.scale(1.18, 1.0, 0.72);
    torsoCore.translate(0, 0.5, 0);
    const shoulders = new THREE.SphereGeometry(0.26, 7, 5);
    shoulders.scale(1.28, 0.62, 0.78);
    shoulders.translate(0, 0.84, 0);
    const torsoGeo = trackD(mergeNormalized([torsoCore, shoulders]));
    const torsoMat = trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 }));

    const headGeo = trackD(new THREE.SphereGeometry(0.185, 8, 6));
    headGeo.translate(0, 1.15, 0);
    const headMat = trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.68 }));

    // Rounded hair / baseball cap dome with subtle forward brim
    const domeGeo = new THREE.SphereGeometry(0.205, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.56);
    domeGeo.translate(0, 1.19, 0);
    const brimGeo = new THREE.BoxGeometry(0.22, 0.035, 0.17);
    brimGeo.translate(0, 1.21, 0.19);
    const capGeo = trackD(mergeNormalized([domeGeo, brimGeo]));
    const capMat = trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65 }));

    const flagPoleGeo = trackD(new THREE.CylinderGeometry(0.022, 0.028, 1.45, 5));
    flagPoleGeo.translate(0, 0.725, 0);
    const flagPoleMat = trackD(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4, metalness: 0.5 }));

    const flagBannerGeo = trackD(new THREE.PlaneGeometry(0.88, 0.52));
    flagBannerGeo.translate(0.44, 1.18, 0);
    const flagBannerMat = trackD(
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, side: THREE.DoubleSide })
    );

    const sCount = spectators.length;
    const flagCount = spectators.reduce((acc, s) => acc + (s.hasFlag ? 1 : 0), 0);

    const torsos = new THREE.InstancedMesh(torsoGeo, torsoMat, sCount);
    const heads = new THREE.InstancedMesh(headGeo, headMat, sCount);
    const caps = new THREE.InstancedMesh(capGeo, capMat, sCount);
    const poles = flagCount > 0 ? new THREE.InstancedMesh(flagPoleGeo, flagPoleMat, flagCount) : null;
    const flags = flagCount > 0 ? new THREE.InstancedMesh(flagBannerGeo, flagBannerMat, flagCount) : null;

    const sDummy = new THREE.Object3D();
    const sColor = new THREE.Color();
    let fi = 0;
    for (let i = 0; i < sCount; i++) {
      const sp = spectators[i];
      const yLift = sp.standing ? 0.24 : 0.0;
      const yScale = sp.scale * (sp.standing ? 1.14 : 0.96);
      sDummy.position.set(sp.x, sp.y + yLift, sp.z);
      sDummy.rotation.order = 'YXZ';
      sDummy.rotation.set(0, sp.yaw, 0);
      sDummy.scale.set(sp.scale, yScale, sp.scale);
      sDummy.updateMatrix();
      torsos.setMatrixAt(i, sDummy.matrix);
      heads.setMatrixAt(i, sDummy.matrix);
      caps.setMatrixAt(i, sDummy.matrix);

      sColor.setHex(sp.shirtHex);
      torsos.setColorAt(i, sColor);
      sColor.setHex(sp.skinHex);
      heads.setColorAt(i, sColor);
      sColor.setHex(sp.capHex);
      caps.setColorAt(i, sColor);

      if (sp.hasFlag && poles && flags) {
        sDummy.position.set(
          sp.x + Math.cos(sp.yaw) * 0.28,
          sp.y + yLift + 0.92 * yScale,
          sp.z - Math.sin(sp.yaw) * 0.28
        );
        sDummy.rotation.set(0.18, sp.yaw + 0.35 + (i % 3) * 0.25, -0.22);
        sDummy.scale.setScalar(1.0);
        sDummy.updateMatrix();
        poles.setMatrixAt(fi, sDummy.matrix);
        flags.setMatrixAt(fi, sDummy.matrix);
        sColor.setHex(sp.flagHex);
        flags.setColorAt(fi, sColor);
        fi++;
      }
    }

    torsos.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = true;
    caps.instanceMatrix.needsUpdate = true;
    if (torsos.instanceColor) torsos.instanceColor.needsUpdate = true;
    if (heads.instanceColor) heads.instanceColor.needsUpdate = true;
    if (caps.instanceColor) caps.instanceColor.needsUpdate = true;
    torsos.computeBoundingSphere();
    heads.computeBoundingSphere();
    caps.computeBoundingSphere();
    group.add(torsos, heads, caps);
    if (poles && flags) {
      poles.count = fi;
      flags.count = fi;
      poles.instanceMatrix.needsUpdate = true;
      flags.instanceMatrix.needsUpdate = true;
      if (flags.instanceColor) flags.instanceColor.needsUpdate = true;
      poles.computeBoundingSphere();
      flags.computeBoundingSphere();
      group.add(poles, flags);
    }
  }

  // 11. Detailed Pit Garage Complex — placed strictly on the MAIN STRAIGHT & facing +X TOWARD the track!
  const pitLen = 54;
  const pitPl = findClearTracksidePlacement(track, 0.045, 1, 7.6, 29, wallDist + 11.2, minStructClear);
  buildingFootprints.push({ x: pitPl.x, z: pitPl.z, rx: 14.0, rz: 36.0, rot: pitPl.rotationY });
  const pitGroup = new THREE.Group();
  pitGroup.position.set(pitPl.x, pitPl.y - 0.2, pitPl.z);
  pitGroup.rotation.y = pitPl.rotationY; // local +X points directly TOWARD track centerline!

  const pitMain = new THREE.Mesh(trackD(new THREE.BoxGeometry(11, 8.2, pitLen)), concreteMat);
  pitMain.position.set(-0.5, 4.1, 0);
  pitMain.castShadow = receiveShadow;
  pitMain.receiveShadow = receiveShadow;
  pitGroup.add(pitMain);

  // Recessed dark garage bays with glowing team-color LED fascia headers facing +X (toward track!)
  const bayGeo = trackD(new THREE.BoxGeometry(0.5, 3.2, 4.8));
  const colGeo = trackD(new THREE.BoxGeometry(0.75, 8.2, 0.8));
  const bayColors = [0xdc0f16, 0xff7a00, 0x162447, 0x00d2be, 0x00594f, 0x0078d4, 0x1d4ed8, 0x22c55e];
  for (let b = 0; b < 8; b++) {
    const zPos = -21 + b * 6;
    const bay = new THREE.Mesh(bayGeo, darkRecessMat);
    bay.position.set(5.05, 1.6, zPos);
    pitGroup.add(bay);

    const headerStripe = new THREE.Mesh(
      trackD(new THREE.BoxGeometry(0.55, 0.55, 5.2)),
      trackD(
        new THREE.MeshStandardMaterial({
          color: bayColors[b],
          emissive: new THREE.Color(bayColors[b]),
          emissiveIntensity: isNight ? 0.9 : 0.18,
          roughness: 0.35,
        })
      )
    );
    headerStripe.position.set(5.15, 3.45, zPos);
    pitGroup.add(headerStripe);

    const col = new THREE.Mesh(colGeo, roofMat);
    col.position.set(5.1, 4.1, zPos - 2.9);
    pitGroup.add(col);
  }

  // Paddock Club Glass VIP Level facing +X toward the track
  const pitGlassTex = trackD(createPitFacadeTexture(maxAniso));
  const glassMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pitGlassTex,
      emissive: isNight ? new THREE.Color(0x38bdf8) : new THREE.Color(0x000000),
      emissiveIntensity: isNight ? 0.35 : 0,
      roughness: 0.14,
      metalness: 0.72,
    })
  );
  const pitWindows = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.32, 2.7, pitLen - 2)), glassMat);
  pitWindows.position.set(5.12, 5.7, 0);
  pitGroup.add(pitWindows);

  const pitOverhang = new THREE.Mesh(trackD(new THREE.BoxGeometry(13.0, 0.65, pitLen + 1.8)), roofMat);
  pitOverhang.position.set(0.15, 8.15, 0);
  pitOverhang.castShadow = receiveShadow;
  pitOverhang.receiveShadow = receiveShadow;
  pitGroup.add(pitOverhang);

  const pitFascia = new THREE.Mesh(
    trackD(new THREE.BoxGeometry(0.35, 1.0, pitLen + 1.8)),
    trackD(new THREE.MeshStandardMaterial({ color: 0xe10600, roughness: 0.42 }))
  );
  pitFascia.position.set(6.55, 8.15, 0);
  pitGroup.add(pitFascia);

  // Paddock Club VIP Trackside Branding Banner along top roof edge
  const paddockTex = trackD(
    createSponsorBoardTexture(
      isMonaco
        ? 'PADDOCK CLUB · MONACO'
        : isSuzuka
          ? 'SUZUKA PADDOCK CLUB'
          : isSpa
            ? 'SPA PADDOCK CLUB'
            : isInterlagos
              ? 'INTERLAGOS PADDOCK'
              : isMontreal
                ? 'MONTRÉAL PADDOCK CLUB'
                : isMugello
                  ? 'MUGELLO PADDOCK CLUB'
                  : isNurburgring
                    ? 'NÜRBURGRING PADDOCK'
                    : isSilverstone
                      ? 'SILVERSTONE PADDOCK'
                      : 'APEX PADDOCK CLUB',
      '#0b1018',
      '#f8fafc',
      isMonaco || isSpa || isInterlagos || isNurburgring ? '#facc15' : isMugello ? '#008c45' : '#e10600',
      maxAniso,
      isSuzuka
        ? 'JAPANESE GP HOSPITALITY'
        : isSpa
          ? 'BELGIAN GP HOSPITALITY'
          : isInterlagos
            ? 'SÃO PAULO GP HOSPITALITY'
            : isMontreal
              ? 'CANADIAN GP HOSPITALITY'
              : isMugello
                ? 'TUSCAN GP HOSPITALITY'
                : isNurburgring
                  ? 'EIFEL · GERMANY HOSPITALITY'
                  : 'VIP HOSPITALITY'
    )
  );
  const paddockSign = new THREE.Mesh(
    trackD(new THREE.PlaneGeometry(pitLen - 6, 1.65)),
    trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, map: paddockTex, roughness: 0.36 }))
  );
  paddockSign.position.set(6.6, 9.25, 0);
  paddockSign.rotation.y = Math.PI / 2;
  pitGroup.add(paddockSign);

  // Rooftop HVAC & broadcast comms units
  const hvacGeo = trackD(new THREE.BoxGeometry(2.6, 1.2, 4.2));
  for (const zH of [-16, -5, 6, 17]) {
    const hvac = new THREE.Mesh(hvacGeo, steelMat);
    hvac.position.set(-1.5, 9.0, zH);
    pitGroup.add(hvac);
  }

  // Tall Race Control Tower Landmark positioned cleanly behind (-X) at far end of pit garages
  const tower = new THREE.Mesh(trackD(new THREE.BoxGeometry(8.6, 20, 8.6)), concreteMat);
  tower.position.set(-1.8, 10, -24);
  tower.castShadow = receiveShadow;
  tower.receiveShadow = receiveShadow;
  pitGroup.add(tower);
  const towerDeck = new THREE.Mesh(trackD(new THREE.BoxGeometry(10.4, 4.2, 10.4)), glassMat);
  towerDeck.position.set(-1.8, 17, -24);
  towerDeck.castShadow = receiveShadow;
  pitGroup.add(towerDeck);
  const towerRoof = new THREE.Mesh(trackD(new THREE.BoxGeometry(11.6, 0.9, 11.6)), roofMat);
  towerRoof.position.set(-1.8, 19.65, -24);
  towerRoof.castShadow = receiveShadow;
  pitGroup.add(towerRoof);

  // Architectural trim & tinted glass ribbon on the pit building end walls
  const endBandGeo = trackD(new THREE.BoxGeometry(11.1, 2.2, 0.28));
  const endTrimGeo = trackD(new THREE.BoxGeometry(11.3, 0.45, 0.34));
  const endRedMat = trackD(new THREE.MeshStandardMaterial({ color: 0xe10600, roughness: 0.42 }));
  for (const zEnd of [-pitLen * 0.5 - 0.08, pitLen * 0.5 + 0.08]) {
    const endGlass = new THREE.Mesh(endBandGeo, glassMat);
    endGlass.position.set(-0.5, 5.7, zEnd);
    pitGroup.add(endGlass);
    const endRed = new THREE.Mesh(endTrimGeo, endRedMat);
    endRed.position.set(-0.5, 3.65, zEnd);
    pitGroup.add(endRed);
    const endSill = new THREE.Mesh(endTrimGeo, roofMat);
    endSill.position.set(-0.5, 7.05, zEnd);
    pitGroup.add(endSill);
  }
  group.add(pitGroup);

  // 12. Sponsor Boards spaced cleanly around outer track barriers (dense broadcast wrap on Monaco!)
  const sponsors = isMonaco
    ? [
        { label: 'MONTE-CARLO', bg: '#991b1b', fg: '#ffffff', ac: '#facc15', sub: 'PRINCIPAUTÉ DE MONACO' },
        { label: 'CORSA P ZERO', bg: '#0b0f17', fg: '#facc15', ac: '#facc15', sub: 'OFFICIAL TIRE SUPPLIER' },
        { label: 'CHRONO MONACO', bg: '#064e3b', fg: '#fef3c7', ac: '#f59e0b', sub: 'OFFICIAL TIMEKEEPER' },
        { label: 'VELOCE ENERGY', bg: '#0c1e3e', fg: '#ffffff', ac: '#38bdf8', sub: 'GLOBAL PARTNER' },
        { label: 'APEX CORSA', bg: '#0f172a', fg: '#ffffff', ac: '#e10600', sub: 'GRAND PRIX SERIES' },
        { label: 'RIVIERA 0.0', bg: '#f8fafc', fg: '#0f172a', ac: '#dc2626', sub: 'RACE RESPONSIBLY' },
        { label: 'AZUR AIRWAYS', bg: '#1d4ed8', fg: '#ffffff', ac: '#facc15', sub: 'OFFICIAL AIRLINE' },
        { label: 'ACM MONACO', bg: '#7f1d1d', fg: '#fef3c7', ac: '#ffffff', sub: 'AUTOMOBILE CLUB' },
      ]
    : isSilverstone
      ? [
          { label: 'BRITISH GP', bg: '#0b2f66', fg: '#ffffff', ac: '#dc2626', sub: 'SILVERSTONE 2026' },
          { label: 'CORSA P ZERO', bg: '#0b0f17', fg: '#facc15', ac: '#facc15', sub: 'OFFICIAL TIRE SUPPLIER' },
          { label: 'SILVERSTONE', bg: '#dc2626', fg: '#ffffff', ac: '#f8fafc', sub: 'HOME OF BRITISH MOTORSPORT' },
          { label: 'VELOCE ENERGY', bg: '#0c1e3e', fg: '#ffffff', ac: '#38bdf8', sub: 'GLOBAL PARTNER' },
          { label: 'APEX CORSA', bg: '#0f172a', fg: '#ffffff', ac: '#e10600', sub: 'GRAND PRIX SERIES' },
          { label: 'CHRONO LAB', bg: '#064e3b', fg: '#ecfdf5', ac: '#10b981', sub: 'OFFICIAL TIMEKEEPER' },
          { label: 'AZUR AIRWAYS', bg: '#1d4ed8', fg: '#ffffff', ac: '#facc15', sub: 'OFFICIAL AIRLINE' },
        ]
      : isSuzuka
        ? [
            { label: 'SUZUKA CIRCUIT', bg: '#0b203f', fg: '#ffffff', ac: '#e10600', sub: 'JAPANESE GRAND PRIX' },
            { label: 'CORSA P ZERO', bg: '#0b0f17', fg: '#facc15', ac: '#facc15', sub: 'OFFICIAL TIRE SUPPLIER' },
            { label: 'NIPPON AIRWAYS', bg: '#0369a1', fg: '#ffffff', ac: '#f8fafc', sub: 'OFFICIAL AIRLINE' },
            { label: 'FUJI CHRONO', bg: '#064e3b', fg: '#fef3c7', ac: '#10b981', sub: 'OFFICIAL TIMEKEEPER' },
            { label: 'DUNLOP', bg: '#facc15', fg: '#111827', ac: '#dc2626', sub: 'SUZUKA PARTNER' },
            { label: 'KANSAI TECH', bg: '#7f1d1d', fg: '#ffffff', ac: '#facc15', sub: 'GLOBAL PARTNER' },
            { label: 'VELOCE ENERGY', bg: '#0c1e3e', fg: '#ffffff', ac: '#38bdf8', sub: 'PRECISION POWER' },
            { label: 'APEX CORSA', bg: '#0f172a', fg: '#ffffff', ac: '#e10600', sub: 'GRAND PRIX SERIES' },
          ]
        : isSpa
          ? [
              { label: 'SPA-FRANCORCHAMPS', bg: '#111827', fg: '#facc15', ac: '#dc2626', sub: 'BELGIAN GRAND PRIX' },
              { label: 'CORSA P ZERO', bg: '#0b0f17', fg: '#facc15', ac: '#facc15', sub: 'OFFICIAL TIRE SUPPLIER' },
              { label: 'ARDENNES 0.0', bg: '#064e3b', fg: '#ecfdf5', ac: '#facc15', sub: 'RACE RESPONSIBLY' },
              { label: 'BRUSSELS AIR', bg: '#1e3a8a', fg: '#ffffff', ac: '#dc2626', sub: 'OFFICIAL AIRLINE' },
              { label: 'EAU ROUGE', bg: '#991b1b', fg: '#ffffff', ac: '#facc15', sub: 'LEGENDARY CIRCUIT' },
              { label: 'CHRONO LAB', bg: '#0b1018', fg: '#f8fafc', ac: '#10b981', sub: 'OFFICIAL TIMEKEEPER' },
              { label: 'VELOCE ENERGY', bg: '#0c1e3e', fg: '#ffffff', ac: '#38bdf8', sub: 'GLOBAL PARTNER' },
              { label: 'APEX CORSA', bg: '#0f172a', fg: '#ffffff', ac: '#e10600', sub: 'GRAND PRIX SERIES' },
            ]
          : isInterlagos
            ? [
                { label: 'SÃO PAULO GP', bg: '#012169', fg: '#fedd00', ac: '#009739', sub: 'AUTÓDROMO JOSÉ CARLOS PACE' },
                { label: 'CORSA P ZERO', bg: '#0b0f17', fg: '#facc15', ac: '#facc15', sub: 'OFFICIAL TIRE SUPPLIER' },
                { label: 'INTERLAGOS', bg: '#009739', fg: '#fedd00', ac: '#ffffff', sub: 'GRANDE PRÊMIO DO BRASIL' },
                { label: 'PORTO AERO', bg: '#0c1e3e', fg: '#ffffff', ac: '#38bdf8', sub: 'OFFICIAL AIRLINE' },
                { label: 'BRASIL 0.0', bg: '#064e3b', fg: '#ecfdf5', ac: '#fedd00', sub: 'RACE RESPONSIBLY' },
                { label: 'VELOCE ENERGY', bg: '#1e3a8a', fg: '#ffffff', ac: '#fedd00', sub: 'GLOBAL PARTNER' },
                { label: 'CHRONO LAB', bg: '#0f172a', fg: '#f8fafc', ac: '#10b981', sub: 'OFFICIAL TIMEKEEPER' },
                { label: 'APEX CORSA', bg: '#0f172a', fg: '#ffffff', ac: '#e10600', sub: 'GRAND PRIX SERIES' },
              ]
            : isMontreal
              ? [
                  { label: 'CANADIAN GP', bg: '#991b1b', fg: '#ffffff', ac: '#f8fafc', sub: 'CIRCUIT GILLES-VILLENEUVE' },
                  { label: 'CORSA P ZERO', bg: '#0b0f17', fg: '#facc15', ac: '#d91f26', sub: 'OFFICIAL TIRE SUPPLIER' },
                  { label: 'AIR CANADA', bg: '#0f172a', fg: '#ffffff', ac: '#d91f26', sub: 'OFFICIAL AIRLINE' },
                  { label: 'HEINEKEN 0.0', bg: '#064e3b', fg: '#ecfdf5', ac: '#d91f26', sub: 'RACE RESPONSIBLY' },
                  { label: 'BELL CANADA', bg: '#1d4ed8', fg: '#ffffff', ac: '#f8fafc', sub: 'TITLE PARTNER' },
                  { label: 'ARAMCO · F1', bg: '#0c1e3e', fg: '#ffffff', ac: '#00a896', sub: 'GLOBAL PARTNER' },
                  { label: 'DHL', bg: '#facc15', fg: '#b91c1c', ac: '#b91c1c', sub: 'OFFICIAL LOGISTICS' },
                  { label: 'QUÉBEC · MTL', bg: '#f8fafc', fg: '#0f172a', ac: '#d91f26', sub: 'ÎLE NOTRE-DAME' },
                ]
              : isMugello
                ? [
                    { label: 'MUGELLO CIRCUIT', bg: '#991b1b', fg: '#ffffff', ac: '#008c45', sub: 'TOSCANA · ITALIA' },
                    { label: 'SCUDERIA ROSSA', bg: '#b91c1c', fg: '#ffffff', ac: '#facc15', sub: '1000 GP CELEBRATION' },
                    { label: 'CORSA P ZERO', bg: '#0b0f17', fg: '#facc15', ac: '#cd212a', sub: 'OFFICIAL TIRE SUPPLIER' },
                    { label: 'BREMBO RACING', bg: '#7f1d1d', fg: '#ffffff', ac: '#f8fafc', sub: 'OFFICIAL BRAKING SYSTEM' },
                    { label: 'ROLEX CHRONO', bg: '#064e3b', fg: '#fef3c7', ac: '#f59e0b', sub: 'OFFICIAL TIMEKEEPER' },
                    { label: 'REGIONE TOSCANA', bg: '#f8fafc', fg: '#0f172a', ac: '#cd212a', sub: 'SCARPERIA · FIRENZE' },
                    { label: 'VELOCE ENERGY', bg: '#0c1e3e', fg: '#ffffff', ac: '#38bdf8', sub: 'GLOBAL PARTNER' },
                    { label: 'ARRABBIATA 1 · 2', bg: '#008c45', fg: '#ffffff', ac: '#cd212a', sub: 'AUTODROMO DEL MUGELLO' },
                  ]
                : isNurburgring
                  ? [
                      { label: 'NÜRBURGRING', bg: '#0f172a', fg: '#ffffff', ac: '#dc2626', sub: 'EIFEL · GERMANY' },
                      { label: 'GRÜNE HÖLLE', bg: '#064e3b', fg: '#ecfdf5', ac: '#facc15', sub: 'THE GREEN HELL' },
                      { label: 'ADAC · 24H', bg: '#111827', fg: '#facc15', ac: '#facc15', sub: 'NÜRBURGRING ENDURANCE' },
                      { label: 'BILSTEIN', bg: '#0c2340', fg: '#facc15', ac: '#38bdf8', sub: 'SUSPENSION PARTNER' },
                      { label: 'CORSA P ZERO', bg: '#0b0f17', fg: '#facc15', ac: '#dc2626', sub: 'OFFICIAL TIRE SUPPLIER' },
                      { label: 'BITBURGER 0.0', bg: '#7f1d1d', fg: '#ffffff', ac: '#facc15', sub: 'EIFEL PARTNER' },
                      { label: 'YOKOHAMA', bg: '#1e293b', fg: '#f8fafc', ac: '#dc2626', sub: 'TRACK PARTNER' },
                      { label: 'ROLEX CHRONO', bg: '#064e3b', fg: '#fef3c7', ac: '#f59e0b', sub: 'OFFICIAL TIMEKEEPER' },
                    ]
                  : [
                      { label: 'APEX CORSA', bg: '#0f172a', fg: '#ffffff', ac: '#e10600', sub: 'GRAND PRIX' },
                      { label: 'CORSA TIRE', bg: '#facc15', fg: '#111827', ac: '#111827', sub: 'P ZERO COMPOUND' },
                      { label: 'VELOCE AERO', bg: '#1e3a8a', fg: '#ffffff', ac: '#38bdf8', sub: 'WIND TUNNEL LAB' },
                      { label: 'CHRONO LAB', bg: '#064e3b', fg: '#ecfdf5', ac: '#10b981', sub: 'PRECISION TIMING' },
                    ];
  const sponsorMats = sponsors.map((sp) =>
    trackD(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: trackD(createSponsorBoardTexture(sp.label, sp.bg, sp.fg, sp.ac, maxAniso, sp.sub)),
        roughness: 0.36,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    )
  );
  const denseSponsors =
    isMonaco || isSilverstone || isSuzuka || isSpa || isInterlagos || isMontreal || isMugello || isNurburgring;
  const spanSteps = denseSponsors ? 5 : 4;
  const stride = isNurburgringLong ? 26 : denseSponsors ? 10 : 24;
  for (let i = 0; i < samples.length; i += stride) {
    const matIdx = Math.floor(i / stride) % sponsorMats.length;
    if (denseSponsors) {
      for (const sd of [-1, 1] as const) {
        const geo = trackD(
          buildCurvedSponsorGeometry(track, i, spanSteps, sd, wallDist - 0.16, 0.14, 1.32)
        );
        const bMesh = new THREE.Mesh(geo, sponsorMats[(matIdx + (sd > 0 ? 0 : 3)) % sponsorMats.length]);
        group.add(bMesh);
      }
    } else {
      const side: 1 | -1 = i % 48 === 0 ? 1 : -1;
      const geo = trackD(
        buildCurvedSponsorGeometry(track, i, spanSteps, side, wallDist - 0.16, 0.14, 1.32)
      );
      const bMesh = new THREE.Mesh(geo, sponsorMats[matIdx]);
      group.add(bMesh);
    }
  }

  // 13. Biome Instanced Scenery
  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();

  const isInsideBuildingFootprint = (x: number, z: number, pad = 2.0) => {
    for (const fp of buildingFootprints) {
      const dx = x - fp.x;
      const dz = z - fp.z;
      const c = Math.cos(-fp.rot);
      const s = Math.sin(-fp.rot);
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;
      if (Math.abs(lx) < fp.rx + pad && Math.abs(lz) < fp.rz + pad) return true;
    }
    return false;
  };

  const isTooCloseToTrack = (x: number, z: number, minClearance: number) => {
    const cSq = minClearance * minClearance;
    for (let k = 0; k < samples.length; k += 4) {
      const dx = x - samples[k].x;
      const dz = z - samples[k].z;
      if (dx * dx + dz * dz < cSq) return true;
    }
    return false;
  };

  // 12b. Braking distance marker boards (150 / 100 / 50m) approaching heavy corners
  const brakeLabels = ['150', '100', '50'] as const;
  const brakeMats = brakeLabels.map((lbl) =>
    trackD(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: trackD(createSponsorBoardTexture(lbl, '#0f172a', '#ffffff', '#facc15', maxAniso)),
        roughness: 0.45,
      })
    )
  );
  const brakeBoardGeo = trackD(new THREE.BoxGeometry(0.18, 0.92, 1.45));
  const brakePostGeo = trackD(new THREE.CylinderGeometry(0.05, 0.05, 1.65, 6));
  const placedBrakeTs: number[] = [];
  for (let i = 10; i < samples.length - 12; i += 5) {
    const curv = Math.abs(samples[i].curvature);
    const prevCurv = Math.abs(samples[i - 8].curvature);
    if (curv > 0.032 && prevCurv < 0.015) {
      const tApex = samples[i].t;
      if (placedBrakeTs.some((pt) => Math.abs(pt - tApex) < 0.14)) continue;
      placedBrakeTs.push(tApex);
      const side = samples[i].curvature >= 0 ? -1 : 1; // outside barrier of the approaching corner
      brakeLabels.forEach((_, idx) => {
        const distBack = (3 - idx) * 28;
        const backSteps = Math.round((distBack / track.totalLength) * samples.length);
        const bi = (i - backSteps + samples.length) % samples.length;
        const bs = samples[bi];
        const bg = new THREE.Group();
        bg.position.set(bs.x + bs.rx * side * (halfW + 2.3), bs.y, bs.z + bs.rz * side * (halfW + 2.3));
        bg.rotation.y = bs.heading;
        const post = new THREE.Mesh(brakePostGeo, steelMat);
        post.position.set(0, 0.82, 0);
        const sign = new THREE.Mesh(brakeBoardGeo, brakeMats[idx]);
        sign.position.set(0, 1.55, 0);
        bg.add(post, sign);
        group.add(bg);
      });
    }
  }

  // 12c. Corner Tire Barrier Stacks & Orange Apex Bollards (batched into 3 InstancedMeshes!)
  const tireStackGeo = trackD(new THREE.CylinderGeometry(0.55, 0.55, 1.05, 8));
  const tireRedMat = trackD(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.85 }));
  const tireWhiteMat = trackD(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.85 }));
  const bollardGeo = trackD(new THREE.CylinderGeometry(0.11, 0.14, 0.72, 6));
  const bollardMat = trackD(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 }));
  const bollardPts: Array<[number, number, number]> = [];
  const redTirePts: Array<[number, number, number]> = [];
  const whiteTirePts: Array<[number, number, number]> = [];
  for (let i = 10; i < samples.length - 12; i += 4) {
    const curv = samples[i].curvature;
    const absCurv = Math.abs(curv);
    if (absCurv > 0.032) {
      const sApex = samples[i];
      const inSide = curv >= 0 ? 1 : -1;
      bollardPts.push([
        sApex.x + sApex.rx * inSide * (halfW + 0.85),
        sApex.y + 0.36,
        sApex.z + sApex.rz * inSide * (halfW + 0.85),
      ]);
      if (i % 8 === 0) {
        const outSide = -inSide;
        for (let tRow = 0; tRow < 3; tRow++) {
          const offDist = wallDist - 0.55;
          const pt: [number, number, number] = [
            sApex.x + sApex.rx * outSide * offDist + Math.sin(sApex.heading) * (tRow - 1) * 1.18,
            sApex.y + 0.52,
            sApex.z + sApex.rz * outSide * offDist + Math.cos(sApex.heading) * (tRow - 1) * 1.18,
          ];
          if ((tRow + i) % 2 === 0) redTirePts.push(pt);
          else whiteTirePts.push(pt);
        }
      }
    }
  }
  const addPointInstances = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    pts: Array<[number, number, number]>
  ) => {
    if (pts.length === 0) return;
    const inst = new THREE.InstancedMesh(geo, mat, pts.length);
    const d = new THREE.Object3D();
    for (let i = 0; i < pts.length; i++) {
      d.position.set(pts[i][0], pts[i][1], pts[i][2]);
      d.updateMatrix();
      inst.setMatrixAt(i, d.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    group.add(inst);
  };
  addPointInstances(bollardGeo, bollardMat, bollardPts);
  addPointInstances(tireStackGeo, tireRedMat, redTirePts);
  addPointInstances(tireStackGeo, tireWhiteMat, whiteTirePts);

  if (isMonaco) {
    buildMonacoEnvironment({
      track,
      group,
      wallDist,
      maxAniso,
      weather,
      isNight,
      receiveShadow,
      trackD,
      isTooCloseToTrack,
      isInsideBuildingFootprint,
      rand,
    });
  } else {
    if (isSilverstone) {
      buildSilverstoneEnvironment({
        track,
        group,
        wallDist,
        maxAniso,
        weather,
        isNight,
        receiveShadow,
        pitPlacement: pitPl,
        trackD,
        isTooCloseToTrack,
        isInsideBuildingFootprint,
        rand,
      });
    } else if (isSuzuka) {
      buildSuzukaEnvironment({
        track,
        group,
        wallDist,
        maxAniso,
        weather,
        isNight,
        receiveShadow,
        pitPlacement: pitPl,
        trackD,
        isTooCloseToTrack,
        isInsideBuildingFootprint,
        rand,
      });
    } else if (isSpa) {
      buildSpaEnvironment({
        track,
        group,
        wallDist,
        maxAniso,
        weather,
        isNight,
        receiveShadow,
        pitPlacement: pitPl,
        groundY: spaGroundY,
        trackD,
        isTooCloseToTrack,
        isInsideBuildingFootprint,
        rand,
      });
    } else if (isInterlagos) {
      buildInterlagosEnvironment({
        track,
        group,
        wallDist,
        maxAniso,
        weather,
        isNight,
        receiveShadow,
        pitPlacement: pitPl,
        groundY: spaGroundY,
        trackD,
        isTooCloseToTrack,
        isInsideBuildingFootprint,
        rand,
      });
    } else if (isMontreal) {
      buildMontrealEnvironment({
        track,
        group,
        wallDist,
        maxAniso,
        weather,
        isNight,
        receiveShadow,
        pitPlacement: pitPl,
        groundY: spaGroundY,
        trackD,
        isTooCloseToTrack,
        isInsideBuildingFootprint,
        rand,
      });
    } else if (isMonza) {
      buildMonzaEnvironment({
        track,
        group,
        wallDist,
        maxAniso,
        weather,
        isNight,
        receiveShadow,
        pitPlacement: pitPl,
        groundY: spaGroundY,
        trackD,
        isTooCloseToTrack,
        isInsideBuildingFootprint,
        rand,
      });
    } else if (isSingapore) {
      buildSingaporeEnvironment({
        track,
        group,
        wallDist,
        maxAniso,
        weather,
        isNight,
        receiveShadow,
        pitPlacement: pitPl,
        groundY: spaGroundY,
        trackD,
        isTooCloseToTrack,
        isInsideBuildingFootprint,
        rand,
      });
    } else if (isMugello) {
      buildMugelloEnvironment({
        track,
        group,
        wallDist,
        maxAniso,
        weather,
        isNight,
        receiveShadow,
        pitPlacement: pitPl,
        groundY: spaGroundY,
        trackD,
        isTooCloseToTrack,
        isInsideBuildingFootprint,
        rand,
      });
    } else if (isNurburgring) {
      buildNurburgringEnvironment({
        circuitId: circuit.id,
        track,
        group,
        wallDist,
        maxAniso,
        weather,
        isNight,
        receiveShadow,
        pitPlacement: pitPl,
        groundY: spaGroundY,
        trackD,
        isTooCloseToTrack,
        isInsideBuildingFootprint,
        rand,
      });
    }
    // Rich multi-part forest & park trees with bark-textured flared trunks, forking limbs, organic stippled crowns & feathered shadows
    const isConifer = biome.scenery === 'forest';
    const treeCount = isSingapore ? 110 : isNurburgringLong ? 220 : isConifer ? 560 : biome.scenery === 'park' ? 440 : 360;
    const isInsideSilverstoneAirfield = (x: number, z: number) =>
      isSilverstone &&
      ((x > 42 && x < 246 && z > -108 && z < 152) || // Main WWII X-runway infield & Lakeside pond
        (x > -108 && x < 92 && z > -226 && z < -118) || // Fanzone, Ferris Wheel & West Lake
        (x > -135 && x < 60 && z > -388 && z < -280) || // National northern runway strip
        (x > -90 && x < -35 && z > 20 && z < 98) || // Hotel footprint
        (x > 300 && x < 395 && z > -85 && z < 190)); // Woodlands campsites
    const isInsideSuzukaLandmark = (x: number, z: number) =>
      isSuzuka &&
      (Math.hypot(x + 74, z - 198) < 52 || // Motopia Ferris wheel & coaster
        Math.hypot(x + 48, z + 38) < 18 || // Torii gate plaza
        (x > -96 && x < -32 && z > 102 && z < 158)); // Fanzone vendor pavilions
    const isInsideInterlagosLake = (x: number, z: number) =>
      isInterlagos &&
      (Math.hypot((x + 66) / 56, (z - 96) / 32) < 1.0 ||
        Math.hypot((x - 38) / 48, (z - 92) / 28) < 1.0);
    const isInsideSingaporeBay = (x: number, z: number) => isSingapore && x > 86;

    const barkTex = trackD(createBarkTexture(maxAniso, isConifer ? '#463326' : '#584130'));
    const trunkMat = trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, map: barkTex, roughness: 0.94 }));
    const foliageTex = trackD(createFoliageTexture(maxAniso, isConifer));
    const crownMat = trackD(
      new THREE.MeshStandardMaterial({ color: 0xffffff, map: foliageTex, roughness: 0.88, metalness: 0.0 })
    );

    // Build detailed multi-part trunk (+ roots + main limbs for broadleaf oaks/parks)
    const trunkParts: THREE.BufferGeometry[] = [];
    const mainTrunk = new THREE.CylinderGeometry(isConifer ? 0.24 : 0.38, isConifer ? 0.68 : 0.72, isConifer ? 9.6 : 5.8, 8);
    mainTrunk.translate(0, isConifer ? 4.8 : 2.9, 0);
    trunkParts.push(mainTrunk);
    // 3 flared buttress roots grounding the tree firmly into terrain
    for (let r = 0; r < 3; r++) {
      const ang = (r / 3) * Math.PI * 2 + 0.35;
      const root = new THREE.ConeGeometry(0.45, 2.2, 6);
      root.rotateZ(0.46);
      root.rotateY(ang);
      root.translate(Math.cos(ang) * 0.42, 0.75, -Math.sin(ang) * 0.42);
      trunkParts.push(root);
    }
    if (!isConifer) {
      // 4 angled main limbs spreading upward into the broadleaf canopy
      for (let b = 0; b < 4; b++) {
        const ang = (b / 4) * Math.PI * 2 + 0.5;
        const branch = new THREE.CylinderGeometry(0.11, 0.24, 3.2, 6);
        branch.translate(0, 1.4, 0);
        branch.rotateZ(0.55 + (b % 2) * 0.14);
        branch.rotateY(ang);
        branch.translate(0, 4.4 + (b % 2) * 0.55, 0);
        trunkParts.push(branch);
      }
    }
    const trunkGeo = trackD(mergeNormalized(trunkParts));

    // Multi-tier sculpted canopies: shaded inner/lower clusters (crownsA) + sunlit upper/outer clusters (crownsB)
    const crownLowerGeo = trackD(
      isConifer
        ? mergeNormalized([
            makeScallopedCone(4.9, 6.2, 11, 5.4, 1.2),
            makeScallopedCone(4.1, 5.8, 10, 8.2, 2.7),
          ])
        : mergeNormalized([
            makeOrganicLobe(2.55, 1.12, 0.88, 1.08, 0, 6.2, 0, 0.6),
            makeOrganicLobe(2.15, 1.15, 0.82, 1.05, 1.95, 6.45, 0.85, 1.9),
            makeOrganicLobe(2.2, 1.08, 0.84, 1.12, -1.85, 6.3, 1.15, 3.1),
            makeOrganicLobe(2.05, 1.1, 0.8, 1.08, -0.35, 6.55, -1.95, 4.4),
          ])
    );

    const crownTopGeo = trackD(
      isConifer
        ? mergeNormalized([
            makeScallopedCone(3.15, 5.2, 10, 10.9, 4.1),
            makeScallopedCone(1.95, 4.8, 9, 13.5, 5.9),
          ])
        : mergeNormalized([
            makeOrganicLobe(2.35, 1.12, 0.94, 1.08, 0.15, 8.55, -0.1, 5.2),
            makeOrganicLobe(1.85, 1.05, 0.9, 1.05, 1.55, 8.05, -1.25, 6.3),
            makeOrganicLobe(1.9, 1.1, 0.88, 1.04, -1.4, 8.15, -0.85, 7.1),
            makeOrganicLobe(1.65, 1.02, 0.92, 1.02, 0.2, 9.75, 0.4, 8.4),
          ])
    );

    // Soft feathered radial contact shadow texture under every tree
    const shadowTex = trackD(createContactShadowTexture());
    const shadowDiscGeo = trackD(new THREE.PlaneGeometry(11.8, 11.8));
    shadowDiscGeo.rotateX(-Math.PI / 2);
    const shadowDiscMat = trackD(
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.48, depthWrite: false })
    );

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const crownsA = new THREE.InstancedMesh(crownLowerGeo, crownMat, treeCount);
    const crownsB = new THREE.InstancedMesh(crownTopGeo, crownMat, treeCount);
    const treeShadows = new THREE.InstancedMesh(shadowDiscGeo, shadowDiscMat, treeCount);

    const leafColors =
      biome.scenery === 'park'
        ? [0x356130, 0x3f7337, 0x4b803d, 0x2f572b, 0x567f36, 0x847a32, 0x6b8e3e, 0x9c6e2f]
        : isConifer
          ? [0x224a2d, 0x285634, 0x31663c, 0x1d3f27, 0x3b6333, 0x5f6b2e]
          : [0x3b6630, 0x497837, 0x345c2c, 0x56823e, 0x62893f, 0x7c7430];

    const sunbeamSpots: Array<{ x: number; y: number; z: number; h: number }> = [];
    let placed = 0;
    for (let attempt = 0; attempt < treeCount * 3 && placed < treeCount; attempt++) {
      const s = samples[Math.floor(rand() * samples.length)];
      const side = rand() > 0.5 ? 1 : -1;
      const bandRoll = rand();
      // Cluster denser tree walls right along the perimeter with deeper forest behind
      const dist = isSingapore
        ? wallDist + 16 + rand() * 88
        : bandRoll < 0.48
          ? wallDist + 11.5 + rand() * 34
          : wallDist + 38 + rand() * 110;
      const tx = s.x + s.rx * side * dist;
      const tz = s.z + s.rz * side * dist;
      if (isTooCloseToTrack(tx, tz, wallDist + 10.5)) continue;
      if (isInsideBuildingFootprint(tx, tz, 4.2)) continue;
      if (
        isInsideSilverstoneAirfield(tx, tz) ||
        isInsideSuzukaLandmark(tx, tz) ||
        isInsideInterlagosLake(tx, tz) ||
        isInsideSingaporeBay(tx, tz) ||
        (isMontreal && isInsideMontrealWater(tx, tz))
      ) continue;

      const scale = 0.78 + rand() * 0.68;
      const hStretch = biome.scenery === 'park' ? 0.96 + rand() * 0.46 : 0.9 + rand() * 0.36;
      const sy = s.y - 0.4;
      dummy.position.set(tx, sy, tz);
      dummy.rotation.set((rand() - 0.5) * 0.05, rand() * Math.PI * 2, (rand() - 0.5) * 0.05);
      dummy.scale.set(scale, scale * hStretch, scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(placed, dummy.matrix);
      crownsA.setMatrixAt(placed, dummy.matrix);
      crownsB.setMatrixAt(placed, dummy.matrix);

      dummy.position.set(tx, sy + 0.09, tz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(scale * (isConifer ? 0.96 : 1.12), 1, scale * (isConifer ? 0.96 : 1.12));
      dummy.updateMatrix();
      treeShadows.setMatrixAt(placed, dummy.matrix);

      colorTmp.setHex(leafColors[Math.floor(rand() * leafColors.length)]);
      crownsA.setColorAt(placed, colorTmp);
      // Warmer sunlit lift on upper crown clusters for rich volumetric shading
      colorTmp.offsetHSL(0.015, 0.05, 0.12);
      crownsB.setColorAt(placed, colorTmp);
      if (sunbeamSpots.length < 22 && dist < wallDist + 32 && rand() < 0.25) {
        sunbeamSpots.push({ x: (tx + s.x) * 0.5, y: s.y, z: (tz + s.z) * 0.5, h: s.heading });
      }
      placed++;
    }
    trunks.count = placed;
    crownsA.count = placed;
    crownsB.count = placed;
    treeShadows.count = placed;
    trunks.instanceMatrix.needsUpdate = true;
    crownsA.instanceMatrix.needsUpdate = true;
    crownsB.instanceMatrix.needsUpdate = true;
    treeShadows.instanceMatrix.needsUpdate = true;
    if (crownsA.instanceColor) crownsA.instanceColor.needsUpdate = true;
    if (crownsB.instanceColor) crownsB.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    crownsA.computeBoundingSphere();
    crownsB.computeBoundingSphere();
    treeShadows.computeBoundingSphere();
    group.add(treeShadows, trunks, crownsA, crownsB);

    // Volumetric golden sunbeam god-ray shafts slicing through tree canopies
    if (!isNight && weather !== 'wet' && weather !== 'overcast' && sunbeamSpots.length > 0) {
      const sunbeamTex = trackD(createSunbeamTexture());
      const beamGeo = trackD(new THREE.PlaneGeometry(14, 34));
      const beamMat = trackD(
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(activeSunColor).lerp(new THREE.Color('#ffd38a'), 0.45),
          map: sunbeamTex,
          transparent: true,
          opacity: isGoldenHour ? 0.22 : 0.14,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      const beamMesh = new THREE.InstancedMesh(beamGeo, beamMat, sunbeamSpots.length);
      const sunDir = new THREE.Vector3(...activeSunPos).normalize();
      const upVec = new THREE.Vector3(0, 1, 0);
      const rayAxis = sunDir.clone().lerp(upVec, 0.28).normalize();
      const qAlign = new THREE.Quaternion().setFromUnitVectors(upVec, rayAxis);
      for (let bi = 0; bi < sunbeamSpots.length; bi++) {
        const sp = sunbeamSpots[bi];
        dummy.position.set(sp.x, sp.y + 11.5, sp.z);
        dummy.quaternion.copy(qAlign);
        dummy.rotateY(sp.h + (bi % 3) * 0.45);
        const wScale = 0.85 + (bi % 4) * 0.22;
        dummy.scale.set(wScale, 0.95 + (bi % 3) * 0.16, 1);
        dummy.updateMatrix();
        beamMesh.setMatrixAt(bi, dummy.matrix);
      }
      beamMesh.computeBoundingSphere();
      group.add(beamMesh);
    }

    // Multi-lobe sculpted organic shrubbery clusters lining the outer track perimeter
    const bushCount = biome.scenery === 'airfield' ? 75 : 145;
    const bushGeo = trackD(
      mergeNormalized([
        makeOrganicLobe(1.45, 1.35, 0.72, 1.15, 0, 0.72, 0, 1.3),
        makeOrganicLobe(1.12, 1.2, 0.68, 1.05, 1.15, 0.56, 0.45, 2.8),
        makeOrganicLobe(1.05, 1.18, 0.66, 1.08, -1.08, 0.58, -0.35, 4.1),
      ])
    );
    const bushes = new THREE.InstancedMesh(bushGeo, crownMat, bushCount);
    let bp = 0;
    for (let attempt = 0; attempt < bushCount * 4 && bp < bushCount; attempt++) {
      const s = samples[Math.floor(rand() * samples.length)];
      const side = rand() > 0.5 ? 1 : -1;
      const dist = wallDist + 3.2 + rand() * 24;
      const bx = s.x + s.rx * side * dist;
      const bz = s.z + s.rz * side * dist;
      if (isTooCloseToTrack(bx, bz, wallDist + 2.2)) continue;
      if (isInsideBuildingFootprint(bx, bz, 2.5)) continue;
      if (
        isInsideSilverstoneAirfield(bx, bz) ||
        isInsideSuzukaLandmark(bx, bz) ||
        isInsideInterlagosLake(bx, bz) ||
        (isMontreal && isInsideMontrealWater(bx, bz))
      ) continue;
      dummy.position.set(bx, s.y - 0.35, bz);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.setScalar(0.65 + rand() * 0.85);
      dummy.updateMatrix();
      bushes.setMatrixAt(bp, dummy.matrix);
      colorTmp.setHex(leafColors[Math.floor(rand() * leafColors.length)]);
      colorTmp.offsetHSL(0.01, 0.05, -0.02);
      bushes.setColorAt(bp, colorTmp);
      bp++;
    }
    bushes.count = bp;
    bushes.instanceMatrix.needsUpdate = true;
    if (bushes.instanceColor) bushes.instanceColor.needsUpdate = true;
    bushes.computeBoundingSphere();
    group.add(bushes);
  }

  // 14. Smooth Layered Distant Rolling Hills / Mountain Ring blending into horizon fog
  const hillGeo = trackD(new THREE.SphereGeometry(240, 14, 10));
  hillGeo.scale(1.65, 0.32, 1.15);
  const hillMat = trackD(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(biome.groundAccent).lerp(new THREE.Color(biome.groundColor), 0.35),
      roughness: 0.96,
      metalness: 0,
    })
  );
  const hills = new THREE.InstancedMesh(hillGeo, hillMat, 18);
  let hp = 0;
  const bMidX = (track.bounds.minX + track.bounds.maxX) * 0.5;
  const bMidZ = (track.bounds.minZ + track.bounds.maxZ) * 0.5;
  const bHalfSpan = Math.max(track.bounds.maxX - track.bounds.minX, track.bounds.maxZ - track.bounds.minZ) * 0.5;
  const baseHillRad = Math.max(isMonaco ? 820 : 740, bHalfSpan + 590);
  for (let i = 0; i < 18; i++) {
    const ang = (i / 18) * Math.PI * 2;
    // Keep Monaco's southern & eastern Mediterranean sea horizon wide open!
    if (isMonaco && Math.cos(ang) > 0.15 && Math.sin(ang) > -0.25) continue;
    const rad = baseHillRad + (i % 3) * 140;
    const hx = bMidX + Math.cos(ang) * rad;
    const hz = bMidZ + Math.sin(ang) * rad;
    dummy.position.set(hx, isMonaco ? 8 : -14, hz);
    dummy.rotation.set(0, ang + 0.5, 0);
    dummy.scale.set(1.1 + (i % 3) * 0.35, (isMonaco ? 1.05 : 0.75) + (i % 4) * 0.28, 1.0 + (i % 2) * 0.3);
    dummy.updateMatrix();
    hills.setMatrixAt(hp++, dummy.matrix);
  }
  hills.count = hp;
  hills.instanceMatrix.needsUpdate = true;
  hills.computeBoundingSphere();
  group.add(hills);

  return {
    group,
    startLightMats,
    roadMat,
    skyUniforms: skyMat.uniforms as BuiltTrackScene['skyUniforms'],
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
