export const SHIFT_LED_COUNT = 15;
export const SHIFT_RPM_START = 0.35;
export const SHIFT_POINT_RPM = 0.92;
export const MAX_GEAR = 8;

export type ShiftLightZone = 'green' | 'red' | 'cyan';

export interface ShiftLedState {
  index: number;
  zone: ShiftLightZone;
  color: string;
  intensity: number; // 0..1 smooth per-LED brightness ramp
  lit: boolean;
}

export interface ShiftLightSnapshot {
  normalizedRpm: number; // 0..1 mapped across the active shift-light powerband
  litCount: number; // integer 0..SHIFT_LED_COUNT
  zone: 'idle' | 'green' | 'red' | 'cyan' | 'shift';
  isShiftPoint: boolean;
  progressPct: number; // 0..100 for continuous RPM micro-bar
  accentHex: string;
  leds: ShiftLedState[];
}

export function getLedZone(index: number): ShiftLightZone {
  if (index < 5) return 'green';
  if (index < 10) return 'red';
  return 'cyan';
}

export function getLedBaseColor(index: number): string {
  const zone = getLedZone(index);
  if (zone === 'green') return '#22c55e';
  if (zone === 'red') return '#ef4444';
  return '#38bdf8';
}

/**
 * Computes smooth per-LED intensity progression across the 15 F1 steering-wheel
 * shift lights (5 green -> 5 red -> 5 cyan) plus optimal rev-limiter shift alert.
 */
export function computeShiftLights(rpm: number, gear: number): ShiftLightSnapshot {
  const clampedRpm = Math.max(0, Math.min(1, Number.isFinite(rpm) ? rpm : 0));
  const span = Math.max(0.01, SHIFT_POINT_RPM - SHIFT_RPM_START);
  const normalizedRpm = Math.max(0, Math.min(1, (clampedRpm - SHIFT_RPM_START) / span));

  // Shift-now flash triggers in forward gears 1..7 at high RPM (or top gear limiter)
  const isShiftPoint = clampedRpm >= SHIFT_POINT_RPM && gear >= 1;
  const continuousLeds = normalizedRpm * SHIFT_LED_COUNT;
  const litCount = isShiftPoint ? SHIFT_LED_COUNT : Math.max(0, Math.min(SHIFT_LED_COUNT, Math.ceil(continuousLeds - 0.12)));

  const leds: ShiftLedState[] = [];
  for (let i = 0; i < SHIFT_LED_COUNT; i++) {
    const raw = isShiftPoint ? 1 : Math.max(0, Math.min(1, continuousLeds - i));
    // Smooth S-curve onset so LEDs fade in crisply without stepping harshly
    const intensity = raw <= 0 ? 0 : raw >= 1 ? 1 : raw * raw * (3 - 2 * raw);
    leds.push({
      index: i,
      zone: getLedZone(i),
      color: getLedBaseColor(i),
      intensity,
      lit: intensity > 0.18,
    });
  }

  let zone: ShiftLightSnapshot['zone'] = 'idle';
  let accentHex = '#94a3b8';
  if (isShiftPoint) {
    zone = 'shift';
    accentHex = '#38bdf8';
  } else if (litCount >= 11) {
    zone = 'cyan';
    accentHex = '#38bdf8';
  } else if (litCount >= 6) {
    zone = 'red';
    accentHex = '#ef4444';
  } else if (litCount >= 1) {
    zone = 'green';
    accentHex = '#22c55e';
  }

  return {
    normalizedRpm,
    litCount,
    zone,
    isShiftPoint,
    progressPct: Math.round(normalizedRpm * 1000) / 10,
    accentHex,
    leds,
  };
}

export type ShiftDirection = 'up' | 'down' | null;

/**
 * Determines whether a gear transition should trigger an upshift or downshift flash.
 */
export function detectShiftDirection(prevGear: number, nextGear: number): ShiftDirection {
  if (prevGear <= 0 || nextGear <= 0 || prevGear === nextGear) return null;
  if (nextGear > prevGear) return 'up';
  return 'down';
}
