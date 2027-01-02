import { computeSlopeAngles, projectOntoTrack, sampleSurfaceAt, TrackData, wrapAngle, getSectorForT } from './trackMath';
import { computeAeroEffects } from './pitStrategy';
import { computeDynamicGripMultiplier } from './dynamicWeather';
import { getTimeOfDayPerformance } from './timeOfDay';
import { AssistMode, COMPOUND_META, DifficultyMode, TimeOfDay, TireCompound, WeatherMode } from './types';

export interface CarInput {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1 (left) .. +1 (right)
  drs: boolean;
  ers: boolean;
}

export interface CarState {
  id: string;
  isPlayer: boolean;
  teamId: string;
  driverName: string;
  driverCode: string;
  teamCode: string;
  color: string;

  // World position & orientation (Y-up, forward = (+sin(heading), 0, +cos(heading)))
  x: number;
  y: number;
  z: number;
  heading: number;
  vx: number;
  vz: number;
  speed: number; // signed forward speed m/s
  lateralSpeed: number; // m/s
  angularVel: number;
  steerAngle: number; // visual front wheel angle
  wheelSpin: number; // cumulative rad
  bodyRoll: number;
  bodyPitch: number;
  groundPitch: number; // road incline pitch along car heading ('YXZ' rotation.x)
  groundRoll: number;  // road cross-slope roll along car heading ('YXZ' rotation.z)

  // Drivetrain
  gear: number; // -1 R, 0 N, 1..8
  rpm: number; // 0..1 normalized
  ers: number; // 0..1 battery
  ersActive: boolean;
  drsAvailable: boolean;
  drsActive: boolean;
  slipstream: boolean;

  // Tires (FL, FR, RL, RR) & aero wing setup
  compound: TireCompound;
  tireTemp: [number, number, number, number];
  tireWear: [number, number, number, number]; // 0..100 remaining
  frontWing: number; // 1..10
  rearWing: number; // 1..10

  // Track & Race Progress
  trackIdx: number;
  trackT: number;
  lastTrackT: number;
  lateralOffset: number;
  onKerb: boolean;
  offTrack: boolean;
  wrongWay: boolean;
  slipAmount: number; // 0..1 for tire squeal & smoke
  isLockingUp: boolean; // front tire lockup under hard braking / wet grip loss

  lap: number; // 1-indexed active lap
  maxProgress: number; // monotonic race progress (lap-1 + trackT)
  totalProgress: number;
  currentLapMs: number;
  lastLapMs: number | null;
  bestLapMs: number | null;
  currentSector: 1 | 2 | 3;
  sectorStartMs: number;
  sectorTimes: [number | null, number | null, number | null];
  bestSectorTimes: [number | null, number | null, number | null];
  finished: boolean;
  finishTimeMs: number;

  // AI parameters
  aiSkill: number;
  aiLaneOffset: number;
  aiAggression: number;
  aiErrorTimer: number;
  aiErrorLaneDrift: number;
}

export interface PhysicsEvent {
  type: 'sector' | 'lap' | 'barrier' | 'shift';
  sector?: 1 | 2 | 3;
  timeMs?: number;
  lap?: number;
  gear?: number;
  impact?: number;
}

const GEAR_RATIOS = [0, 14.5, 22.0, 31.0, 41.0, 52.0, 64.0, 77.0, 92.0]; // m/s peak per gear

