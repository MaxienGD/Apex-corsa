export type PreRacePhase = 'none' | 'map' | 'grid' | 'count3' | 'count2' | 'count1' | 'go';

export interface PreRaceState {
  phase: PreRacePhase;
  /** 0..1 progress within the current phase */
  phaseProgress: number;
  /** Countdown number (3, 2, 1) when in count3/count2/count1, otherwise null */
  countdownNumber: 3 | 2 | 1 | null;
  /** Number of lit red start gantry lights (0..5) */
  lightsCount: number;
  /** True once green flag / GO has released the cars */
  racing: boolean;
  /** True while map overview, grid angles, or countdown camera overrides gameplay camera */
  cameraActive: boolean;
}

/**
 * Exact 10-second pre-race sequence:
 * - 0.0..5.0s: Full circuit aerial map overview (5s)
 * - 5.0..7.0s: Multi-angle starting grid overview (2s)
 * - 7.0..10.0s: 3, 2, 1 orbiting countdown around player car (3s)
 * - 10.0..10.85s: GO! green-flag release
 */
export const PRE_RACE_TIMINGS = {
  mapEnd: 5.0,
  gridEnd: 7.0,
  count3End: 8.0,
  count2End: 9.0,
  count1End: 10.0,
  goEnd: 10.85,
} as const;

export function getPreRaceState(elapsedSec: number, active: boolean): PreRaceState {
  if (!active || elapsedSec >= PRE_RACE_TIMINGS.goEnd) {
    return {
      phase: 'none',
      phaseProgress: 1,
      countdownNumber: null,
      lightsCount: 0,
      racing: true,
      cameraActive: false,
    };
  }

  const t = Math.max(0, elapsedSec);

  if (t < PRE_RACE_TIMINGS.mapEnd) {
    return {
      phase: 'map',
      phaseProgress: t / PRE_RACE_TIMINGS.mapEnd,
      countdownNumber: null,
      lightsCount: 0,
      racing: false,
      cameraActive: true,
    };
  }

  if (t < PRE_RACE_TIMINGS.gridEnd) {
    return {
      phase: 'grid',
      phaseProgress: (t - PRE_RACE_TIMINGS.mapEnd) / (PRE_RACE_TIMINGS.gridEnd - PRE_RACE_TIMINGS.mapEnd),
      countdownNumber: null,
      lightsCount: 0,
      racing: false,
      cameraActive: true,
    };
  }

  if (t < PRE_RACE_TIMINGS.count3End) {
    const p = (t - PRE_RACE_TIMINGS.gridEnd) / (PRE_RACE_TIMINGS.count3End - PRE_RACE_TIMINGS.gridEnd);
    return {
      phase: 'count3',
      phaseProgress: p,
      countdownNumber: 3,
      lightsCount: p < 0.45 ? 1 : 2,
      racing: false,
      cameraActive: true,
    };
  }

  if (t < PRE_RACE_TIMINGS.count2End) {
    const p = (t - PRE_RACE_TIMINGS.count3End) / (PRE_RACE_TIMINGS.count2End - PRE_RACE_TIMINGS.count3End);
    return {
      phase: 'count2',
      phaseProgress: p,
      countdownNumber: 2,
      lightsCount: p < 0.45 ? 3 : 4,
      racing: false,
      cameraActive: true,
    };
  }

  if (t < PRE_RACE_TIMINGS.count1End) {
    const p = (t - PRE_RACE_TIMINGS.count2End) / (PRE_RACE_TIMINGS.count1End - PRE_RACE_TIMINGS.count2End);
    return {
      phase: 'count1',
      phaseProgress: p,
      countdownNumber: 1,
      lightsCount: 5,
      racing: false,
      cameraActive: true,
    };
  }

  const p = (t - PRE_RACE_TIMINGS.count1End) / (PRE_RACE_TIMINGS.goEnd - PRE_RACE_TIMINGS.count1End);
  return {
    phase: 'go',
    phaseProgress: p,
    countdownNumber: null,
    lightsCount: 0,
    racing: true,
    cameraActive: false,
  };
}

/** Smooth cubic ease-out 0..1 */
export function easeOutCubic(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return 1 - Math.pow(1 - c, 3);
}

/** Smooth ease-in-out cubic 0..1 */
export function easeInOutCubic(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}
