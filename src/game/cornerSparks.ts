export const GRAVITY_MPS2 = 9.81;

/** Minimum forward speed (m/s) before high-G cornering scrapes front wing floor (~86 km/h). */
export const MIN_CORNER_SPARK_SPEED = 24;

/** Lateral acceleration (in G) where front wing floor titanium sparks begin. */
export const HIGH_G_SPARK_THRESHOLD = 2.15;

/** Lateral G reference where spark shower reaches full intensity. */
export const HIGH_G_SPARK_MAX_REF = 4.6;

/** Local forward offset (m) beneath the gull-wing front wing mainplane (car forward = +Z). */
export const FRONT_WING_FLOOR_FORWARD_M = 2.12;

/** Local forward offset (m) beneath the front floor splitter / plank bib behind the nose. */
export const FRONT_SPLITTER_FORWARD_M = 1.15;

/** Local lateral offset (m) of the loaded outer front wing endplate / footplate edge. */
export const FRONT_WING_OUTER_SIDE_M = 0.78;

/** Local lateral offset (m) of the loaded front splitter edge. */
export const FRONT_SPLITTER_SIDE_M = 0.24;

/** Height above track surface (m) where floor/wing contact sparks originate. */
export const FRONT_WING_SPARK_HEIGHT_M = 0.055;

export interface CornerSparkInput {
  speed: number; // signed forward speed m/s
  angularVel: number; // rad/s (+left, -right in Y-up right-handed coords)
  heading: number; // rad (forward = (+sin(heading), 0, +cos(heading)))
  x: number;
  y: number;
  z: number;
  groundPitch?: number; // rad, negative = uphill nose-up
  groundRoll?: number; // rad
  onKerb?: boolean;
  frontWing?: number; // 1..10 downforce setting
}

export interface CornerSparkOrigin {
  x: number;
  y: number;
  z: number;
  floorY: number;
}

export interface CornerSparkEvaluation {
  active: boolean;
  lateralG: number;
  intensity: number; // 0..1 smooth emission intensity
  emitRatePerSec: number;
  /** -1 = left side (right vector negated), +1 = right side (along right vector) */
  outsideSide: -1 | 1;
  wingOrigin: CornerSparkOrigin;
  splitterOrigin: CornerSparkOrigin;
  emitSplitter: boolean;
  outwardBias: number; // lateral fling speed bias away from under the loaded wing edge
  spread: number;
  upBoost: number;
}

/**
 * Computes instantaneous lateral cornering G-force from speed and yaw rate.
 */
export function computeLateralG(speed: number, angularVel: number): number {
  if (!Number.isFinite(speed) || !Number.isFinite(angularVel)) return 0;
  return Math.abs(speed * angularVel) / GRAVITY_MPS2;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

/**
 * Evaluates whether a car is cornering hard enough under high lateral G-force
 * to emit titanium sparks from beneath the loaded front wing floor & splitter edge.
 */
export function computeFrontWingCornerSparks(input: CornerSparkInput): CornerSparkEvaluation {
  const absSpeed = Math.abs(Number.isFinite(input.speed) ? input.speed : 0);
  const angularVel = Number.isFinite(input.angularVel) ? input.angularVel : 0;
  const heading = Number.isFinite(input.heading) ? input.heading : 0;
  const groundPitch = Number.isFinite(input.groundPitch) ? (input.groundPitch as number) : 0;
  const groundRoll = Number.isFinite(input.groundRoll) ? (input.groundRoll as number) : 0;
  const frontWing = Number.isFinite(input.frontWing) ? (input.frontWing as number) : 5;

  const lateralG = computeLateralG(absSpeed, angularVel);

  const sinH = Math.sin(heading);
  const cosH = Math.cos(heading);
  // Matches physics.ts: forward = (sinH, 0, cosH), right = (-cosH, 0, sinH)
  const rightX = -cosH;
  const rightZ = sinH;

  // Turning right (angularVel < 0) loads the LEFT (outside) front wing edge (-right).
  // Turning left  (angularVel > 0) loads the RIGHT (outside) front wing edge (+right).
  const outsideSide: -1 | 1 = angularVel >= 0 ? 1 : -1;

  // Front aero setup compresses the splitter & front wing slightly closer to asphalt at high load
  const wingLoadFactor = Math.max(0.78, Math.min(1.08, 0.88 + (frontWing - 5) * 0.03));

  const speedFactor = clamp01((absSpeed - MIN_CORNER_SPARK_SPEED) / 34);
  const gFactor = clamp01(
    (lateralG - HIGH_G_SPARK_THRESHOLD) / (HIGH_G_SPARK_MAX_REF - HIGH_G_SPARK_THRESHOLD)
  );

  // Smooth onset curve with modest kerb amplification
  const rawIntensity = gFactor > 0 && absSpeed >= MIN_CORNER_SPARK_SPEED
    ? (0.28 + 0.72 * Math.pow(gFactor, 0.82)) * (0.45 + 0.55 * speedFactor) * wingLoadFactor
    : 0;
  const kerbBonus = input.onKerb && gFactor > 0.1 && absSpeed >= MIN_CORNER_SPARK_SPEED ? 0.22 : 0;
  const intensity = clamp01(rawIntensity + kerbBonus);
  const active = intensity > 0.02;

  const slopeLiftWing = Math.sin(-groundPitch) * FRONT_WING_FLOOR_FORWARD_M;
  const slopeLiftSplitter = Math.sin(-groundPitch) * FRONT_SPLITTER_FORWARD_M;
  const rollLiftWing = Math.sin(groundRoll) * (outsideSide * FRONT_WING_OUTER_SIDE_M);
  const rollLiftSplitter = Math.sin(groundRoll) * (outsideSide * FRONT_SPLITTER_SIDE_M);

  const wingFloorY = input.y + slopeLiftWing + rollLiftWing;
  const wingOrigin: CornerSparkOrigin = {
    x: input.x + sinH * FRONT_WING_FLOOR_FORWARD_M + rightX * (outsideSide * FRONT_WING_OUTER_SIDE_M),
    y: wingFloorY + FRONT_WING_SPARK_HEIGHT_M,
    z: input.z + cosH * FRONT_WING_FLOOR_FORWARD_M + rightZ * (outsideSide * FRONT_WING_OUTER_SIDE_M),
    floorY: wingFloorY,
  };

  const splitterFloorY = input.y + slopeLiftSplitter + rollLiftSplitter;
  const splitterOrigin: CornerSparkOrigin = {
    x: input.x + sinH * FRONT_SPLITTER_FORWARD_M + rightX * (outsideSide * FRONT_SPLITTER_SIDE_M),
    y: splitterFloorY + FRONT_WING_SPARK_HEIGHT_M,
    z: input.z + cosH * FRONT_SPLITTER_FORWARD_M + rightZ * (outsideSide * FRONT_SPLITTER_SIDE_M),
    floorY: splitterFloorY,
  };

  return {
    active,
    lateralG,
    intensity,
    emitRatePerSec: active ? Math.round(18 + intensity * 82) : 0,
    outsideSide,
    wingOrigin,
    splitterOrigin,
    emitSplitter: active && intensity >= 0.34,
    outwardBias: outsideSide * (1.8 + intensity * 3.4),
    spread: 1.9 + intensity * 2.2,
    upBoost: 0.9 + intensity * 1.45,
  };
}