export function createCarAtGrid(
  track: TrackData,
  slotIndex: number,
  opts: {
    id: string;
    isPlayer: boolean;
    teamId: string;
    driverName: string;
    driverCode: string;
    teamCode: string;
    color: string;
    compound: TireCompound;
    aiSkill?: number;
  }
): CarState {
  // Staggered 2xN starting grid behind the start/finish line (t=0)
  const row = Math.floor(slotIndex / 2);
  const col = slotIndex % 2 === 0 ? -1 : 1;
  const distBehind = 8 + row * 9.5;
  const tStart = (1 - distBehind / track.totalLength) % 1;
  const idx = Math.floor(tStart * track.samples.length) % track.samples.length;
  const s = track.samples[idx];
  const sideOffset = col * Math.min(3.4, track.circuit.trackWidth * 0.24);

  return {
    id: opts.id,
    isPlayer: opts.isPlayer,
    teamId: opts.teamId,
    driverName: opts.driverName,
    driverCode: opts.driverCode,
    teamCode: opts.teamCode,
    color: opts.color,
    x: s.x + s.rx * sideOffset,
    y: s.y,
    z: s.z + s.rz * sideOffset,
    heading: s.heading,
    vx: 0,
    vz: 0,
    speed: 0,
    lateralSpeed: 0,
    angularVel: 0,
    steerAngle: 0,
    wheelSpin: 0,
    bodyRoll: 0,
    bodyPitch: 0,
    ...computeSlopeAngles(s.tx, s.ty, s.tz, s.rx, s.rz, s.heading),
    gear: 1,
    rpm: 0.25,
    ers: 1.0,
    ersActive: false,
    drsAvailable: false,
    drsActive: false,
    slipstream: false,
    compound: opts.compound,
    tireTemp: [78, 78, 80, 80],
    tireWear: [100, 100, 100, 100],
    frontWing: 5,
    rearWing: 5,
    trackIdx: idx,
    trackT: s.t,
    lastTrackT: s.t,
    lateralOffset: sideOffset,
    onKerb: false,
    offTrack: false,
    wrongWay: false,
    slipAmount: 0,
    isLockingUp: false,
    lap: 1,
    maxProgress: -(distBehind / track.totalLength),
    totalProgress: -(distBehind / track.totalLength),
    currentLapMs: 0,
    lastLapMs: null,
    bestLapMs: null,
    currentSector: 1,
    sectorStartMs: 0,
    sectorTimes: [null, null, null],
    bestSectorTimes: [null, null, null],
    finished: false,
    finishTimeMs: 0,
    aiSkill: opts.aiSkill ?? 0.92,
    aiLaneOffset: sideOffset * 0.65,
    aiAggression: 0.5 + (slotIndex % 3) * 0.2,
    aiErrorTimer: 0,
    aiErrorLaneDrift: 0,
  };
}

export function computeThermalGripFactor(temp: number, compound: TireCompound): number {
  const meta = COMPOUND_META[compound];
  if (temp >= meta.optimalMin && temp <= meta.optimalMax) return 1.0;
  if (temp < meta.optimalMin) {
    const coldDelta = Math.min(35, meta.optimalMin - temp);
    return 1.0 - (coldDelta / 35) * 0.14;
  }
  const hotDelta = Math.min(35, temp - meta.optimalMax);
  return 1.0 - (hotDelta / 35) * 0.18;
}

export function getWeatherGripMultiplier(weather: WeatherMode): number {
  if (weather === 'wet') return 0.78;
  if (weather === 'overcast') return 0.96;
  return 1.0;
}

export function getDifficultySkillRange(diff: DifficultyMode): [number, number] {
  if (diff === 'rookie') return [0.74, 0.85];
  if (diff === 'pro') return [0.86, 0.96];
  return [0.95, 1.04];
}

export function computeGearAndRpm(forwardSpeed: number, currentGear: number): { gear: number; rpm: number } {
  const absSpeed = Math.max(0, forwardSpeed);
  if (forwardSpeed < -1.0) {
    return { gear: -1, rpm: Math.min(1, Math.abs(forwardSpeed) / 18) };
  }
  if (absSpeed < 0.8) {
    return { gear: 1, rpm: 0.22 };
  }

  let gear = 1;
  for (let g = 1; g <= 8; g++) {
    if (absSpeed <= GEAR_RATIOS[g] * 0.985 || g === 8) {
      gear = g;
      break;
    }
  }
  const prevCap = gear === 1 ? 0 : GEAR_RATIOS[gear - 1] * 0.68;
  const currCap = GEAR_RATIOS[gear];
  const rawRpm = (absSpeed - prevCap) / Math.max(4, currCap - prevCap);
  const rpm = Math.max(0.22, Math.min(1.0, rawRpm * 0.78 + 0.22));
  return { gear: currentGear === -1 && absSpeed < 2 ? -1 : gear, rpm };
}

