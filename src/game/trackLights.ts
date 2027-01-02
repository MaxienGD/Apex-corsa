import type { TrackSample } from './trackMath';
import type { TimeOfDay, WeatherMode } from './types';

export interface TrackLightProfile {
  /** 0 = unlit daytime fixtures, 1 = full stadium night floodlights */
  lightsOn: number;
  lampColorHex: number;
  accentHex: number;
  poolColorHex: number;
  coneOpacity: number;
  poolOpacity: number;
  /** Per-tower roaming PointLight intensity */
  dynamicLightIntensity: number;
  dynamicLightDistance: number;
  /** Base contrast multiplier for directional & floodlight car shadows */
  shadowStrength: number;
  barrierNeonOpacity: number;
}

export interface TrackLightFixture {
  index: number;
  x: number;
  y: number;
  z: number;
  heading: number;
  rx: number;
  rz: number;
  /** -1 = left side of track, +1 = right side of track */
  side: -1 | 1;
  /** Base of the concrete plinth / mast */
  baseX: number;
  baseY: number;
  baseZ: number;
  /** World position of the overhanging luminaire LED bank */
  lampX: number;
  lampY: number;
  lampZ: number;
  /** World position where the floodlight beam hits the tarmac */
  poolX: number;
  poolY: number;
  poolZ: number;
  isStartGrid: boolean;
}

export interface ReactiveCarShadow {
  /** Local car-space offset (right/left X, forward/back Z) relative to car root */
  offsetX: number;
  offsetZ: number;
  /** Local scale multipliers relative to the base shadow plane */
  scaleX: number;
  scaleZ: number;
  /** Local yaw rotation (around Y before X=-90°) aligning elongated shadow with light ray */
  yaw: number;
  opacity: number;
  /** Secondary opposing floodlight penumbra shadow (active near overlapping track lights) */
  secondaryActive: boolean;
  secondaryOffsetX: number;
  secondaryOffsetZ: number;
  secondaryScaleX: number;
  secondaryScaleZ: number;
  secondaryYaw: number;
  secondaryOpacity: number;
  /** 0..1 proximity boost when passing directly beneath an overhead track floodlight */
  overheadFlash: number;
}

