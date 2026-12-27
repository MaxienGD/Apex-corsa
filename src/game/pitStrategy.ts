import { TireCompound } from './types';

export interface WingSetup {
  frontWing: number; // 1..10
  rearWing: number; // 1..10
}

export const DEFAULT_WING_SETUP: WingSetup = {
  frontWing: 5,
  rearWing: 5,
};

export const MIN_WING_LEVEL = 1;
export const MAX_WING_LEVEL = 10;
export const BASE_PIT_STOP_SEC = 2.4;
export const WING_ADJUST_SEC_PER_CLICK = 0.25;

export function clampWingLevel(level: number): number {
  if (!Number.isFinite(level)) return 5;
  return Math.max(MIN_WING_LEVEL, Math.min(MAX_WING_LEVEL, Math.round(level)));
}

export interface AeroEffects {
  downforceMult: number;
  dragMult: number;
  turnInMult: number;
  topSpeedDeltaKmh: number;
  balanceLabel: 'Oversteer' | 'Neutral' | 'Understeer';
  balanceBias: number; // front - rear
}

export function computeAeroEffects(setup: WingSetup): AeroEffects {
  const fw = clampWingLevel(setup.frontWing);
  const rw = clampWingLevel(setup.rearWing);

  // Average wing load relative to neutral (5,5)
  const avgLoad = (fw + rw) * 0.5 - 5; // -4..+5
  const balanceBias = fw - rw; // positive = sharper front / oversteer

  const downforceMult = 1 + avgLoad * 0.042;
  const dragMult = 1 + avgLoad * 0.048;
  const turnInMult = 1 + balanceBias * 0.024;
  // Approximate straight-line km/h delta vs neutral (5,5)
  const topSpeedDeltaKmh = Math.round(-avgLoad * 2.2) || 0;

  let balanceLabel: AeroEffects['balanceLabel'] = 'Neutral';
  if (balanceBias >= 2) balanceLabel = 'Oversteer';
  else if (balanceBias <= -2) balanceLabel = 'Understeer';

  return {
    downforceMult,
    dragMult,
    turnInMult,
    topSpeedDeltaKmh,
    balanceLabel,
    balanceBias,
  };
}

export function estimatePitStopDurationSec(currentWing: WingSetup, nextWing: WingSetup): number {
  const frontDelta = Math.abs(clampWingLevel(nextWing.frontWing) - clampWingLevel(currentWing.frontWing));
  const rearDelta = Math.abs(clampWingLevel(nextWing.rearWing) - clampWingLevel(currentWing.rearWing));
  const totalClicks = frontDelta + rearDelta;
  // Round to 2 decimals cleanly
  return Math.round((BASE_PIT_STOP_SEC + totalClicks * WING_ADJUST_SEC_PER_CLICK) * 100) / 100;
}

export function isTrackInPitWindow(trackT: number): boolean {
  // Matches the 3D pit building along the start/finish straight (trackModel.ts puts pit garages at t=0.94)
  return trackT >= 0.85 || trackT <= 0.05;
}

export function isTrackInPitBoxTrigger(trackT: number): boolean {
  return trackT >= 0.91 && trackT <= 0.975;
}

export function computeAverageTireWear(tireWear: [number, number, number, number]): number {
  return Math.round((tireWear[0] + tireWear[1] + tireWear[2] + tireWear[3]) * 0.25);
}

export function getCompoundStrategyNote(compound: TireCompound): string {
  if (compound === 'soft') return 'Peak grip · Fast wear';
  if (compound === 'medium') return 'Balanced pace & life';
  return 'High durability · Steady';
}

export function formatStopTime(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec) || sec < 0) return '--.--s';
  return `${sec.toFixed(2)}s`;
}