export function stepCarPhysics(
  car: CarState,
  input: CarInput,
  track: TrackData,
  dt: number,
  opts: {
    weather: WeatherMode;
    assists: AssistMode;
    totalLaps: number;
    racing: boolean; // false during countdown lights
    slipstreamFactor?: number;
    wetness?: number;
    cloudCover?: number;
    timeOfDay?: TimeOfDay;
  }
): PhysicsEvent[] {
  const events: PhysicsEvent[] = [];
  if (dt <= 0) return events;

  // Before lights out: rev engine visually, hold position
  if (!opts.racing) {
    car.rpm = 0.25 + input.throttle * 0.72;
    car.steerAngle = input.steer * 0.3;
    return events;
  }

  const compoundMeta = COMPOUND_META[car.compound];
  const todPerf = getTimeOfDayPerformance(opts.timeOfDay);
  const weatherGrip =
    typeof opts.wetness === 'number'
      ? computeDynamicGripMultiplier(opts.wetness, opts.cloudCover ?? 0)
      : getWeatherGripMultiplier(opts.weather);
  const halfTrack = track.circuit.trackWidth * 0.5;
  const maxRunoff = halfTrack + track.circuit.runoffWidth;

  // Calculate average tire health & thermal factor
  const avgTemp = (car.tireTemp[0] + car.tireTemp[1] + car.tireTemp[2] + car.tireTemp[3]) * 0.25;
  const avgWear = (car.tireWear[0] + car.tireWear[1] + car.tireWear[2] + car.tireWear[3]) * 0.25;
  const thermalFactor = computeThermalGripFactor(avgTemp, car.compound);
  const wearFactor = 0.84 + 0.16 * (avgWear / 100);

  // Decompose velocity into car local frame (forward & right)
  const sinH = Math.sin(car.heading);
  const cosH = Math.cos(car.heading);
  const rightX = -cosH;
  const rightZ = sinH;

  let fwdSpeed = car.vx * sinH + car.vz * cosH;
  let latSpeed = car.vx * rightX + car.vz * rightZ;

  // DRS check (available inside DRS zone, requires throttle & low steering)
  const sample = track.samples[car.trackIdx];
  car.drsAvailable = sample.inDrs && fwdSpeed > 28 && !car.offTrack;
  car.drsActive =
    car.drsAvailable &&
    (input.drs || (opts.assists === 'standard' && input.throttle > 0.8 && Math.abs(input.steer) < 0.25)) &&
    input.brake < 0.15;

  // ERS hybrid boost & harvesting
  const wantErs = input.ers && input.throttle > 0.4 && car.ers > 0.03;
  car.ersActive = wantErs;
  if (car.ersActive) {
    car.ers = Math.max(0, car.ers - dt * 0.22);
  } else {
    // Regenerate during braking & slight natural MGU-H recovery (cooler air boosts ERS efficiency)
    const regen =
      (input.brake * dt * 0.14 + (input.throttle < 0.15 ? dt * 0.02 : dt * 0.008)) * todPerf.ersCoolingMult;
    car.ers = Math.min(1, car.ers + regen);
  }

  const slipstream = opts.slipstreamFactor ?? 0;
  car.slipstream = slipstream > 0.12 && fwdSpeed > 32;

  // =========================================================================
  // ENHANCED STANDARD ASSIST SUITE (EA F1-style; Pro mode remains 100% raw!)
  //  1) Look-ahead smart braking & throttle feathering before corners
  //  2) Gentle racing-line steering assist (stronger if drifting off-line)
  //  3) Stability control (ESC) + anti-spin counter-steer + smooth ABS
  //  4) Corner-exit traction control & forgiving off-track drag
  // =========================================================================
  let effBrake = Math.max(0, Math.min(1, input.brake));
  let effThrottle = Math.max(0, Math.min(1, input.throttle));
  let effSteer = Math.max(-1, Math.min(1, input.steer));
  const useStandardAssist = opts.assists === 'standard' && car.isPlayer;

  if (useStandardAssist) {
    const nSamples = track.samples.length;
    const lookNear = Math.max(4, Math.min(10, Math.round(4 + Math.max(0, fwdSpeed) * 0.08)));
    const lookMid = Math.max(8, Math.min(18, Math.round(7 + Math.max(0, fwdSpeed) * 0.16)));
    const lookFar = Math.max(12, Math.min(26, Math.round(10 + Math.max(0, fwdSpeed) * 0.25)));

    const nearS = track.samples[(car.trackIdx + lookNear) % nSamples];
    const midS = track.samples[(car.trackIdx + lookMid) % nSamples];
    const farS = track.samples[(car.trackIdx + lookFar) % nSamples];

    // 1) Smart look-ahead braking assist (never fights manual braking)
    const minCornerSpeed = Math.min(sample.targetSpeed, nearS.targetSpeed, midS.targetSpeed, farS.targetSpeed * 1.06);
    const weatherBrakeMod =
      (opts.weather === 'wet' ? 0.88 : opts.weather === 'overcast' ? 0.96 : 1.0) *
      Math.min(1.03, Math.sqrt(todPerf.gripMult));
    const safeSpeed = minCornerSpeed * 1.06 * weatherBrakeMod;

    if (fwdSpeed > safeSpeed && effBrake < 0.9) {
      const over = fwdSpeed - safeSpeed;
      // Smoothly lift throttle ahead of tight corners
      const throttleKeep = Math.max(0, 1 - over / 11);
      effThrottle *= throttleKeep;
      // Progressive braking proportional to overspeed
      if (over > 2.0) {
        const autoBrake = Math.min(0.92, (over - 2.0) / 17.5);
        effBrake = Math.max(effBrake, autoBrake);
      }
    }

    // 2) Gentle racing-line steering assist (guides smoothly without locking the wheel)
    if (fwdSpeed > 8) {
      const guideSample = track.samples[(car.trackIdx + lookNear) % nSamples];
      // Aim softly toward a slight apex lane inside the track width
      const idealLat = Math.max(-halfTrack * 0.55, Math.min(halfTrack * 0.55, car.lateralOffset * 0.35));
      const tx = guideSample.x + guideSample.rx * idealLat;
      const tz = guideSample.z + guideSample.rz * idealLat;
      const desiredHeading = Math.atan2(tx - car.x, tz - car.z);
      const headingErr = wrapAngle(desiredHeading - car.heading);
      const idealSteer = Math.max(-1, Math.min(1, -headingErr * 2.15));

      const absLatNow = Math.abs(car.lateralOffset);
      const edgeUrgency = Math.max(0, Math.min(1, (absLatNow - halfTrack * 0.42) / (halfTrack * 0.65)));
      // When driver is neutral or drifting wide, assist blends stronger; when intentionally steering, stays gentle
      const driverActive = Math.abs(effSteer) > 0.12;
      const baseBlend = driverActive ? 0.24 : 0.42;
      const blend = Math.min(0.68, baseBlend + edgeUrgency * 0.36);

      // Don't actively fight deliberate overtaking inside track limits
      const oppositeIntent = driverActive && Math.sign(effSteer) !== Math.sign(idealSteer) && edgeUrgency < 0.35;
      const effectiveBlend = oppositeIntent ? blend * 0.32 : blend;
      effSteer = Math.max(-1, Math.min(1, effSteer * (1 - effectiveBlend) + idealSteer * effectiveBlend));
    }

    // 3) Corner-exit traction control: taper throttle only if rear is sliding hard
    const absLatVel = Math.abs(latSpeed);
    if (absLatVel > 2.2 && effThrottle > 0.25) {
      const tcCut = Math.max(0.42, 1 - (absLatVel - 2.2) / 10);
      effThrottle *= tcCut;
    }

    // 4) Gentle anti-spin counter-steer when sliding heavily
    if (absLatVel > 3.2 && fwdSpeed > 15) {
      const counter = Math.max(-0.45, Math.min(0.45, -latSpeed * 0.06));
      effSteer = Math.max(-1, Math.min(1, effSteer + counter));
    }
  }

  // Forward acceleration (high-torque F1 hybrid power curve) + live wing aero trade-offs
  const aero = computeAeroEffects({ frontWing: car.frontWing, rearWing: car.rearWing });
  const speedRatio = Math.max(0, fwdSpeed) / 92;
  const topSpeedBoost = (car.drsActive ? 5.8 : 0) + (car.ersActive ? 4.5 : 0) + slipstream * 4.2;
  const wingSpeedDeltaMs = aero.topSpeedDeltaKmh / 3.6;
  const todSpeedDeltaMs = todPerf.maxSpeedDeltaKmh / 3.6;
  const maxSpeed = 87.5 + topSpeedBoost + wingSpeedDeltaMs + todSpeedDeltaMs - (opts.weather === 'wet' ? 4.5 : 0);

  const baseAccel = 34.5 * Math.pow(Math.max(0.22, 1 - speedRatio * 0.78), 0.7) * todPerf.powerMult;
  const ersAccel = car.ersActive ? 6.8 : 0;
  const drsDragReduction = car.drsActive ? 0.74 : 1.0;
  const aeroDrag =
    0.0031 *
    fwdSpeed *
    Math.abs(fwdSpeed) *
    aero.dragMult *
    todPerf.dragMult *
    drsDragReduction *
    (1 - slipstream * 0.24);
  const offTrackPenalty = useStandardAssist ? 0.38 : 0.72;
  const rollingDrag =
    fwdSpeed * 0.08 + (car.offTrack ? fwdSpeed * offTrackPenalty + Math.sign(fwdSpeed) * (useStandardAssist ? 2.4 : 4.2) : 0);

  // Braking & Reverse
  const downforce = (1.0 + Math.min(1.5, (Math.max(0, fwdSpeed) / 70) ** 2 * 1.15)) * aero.downforceMult;
  let longAccel = 0;

  if (effThrottle > 0) {
    const gripCap = car.offTrack ? (useStandardAssist ? 0.82 : 0.68) : 1.0;
    const tcAssist = useStandardAssist ? 1.03 : 1.02;
    longAccel += (baseAccel + ersAccel) * effThrottle * gripCap * tcAssist;
  }

  if (effBrake > 0) {
    if (fwdSpeed > 1.2) {
      const absBoost = useStandardAssist ? 1.12 : 1.0;
      const brakeForce =
        32.0 * downforce * weatherGrip * todPerf.gripMult * effBrake * absBoost * (car.offTrack ? 0.68 : 1.0);
      longAccel -= brakeForce;
    } else {
      // Reverse gear
      longAccel -= 16 * effBrake;
    }
  }

  longAccel -= aeroDrag + rollingDrag;

  // Apply longitudinal velocity change
  fwdSpeed += longAccel * dt;
  if (fwdSpeed > maxSpeed) {
    fwdSpeed -= (fwdSpeed - maxSpeed) * Math.min(1, dt * 4);
  }
  if (fwdSpeed < -18) fwdSpeed = -18;
  // Static rest snap
  if (Math.abs(fwdSpeed) < 0.2 && effThrottle < 0.05 && effBrake < 0.05) {
    fwdSpeed = 0;
  }

  // Steering & yaw dynamics (arcade-sim balance inspired by Browser GP + LibreCorsa)
  const targetSteerAngle = effSteer * 0.36;
  const steerResp = useStandardAssist ? 13 : 14;
  car.steerAngle += (targetSteerAngle - car.steerAngle) * Math.min(1, dt * steerResp);

  const absSpeed = Math.abs(fwdSpeed);
  // Sensitivity curves smoothly so car is snappy at hairpins yet composed at 300 km/h
  const speedSteerScale = Math.min(1, absSpeed / 7.5) * (1 / (1 + absSpeed * 0.0145));
  const steerDir = fwdSpeed >= -0.2 ? 1 : -1;
  // Note: Right-handed Y-up: turning right (+steer) decreases heading when forward = (sin(h), 0, cos(h))
  const desiredYawRate = -car.steerAngle * 4.55 * speedSteerScale * steerDir * aero.turnInMult;

  const surfaceGrip = car.offTrack ? (useStandardAssist ? 0.8 : 0.62) : car.onKerb ? 0.94 : 1.0;
  const totalGrip = compoundMeta.grip * weatherGrip * todPerf.gripMult * thermalFactor * wearFactor * surfaceGrip;

  // Smooth yaw damping (ABS keeps steering sharp while braking in Standard mode)
  const yawAlpha = Math.min(1, dt * (useStandardAssist ? 16 : 10.5));
  car.angularVel += (desiredYawRate * Math.min(1.08, totalGrip) - car.angularVel) * yawAlpha;
  car.heading = wrapAngle(car.heading + car.angularVel * dt);

  // Lateral grip absorbs sideways velocity proportional to downforce & tire grip
  const latGripStrength = (7.2 + 5.8 * downforce) * totalGrip * (useStandardAssist ? 1.55 : 0.95);
  // Slight rear slip under heavy throttle + steering in Pro mode
  const powerOversteer =
    opts.assists === 'pro' && effThrottle > 0.85 && Math.abs(car.steerAngle) > 0.14
      ? -car.steerAngle * 3.8 * effThrottle
      : 0;
  latSpeed -= latSpeed * Math.min(1, dt * latGripStrength);
  latSpeed += powerOversteer * dt;

  // Track slip amount for sound, smoke, and tire heating
  car.slipAmount = Math.max(
    0,
    Math.min(1, (Math.abs(latSpeed) - 1.4) / 7.5 + (car.onKerb && absSpeed > 15 ? 0.25 : 0))
  );

  // Reconstruct world velocity
  const newSinH = Math.sin(car.heading);
  const newCosH = Math.cos(car.heading);
  const newRightX = -newCosH;
  const newRightZ = newSinH;
  car.vx = newSinH * fwdSpeed + newRightX * latSpeed;
  car.vz = newCosH * fwdSpeed + newRightZ * latSpeed;
  car.speed = fwdSpeed;
  car.lateralSpeed = latSpeed;

  // Integrate position
  car.x += car.vx * dt;
  car.z += car.vz * dt;
  car.wheelSpin += (fwdSpeed / 0.34) * dt;

  // Visual body pitch & roll for juicy suspension response
  const targetRoll = -car.angularVel * Math.min(1, absSpeed / 40) * 0.032;
  const targetPitch = -Math.max(-30, Math.min(30, longAccel)) * 0.0012;
  car.bodyRoll += (targetRoll - car.bodyRoll) * Math.min(1, dt * 10);
  car.bodyPitch += (targetPitch - car.bodyPitch) * Math.min(1, dt * 10);

  // Project onto track spline with continuous elevation & heading-aligned slope angles
  const proj = projectOntoTrack(track, car.x, car.z, car.trackIdx);
  const surf = sampleSurfaceAt(track, car.x, car.z, car.heading, proj.index);
  car.lastTrackT = car.trackT;
  car.trackIdx = proj.index;
  car.trackT = proj.t;
  car.lateralOffset = proj.lateralOffset;
  car.y = surf.y;

  // Smooth spring-damped chassis tilt along hills/inclines (all 4 tires stay planted!)
  const slopeBlend = Math.min(1, dt * 16);
  car.groundPitch += (surf.groundPitch - car.groundPitch) * slopeBlend;
  car.groundRoll += (surf.groundRoll - car.groundRoll) * slopeBlend;

  const absLat = Math.abs(proj.lateralOffset);
  car.onKerb = absLat > halfTrack - 0.8 && absLat <= halfTrack + 1.5;
  car.offTrack = absLat > halfTrack + 1.25;

  // Outer barrier collision & bounce deflection
  if (absLat > maxRunoff) {
    const sign = proj.lateralOffset >= 0 ? 1 : -1;
    const pushBack = absLat - maxRunoff;
    car.x -= proj.sample.rx * sign * pushBack;
    car.z -= proj.sample.rz * sign * pushBack;
    car.lateralOffset = sign * maxRunoff;

    // Reflect normal velocity gently so cars slide along barriers instead of sticking
    const vn = car.vx * proj.sample.rx + car.vz * proj.sample.rz;
    if (vn * sign > 0) {
      const impact = Math.abs(vn);
      car.vx -= proj.sample.rx * vn * 1.28;
      car.vz -= proj.sample.rz * vn * 1.28;
      car.vx *= 0.82;
      car.vz *= 0.82;
      if (impact > 4) {
        events.push({ type: 'barrier', impact: Math.min(1, impact / 22) });
      }
    }
  }

  // Wrong-way detection
  const dirDot = newSinH * proj.sample.tx + newCosH * proj.sample.tz;
  car.wrongWay = fwdSpeed > 3 && dirDot < -0.35;

  // Thermal tire model (FL, FR, RL, RR) scaled by weather & time of day track temperature
  const baseAmbientTemp = opts.weather === 'wet' ? 42 : opts.weather === 'overcast' ? 56 : 64;
  const ambientTemp = Math.max(24, baseAmbientTemp + todPerf.ambientTempOffset);
  const cornerLoad = Math.abs(car.angularVel) * Math.min(1, absSpeed / 40);
  const turnSide = Math.sign(car.angularVel); // >0 turning left (loads right tires)
  const brakeLoad = effBrake * (absSpeed / 65);
  const driveLoad = effThrottle * (absSpeed / 70);

  for (let w = 0; w < 4; w++) {
    const isFront = w < 2;
    const isRight = w % 2 === 1;
    const loadMult = (isRight && turnSide > 0) || (!isRight && turnSide < 0) ? 1.35 : 0.72;
    const heatIn =
      (cornerLoad * 8.5 * loadMult +
        (isFront ? brakeLoad * 5.2 : driveLoad * 4.2) +
        car.slipAmount * 9.0 +
        (absSpeed / 85) * 2.2) *
      (opts.weather === 'wet' ? 0.65 : 1.0) *
      todPerf.tireHeatMult;
    const cooling = (car.tireTemp[w] - ambientTemp) * (0.045 + absSpeed * 0.0014);
    car.tireTemp[w] = Math.max(ambientTemp, Math.min(138, car.tireTemp[w] + (heatIn - cooling) * dt));

    const wearDelta =
      (0.065 + car.slipAmount * 0.55 + cornerLoad * 0.14) *
      compoundMeta.wearRate *
      (opts.weather === 'wet' ? 0.75 : 1.0) *
      todPerf.wearMult;
    car.tireWear[w] = Math.max(15, car.tireWear[w] - wearDelta * dt);
  }

  // Gearbox & RPM
  const prevGear = car.gear;
  const { gear, rpm } = computeGearAndRpm(fwdSpeed, car.gear);
  car.gear = gear;
  car.rpm = rpm;
  if (gear !== prevGear && gear > 0 && prevGear > 0) {
    events.push({ type: 'shift', gear });
  }

  // Lap & Sector progression (prevent reverse-line exploits)
  car.currentLapMs += dt * 1000;
  const dT = car.trackT - car.lastTrackT;
  const wrappedForward = dT < -0.5;
  const wrappedBackward = dT > 0.5;

  if (wrappedForward && !car.finished) {
    // Only count a completed lap if car progressed cleanly past half the circuit
    const minValidProgress = car.lap - 1 + 0.55;
    if (car.maxProgress >= minValidProgress) {
      // Finalize sector 3
      const s3Ms = car.currentLapMs - car.sectorStartMs;
      car.sectorTimes[2] = s3Ms;
      if (car.bestSectorTimes[2] === null || s3Ms < car.bestSectorTimes[2]) {
        car.bestSectorTimes[2] = s3Ms;
      }
      events.push({ type: 'sector', sector: 3, timeMs: s3Ms });

      const lapTimeMs = car.currentLapMs;
      car.lastLapMs = lapTimeMs;
      if (car.bestLapMs === null || lapTimeMs < car.bestLapMs) {
        car.bestLapMs = lapTimeMs;
      }
      events.push({ type: 'lap', lap: car.lap, timeMs: lapTimeMs });

      if (opts.totalLaps > 0 && car.lap >= opts.totalLaps) {
        car.finished = true;
      } else {
        car.lap += 1;
      }
      car.currentLapMs = 0;
      car.currentSector = 1;
      car.sectorStartMs = 0;
    }
  } else if (!wrappedBackward && !car.finished) {
    const newSector = getSectorForT(car.trackT, track.circuit.sectorSplits);
    if (newSector > car.currentSector && car.currentSector < 3) {
      const idx = (car.currentSector - 1) as 0 | 1;
      const sectorMs = car.currentLapMs - car.sectorStartMs;
      car.sectorTimes[idx] = sectorMs;
      if (car.bestSectorTimes[idx] === null || sectorMs < car.bestSectorTimes[idx]) {
        car.bestSectorTimes[idx] = sectorMs;
      }
      events.push({ type: 'sector', sector: car.currentSector, timeMs: sectorMs });
      car.currentSector = newSector;
      car.sectorStartMs = car.currentLapMs;
    }
  }

  // Monotonic race progress for standings
  const rawProgress = car.lap - 1 + car.trackT;
  // Don't spike progress to +0.99 when still sitting behind the start line at t=0.98
  const adjustedProgress =
    car.lap === 1 && car.maxProgress < 0.1 && car.trackT > 0.75 ? car.trackT - 1.0 : rawProgress;
  car.totalProgress = adjustedProgress;
  if (adjustedProgress > car.maxProgress) {
    car.maxProgress = adjustedProgress;
  }

  return events;
}