export interface TrackLightProfileInput {
  timeOfDay: TimeOfDay;
  isNight: boolean;
  weather: WeatherMode;
  wetness?: number;
  cloudCover?: number;
  neonTheme?: string;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function resolveAccentHex(neonTheme?: string): number {
  switch (neonTheme) {
    case 'vegas':
      return 0xf472b6;
    case 'abudhabi':
      return 0x00e5ff;
    case 'singapore':
      return 0x38bdf8;
    case 'desert':
      return 0xfbbf24;
    default:
      return 0x38bdf8;
  }
}

/**
 * Determines track floodlight brightness, beam cones, tarmac pools, and dynamic
 * point-light intensity for the current time of day and weather conditions.
 */
export function computeTrackLightProfile(input: TrackLightProfileInput): TrackLightProfile {
  const wetness = clamp01(input.wetness ?? (input.weather === 'wet' ? 1 : 0));
  const cloudCover = clamp01(input.cloudCover ?? (input.weather === 'overcast' ? 0.85 : input.weather === 'wet' ? 1 : 0.14));
  const accentHex = resolveAccentHex(input.neonTheme);

  let baseLights = 0;
  let lampColorHex = 0xf8fbff;
  let poolColorHex = 0xfff5e0;
  let shadowStrength = 0.84;

  if (input.isNight || input.timeOfDay === 'night') {
    baseLights = 1.0;
    lampColorHex = 0xf4f9ff;
    poolColorHex = 0xeaf4ff;
    shadowStrength = 0.94;
  } else if (input.timeOfDay === 'sunset') {
    baseLights = 0.78;
    lampColorHex = 0xfff0d1;
    poolColorHex = 0xffdfa8;
    shadowStrength = 0.88;
  } else if (input.timeOfDay === 'sunrise') {
    baseLights = 0.56;
    lampColorHex = 0xffeacc;
    poolColorHex = 0xffdfb8;
    shadowStrength = 0.82;
  } else if (input.timeOfDay === 'evening') {
    baseLights = 0.5;
    lampColorHex = 0xfff5e6;
    poolColorHex = 0xffeccc;
    shadowStrength = 0.78;
  } else {
    // Morning daylight: fixtures stay physically present, switching on automatically in rain/overcast
    baseLights = 0.0;
    lampColorHex = 0xf8fbff;
    poolColorHex = 0xfff6e5;
    shadowStrength = 0.74;
  }

  const weatherBoost = input.isNight
    ? 0
    : Math.max(wetness * 0.62, input.weather === 'overcast' ? 0.42 : Math.max(0, cloudCover - 0.35) * 0.55);

  const lightsOn = clamp01(baseLights + weatherBoost);
  const dynamicLightIntensity = lightsOn > 0.02
    ? input.isNight
      ? 42 + wetness * 10
      : 10 + lightsOn * 28
    : 0;

  return {
    lightsOn,
    lampColorHex,
    accentHex,
    poolColorHex,
    coneOpacity: lightsOn > 0.02 ? (input.isNight ? 0.16 : 0.05 + lightsOn * 0.08) : 0,
    poolOpacity: lightsOn > 0.02 ? (input.isNight ? 0.38 : 0.07 + lightsOn * 0.22) : 0,
    dynamicLightIntensity,
    dynamicLightDistance: input.isNight ? 80 : 64,
    shadowStrength: clamp01(shadowStrength - (input.weather === 'overcast' ? 0.1 : 0) - wetness * 0.05),
    barrierNeonOpacity: input.isNight ? 0.95 : lightsOn > 0.55 ? 0.55 : 0,
  };
}

/**
 * Generates evenly spaced cantilevered F1 track floodlight fixtures along a circuit spline.
 * Always places bases outside the runoff boundary so towers never obstruct the track.
 */
export function computeTrackLightFixtures(
  samples: ReadonlyArray<TrackSample>,
  trackWidth: number,
  runoffWidth: number,
  maxFixtures = 34
): TrackLightFixture[] {
  const n = samples.length;
  if (n === 0) return [];

  const targetCount = Math.max(12, Math.min(maxFixtures, Math.floor(n / 10)));
  const step = Math.max(1, Math.floor(n / targetCount));
  const halfTrack = trackWidth * 0.5;
  const baseDist = halfTrack + Math.max(2.6, runoffWidth) + 0.65;
  const armReach = Math.max(3.6, runoffWidth + 1.8);
  const towerHeight = 11.4;

  const fixtures: TrackLightFixture[] = [];
  let idx = 0;

  for (let i = 0; i < n && fixtures.length < maxFixtures; i += step) {
    const s = samples[i];
    const isStartGrid = idx === 0 || idx === 1;
    // Start/finish straight gets paired left+right towers; remainder alternates smoothly
    const sides: ReadonlyArray<-1 | 1> = idx === 0 ? [-1, 1] : [idx % 2 === 0 ? 1 : -1];

    for (const side of sides) {
      const baseX = s.x + s.rx * baseDist * side;
      const baseZ = s.z + s.rz * baseDist * side;
      const lampX = baseX - s.rx * armReach * side;
      const lampZ = baseZ - s.rz * armReach * side;
      const lampY = s.y + towerHeight;

      const poolX = s.x + s.rx * (halfTrack * 0.22 * side);
      const poolZ = s.z + s.rz * (halfTrack * 0.22 * side);

      fixtures.push({
        index: fixtures.length,
        x: s.x,
        y: s.y,
        z: s.z,
        heading: s.heading,
        rx: s.rx,
        rz: s.rz,
        side,
        baseX,
        baseY: s.y,
        baseZ,
        lampX,
        lampY,
        lampZ,
        poolX,
        poolY: s.y + 0.04,
        poolZ,
        isStartGrid,
      });
      if (fixtures.length >= maxFixtures) break;
    }
    idx += 1;
  }

  return fixtures;
}

/**
 * Selects the closest `maxCount` floodlight fixtures to a world position (no heap sort overhead).
 */
export function selectNearestTrackLights(
  fixtures: ReadonlyArray<TrackLightFixture>,
  x: number,
  y: number,
  z: number,
  maxCount = 3
): TrackLightFixture[] {
  if (fixtures.length === 0 || maxCount <= 0) return [];
  const chosen: Array<{ fixture: TrackLightFixture; distSq: number }> = [];

  for (let i = 0; i < fixtures.length; i++) {
    const f = fixtures[i];
    const dx = f.lampX - x;
    const dy = f.lampY - y;
    const dz = f.lampZ - z;
    const distSq = dx * dx + dy * dy + dz * dz;

    if (chosen.length < maxCount) {
      chosen.push({ fixture: f, distSq });
      if (chosen.length === maxCount) {
        chosen.sort((a, b) => a.distSq - b.distSq);
      }
    } else if (distSq < chosen[maxCount - 1].distSq) {
      chosen[maxCount - 1] = { fixture: f, distSq };
      chosen.sort((a, b) => a.distSq - b.distSq);
    }
  }
  if (chosen.length < maxCount) {
    chosen.sort((a, b) => a.distSq - b.distSq);
  }
  return chosen.map((c) => c.fixture);
}

/**
 * Projects a car's grounded shadow away from both the active directional sun/moon
 * and the nearest overhead track floodlights so shadows visibly sweep beneath each tower.
 */
export function computeReactiveCarShadow(
  carX: number,
  carY: number,
  carZ: number,
  carHeading: number,
  sunPos: readonly [number, number, number],
  lightsOn: number,
  shadowStrength: number,
  nearbyLights: ReadonlyArray<TrackLightFixture>
): ReactiveCarShadow {
  const sinH = Math.sin(carHeading);
  const cosH = Math.cos(carHeading);
  // Car local frame: forward = (sinH, 0, cosH), local +X right = (-cosH, 0, sinH)
  const rightX = -cosH;
  const rightZ = sinH;

  // 1. Directional sun/moon shadow offset (pointing away from light source)
  const sx = sunPos[0];
  const sy = Math.max(12, Math.abs(sunPos[1]));
  const sz = sunPos[2];
  const sunHoriz = Math.hypot(sx, sz) || 1;
  const sunElev = Math.atan2(sy, sunHoriz); // low at sunrise/sunset, high at morning/noon
  const sunStretch = Math.max(0.18, Math.min(1.65, 1 / Math.tan(Math.max(0.22, sunElev))));
  const sunWeight = Math.max(0.18, 1 - lightsOn * 0.65);

  const sunShadowWorldX = (-sx / sunHoriz) * sunStretch * 0.62;
  const sunShadowWorldZ = (-sz / sunHoriz) * sunStretch * 0.62;

  // Convert sun shadow vector into car local coordinates
  let localOffX = (sunShadowWorldX * rightX + sunShadowWorldZ * rightZ) * sunWeight;
  let localOffZ = (sunShadowWorldX * sinH + sunShadowWorldZ * cosH) * sunWeight;
  let scaleStretch = 1.0 + sunStretch * 0.14 * sunWeight;
  let dominantOpacity = shadowStrength * (0.48 + 0.3 * sunWeight);
  let overheadFlash = 0;

  let secondaryActive = false;
  let secondaryOffsetX = 0;
  let secondaryOffsetZ = 0;
  let secondaryScaleX = 1.0;
  let secondaryScaleZ = 1.0;
  let secondaryYaw = 0;
  let secondaryOpacity = 0;

  // 2. Blend active overhead track floodlight shadow projection
  if (lightsOn > 0.05 && nearbyLights.length > 0) {
    const l0 = nearbyLights[0];
    const d0x = carX - l0.lampX; // vector pointing from light -> car (shadow direction!)
    const d0y = Math.max(3.0, l0.lampY - carY);
    const d0z = carZ - l0.lampZ;
    const h0 = Math.hypot(d0x, d0z);
    const fullDist0 = Math.hypot(h0, d0y);
    const proximity0 = clamp01(1 - fullDist0 / 78);
    const infl0 = proximity0 * lightsOn;
    overheadFlash = clamp01(1 - h0 / 18) * lightsOn;

    if (infl0 > 0.04) {
      const horizFactor0 = h0 > 0.01 ? Math.min(1.15, h0 / d0y) : 0;
      const w0x = h0 > 0.01 ? (d0x / h0) * horizFactor0 * 0.85 : 0;
      const w0z = h0 > 0.01 ? (d0z / h0) * horizFactor0 * 0.85 : 0;
      const l0OffX = w0x * rightX + w0z * rightZ;
      const l0OffZ = w0x * sinH + w0z * cosH;

      // Smoothly swing primary shadow toward the floodlight's opposite vector
      const blend = clamp01(infl0 * 0.86);
      localOffX = localOffX * (1 - blend) + l0OffX * blend;
      localOffZ = localOffZ * (1 - blend) + l0OffZ * blend;
      // Directly under a tower, shadow compresses tightly & darkens noticeably
      const towerStretch = 1.0 + horizFactor0 * 0.22;
      scaleStretch = scaleStretch * (1 - blend) + towerStretch * blend;
      dominantOpacity = Math.max(dominantOpacity, shadowStrength * (0.58 + infl0 * 0.3));
    }

    // Secondary soft opposing penumbra when passing between two lit gantries
    if (nearbyLights.length >= 2) {
      const l1 = nearbyLights[1];
      const d1x = carX - l1.lampX;
      const d1y = Math.max(3.0, l1.lampY - carY);
      const d1z = carZ - l1.lampZ;
      const h1 = Math.hypot(d1x, d1z);
      const fullDist1 = Math.hypot(h1, d1y);
      const proximity1 = clamp01(1 - fullDist1 / 86);
      const infl1 = proximity1 * lightsOn;
      if (infl1 > 0.1) {
        const horizFactor1 = h1 > 0.01 ? Math.min(1.1, h1 / d1y) : 0;
        const w1x = h1 > 0.01 ? (d1x / h1) * horizFactor1 * 0.78 : 0;
        const w1z = h1 > 0.01 ? (d1z / h1) * horizFactor1 * 0.78 : 0;
        secondaryActive = true;
        secondaryOffsetX = w1x * rightX + w1z * rightZ;
        secondaryOffsetZ = w1x * sinH + w1z * cosH;
        secondaryScaleX = 1.02 + horizFactor1 * 0.12;
        secondaryScaleZ = 1.06 + horizFactor1 * 0.24;
        secondaryYaw = Math.atan2(secondaryOffsetX, secondaryOffsetZ) * 0.22;
        secondaryOpacity = shadowStrength * infl1 * 0.38;
      }
    }
  }

  // Clamp offset so shadow remains physically anchored to the car chassis
  localOffX = Math.max(-0.92, Math.min(0.92, localOffX));
  localOffZ = Math.max(-1.05, Math.min(1.05, localOffZ));

  const yaw = Math.atan2(localOffX, localOffZ) * 0.2;
  const distMag = Math.hypot(localOffX, localOffZ);

  return {
    offsetX: localOffX,
    offsetZ: localOffZ,
    scaleX: 0.96 + distMag * 0.18,
    scaleZ: Math.min(1.42, scaleStretch),
    yaw,
    opacity: clamp01(dominantOpacity),
    secondaryActive,
    secondaryOffsetX: Math.max(-0.95, Math.min(0.95, secondaryOffsetX)),
    secondaryOffsetZ: Math.max(-1.05, Math.min(1.05, secondaryOffsetZ)),
    secondaryScaleX,
    secondaryScaleZ,
    secondaryYaw,
    secondaryOpacity: clamp01(secondaryOpacity),
    overheadFlash,
  };
}