export function computeAiInput(
  ai: CarState,
  track: TrackData,
  allCars: CarState[],
  weather: WeatherMode,
  timeOfDay?: TimeOfDay
): CarInput {
  const samples = track.samples;
  const n = samples.length;
  const isWet = weather === 'wet';
  // Wet track forces rivals to read further ahead and brake visibly earlier!
  const lookAheadBase = isWet ? 9 : 6;
  const lookAheadScale = isWet ? 0.24 : 0.18;
  const lookAheadSteps = Math.max(lookAheadBase, Math.min(28, Math.round(lookAheadBase + ai.speed * lookAheadScale)));
  const targetSample = samples[(ai.trackIdx + lookAheadSteps) % n];
  const nextSample = samples[(ai.trackIdx + Math.round(lookAheadSteps * 1.25)) % n];

  // Occasional telegraphed wet-weather lockup & wide slide when pushing into heavy braking zones
  if (ai.aiErrorTimer > 0) {
    ai.aiErrorTimer = Math.max(0, ai.aiErrorTimer - 0.016);
    if (ai.aiErrorTimer === 0) {
      ai.aiErrorLaneDrift = 0;
    }
  } else if (isWet && ai.speed > 44 && Math.abs(nextSample.curvature) > 0.024) {
    // Low-probability realistic braking miscalculation proportional to aggression
    if (Math.random() < 0.0022 * (0.6 + ai.aiAggression)) {
      const outsideDir = nextSample.curvature >= 0 ? -1 : 1;
      ai.aiErrorTimer = 0.85 + Math.random() * 0.65;
      ai.aiErrorLaneDrift = outsideDir * (2.6 + Math.random() * 2.2);
    }
  }
  const activeDrift = ai.aiErrorTimer > 0 ? ai.aiErrorLaneDrift * Math.min(1, ai.aiErrorTimer * 1.6) : 0;

  // Subtle overtaking / obstacle avoidance offset
  let laneOffset = ai.aiLaneOffset + activeDrift;
  const maxOff = track.circuit.trackWidth * 0.44;
  laneOffset = Math.max(-maxOff, Math.min(maxOff, laneOffset));
  for (const other of allCars) {
    if (other.id === ai.id) continue;
    const dx = other.x - ai.x;
    const dz = other.z - ai.z;
    const distSq = dx * dx + dz * dz;
    if (distSq < 180 && distSq > 1) {
      const sinH = Math.sin(ai.heading);
      const cosH = Math.cos(ai.heading);
      const ahead = dx * sinH + dz * cosH;
      if (ahead > 2 && ahead < 13) {
        const diffLat = other.lateralOffset - ai.lateralOffset;
        if (Math.abs(diffLat) < 2.8) {
          const passMaxOff = track.circuit.trackWidth * 0.34;
          laneOffset =
            other.lateralOffset > 0
              ? Math.max(-passMaxOff, other.lateralOffset - 4.0)
              : Math.min(passMaxOff, other.lateralOffset + 4.0);
        }
      }
    }
  }

  const tx = targetSample.x + targetSample.rx * laneOffset;
  const tz = targetSample.z + targetSample.rz * laneOffset;
  const desiredHeading = Math.atan2(tx - ai.x, tz - ai.z);
  const headingErr = wrapAngle(desiredHeading - ai.heading);

  // Heading error < 0 means target is to the right -> steer right (+1)
  const steer = Math.max(-1, Math.min(1, -headingErr * (ai.aiErrorTimer > 0 ? 1.85 : 2.4)));

  // Speed planning with skill factor, weather, and time-of-day grip margin
  const weatherMod = isWet ? 0.80 : weather === 'overcast' ? 0.97 : 1.0;
  const todGripMod = Math.min(1.03, Math.sqrt(getTimeOfDayPerformance(timeOfDay).gripMult));
  const targetSpeed = Math.min(targetSample.targetSpeed, nextSample.targetSpeed) * ai.aiSkill * weatherMod * todGripMod;

  let throttle = 1.0;
  let brake = 0.0;
  const brakeTrigger = isWet ? 2.2 : 4.0;
  if (ai.speed > targetSpeed + brakeTrigger) {
    throttle = 0.0;
    brake = Math.min(1.0, (ai.speed - targetSpeed) / (isWet ? 10.5 : 14));
  } else if (ai.speed > targetSpeed) {
    throttle = isWet ? 0.22 : 0.35;
  }

  // Flag front tire lockup visually when braking hard in wet or overshooting a turn!
  ai.isLockingUp =
    (isWet && brake > 0.72 && ai.speed > 26 && (ai.aiErrorTimer > 0 || Math.abs(steer) > 0.35)) ||
    (brake > 0.9 && ai.speed > 38 && Math.abs(steer) > 0.45);
  if (ai.isLockingUp) {
    ai.slipAmount = Math.max(ai.slipAmount, 0.78);
  }

  const drs = !isWet && targetSample.inDrs && Math.abs(steer) < 0.2 && throttle > 0.7;
  const ers = ai.ers > 0.45 && Math.abs(steer) < 0.12 && targetSpeed > 70 && throttle > 0.9;

  return { throttle, brake, steer, drs, ers };
}

export function resolveCarCollisions(cars: CarState[]): number {
  const radius = 1.25;
  const minDist = radius * 2.15;
  let maxImpact = 0;

  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      // Ignore crossover overlaps between bridge overpass and underpass decks (Suzuka Figure-8)
      if (Math.abs(a.y - b.y) > 2.4) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const distSq = dx * dx + dz * dz;
      if (distSq > 0.0001 && distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = (minDist - dist) * 0.5;
        a.x -= nx * overlap;
        a.z -= nz * overlap;
        b.x += nx * overlap;
        b.z += nz * overlap;

        const rvx = b.vx - a.vx;
        const rvz = b.vz - a.vz;
        const velAlongNormal = rvx * nx + rvz * nz;
        if (velAlongNormal < 0) {
          const impulse = -velAlongNormal * 0.65;
          a.vx -= nx * impulse;
          a.vz -= nz * impulse;
          b.vx += nx * impulse;
          b.vz += nz * impulse;
          if (a.isPlayer || b.isPlayer) {
            maxImpact = Math.max(maxImpact, Math.min(1, Math.abs(velAlongNormal) / 16));
          }
        }
      }
    }
  }
  return maxImpact;
}

export function formatLapTime(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms) || ms < 0) return '--:--.---';
  const totalSec = ms / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const millis = Math.floor(ms % 1000);
  return `${mins}:${String(secs).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

export function formatDelta(ms: number): string {
  const sign = ms < 0 ? '-' : '+';
  const absSec = Math.abs(ms) / 1000;
  return `${sign}${absSec.toFixed(3)}`;
}
