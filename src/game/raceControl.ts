import { DifficultyMode, TireCompound } from './types';

export type RaceControlFlag = 'green' | 'vsc' | 'sc' | 'ending';

export interface QualifyingEntry {
  id: string;
  name: string;
  surname: string;
  code: string;
  teamCode: string;
  color: string;
  compound: TireCompound;
  isPlayer: boolean;
  lapTimeMs: number;
  position: number;
  gapToPoleText: string;
}

export interface RacingLinePoint {
  x: number;
  y: number;
  z: number;
  curvature: number;
  targetSpeedMs: number;
}

export interface RaceControlState {
  flag: RaceControlFlag;
  reason: string;
  remainingSec: number;
  totalDurationSec: number;
  targetSpeedKmh: number;
  overDelta: boolean;
  triggeredCount: number;
  cooldownSec: number;
  scProgress: number; // normalized [0..1) along track spline
  scSpeedMs: number;
}

export function createInitialRaceControlState(): RaceControlState {
  return {
    flag: 'green',
    reason: '',
    remainingSec: 0,
    totalDurationSec: 0,
    targetSpeedKmh: 0,
    overDelta: false,
    triggeredCount: 0,
    cooldownSec: 18,
    scProgress: 0.08,
    scSpeedMs: 0,
  };
}

/**
 * Generates realistic, fair AI one-shot qualifying times scaled to circuit length and difficulty.
 */
export function buildQualifyingAiTimes(
  trackLengthM: number,
  difficulty: DifficultyMode,
  entries: Array<{
    id: string;
    name: string;
    surname: string;
    code: string;
    teamCode: string;
    color: string;
    compound: TireCompound;
    aiSkill: number;
  }>
): QualifyingEntry[] {
  // Base pace estimates match arcade-sim game physics (~58 m/s avg on Monza-style fast tracks)
  const baseAvgSpeedMs =
    difficulty === 'alien' ? 66.5 : difficulty === 'pro' ? 61.5 : 54.5;
  const baseLapMs = (Math.max(400, trackLengthM) / baseAvgSpeedMs) * 1000;

  return entries.map((e, idx) => {
    const skillOffset = (1.0 - Math.max(0.75, Math.min(1.12, e.aiSkill))) * 16500;
    const microJitter = ((idx * 17) % 11) * 48;
    const lapTimeMs = Math.max(12000, Math.round(baseLapMs + skillOffset + microJitter));
    return {
      id: e.id,
      name: e.name,
      surname: e.surname,
      code: e.code,
      teamCode: e.teamCode,
      color: e.color,
      compound: e.compound,
      isPlayer: false,
      lapTimeMs,
      position: idx + 1,
      gapToPoleText: '—',
    };
  });
}

export function rankQualifyingGrid(
  playerEntry: Omit<QualifyingEntry, 'position' | 'gapToPoleText'>,
  aiEntries: QualifyingEntry[]
): { standings: QualifyingEntry[]; playerGridSlot: number; playerPosition: number } {
  const combined: QualifyingEntry[] = [
    ...aiEntries.map((e) => ({ ...e })),
    { ...playerEntry, isPlayer: true, position: 1, gapToPoleText: '—' },
  ];
  combined.sort((a, b) => a.lapTimeMs - b.lapTimeMs);

  const poleMs = combined[0]?.lapTimeMs ?? 0;
  let playerPosition = combined.length;
  for (let i = 0; i < combined.length; i++) {
    const entry = combined[i];
    entry.position = i + 1;
    const deltaMs = entry.lapTimeMs - poleMs;
    entry.gapToPoleText = i === 0 ? 'POLE' : `+${(deltaMs / 1000).toFixed(3)}s`;
    if (entry.isPlayer) {
      playerPosition = entry.position;
    }
  }

  return {
    standings: combined,
    playerGridSlot: Math.max(0, playerPosition - 1),
    playerPosition,
  };
}

/**
 * Triggers a balanced arcade-sim VSC or Safety Car intervention.
 */
export function triggerRaceControlIncident(
  state: RaceControlState,
  kind: 'vsc' | 'sc',
  reason: string,
  leaderProgress: number
): RaceControlState {
  if (state.flag !== 'green') return state;
  const durationSec = kind === 'sc' ? 19 : 13;
  const targetSpeedKmh = kind === 'sc' ? 158 : 186;
  return {
    ...state,
    flag: kind,
    reason,
    remainingSec: durationSec,
    totalDurationSec: durationSec,
    targetSpeedKmh,
    overDelta: false,
    triggeredCount: state.triggeredCount + 1,
    cooldownSec: 45,
    scProgress: (leaderProgress + 0.045) % 1,
    scSpeedMs: targetSpeedKmh / 3.6,
  };
}

export function stepRaceControl(
  state: RaceControlState,
  dt: number,
  options: {
    enabled: boolean;
    raceProgress: number; // 0..1 across total race laps
    totalLaps: number;
    playerSpeedKmh: number;
    leaderProgress: number;
    severePlayerIncident: boolean;
  }
): { next: RaceControlState; justWentGreen: boolean; justDeployed: 'vsc' | 'sc' | null } {
  if (!options.enabled || options.totalLaps < 2) {
    return {
      next: state.flag === 'green' ? state : createInitialRaceControlState(),
      justWentGreen: state.flag !== 'green',
      justDeployed: null,
    };
  }

  let justWentGreen = false;
  let justDeployed: 'vsc' | 'sc' | null = null;
  const next: RaceControlState = { ...state };

  if (next.flag === 'green') {
    next.cooldownSec = Math.max(0, next.cooldownSec - dt);

    // At most 1 balanced intervention per short race (2 if 5+ laps)
    const maxInterventions = options.totalLaps >= 5 ? 2 : 1;
    const inRaceWindow = options.raceProgress >= 0.24 && options.raceProgress <= 0.72;
    const midRaceTrigger =
      next.cooldownSec <= 0 &&
      next.triggeredCount === 0 &&
      options.raceProgress >= 0.42 &&
      options.raceProgress <= 0.56;

    if (next.triggeredCount < maxInterventions && inRaceWindow && (options.severePlayerIncident || midRaceTrigger)) {
      const kind: 'vsc' | 'sc' = options.severePlayerIncident ? 'sc' : 'vsc';
      const reason = options.severePlayerIncident
        ? 'Barrier Debris · Clear Track'
        : 'Pack Incident · Virtual Safety Car';
      const deployed = triggerRaceControlIncident(next, kind, reason, options.leaderProgress);
      justDeployed = kind;
      return { next: deployed, justWentGreen: false, justDeployed };
    }
    return { next, justWentGreen: false, justDeployed: null };
  }

  next.remainingSec = Math.max(0, next.remainingSec - dt);
  if (next.flag === 'sc' || (next.flag === 'ending' && next.targetSpeedKmh <= 165)) {
    // Advance safety car smoothly ahead of the pack
    next.scProgress = (next.scProgress + dt * 0.017) % 1;
  }

  next.overDelta = options.playerSpeedKmh > next.targetSpeedKmh + 14;

  if (next.remainingSec <= 3.0 && next.remainingSec > 0 && next.flag !== 'ending') {
    next.flag = 'ending';
    next.reason = 'Safety Car In This Sector · Prepare Green';
  }

  if (next.remainingSec <= 0) {
    next.flag = 'green';
    next.reason = '';
    next.targetSpeedKmh = 0;
    next.overDelta = false;
    next.totalDurationSec = 0;
    justWentGreen = true;
  }

  return { next, justWentGreen, justDeployed };
}

/**
 * Computes per-sample curvature and ideal cornering speed profile for the dynamic 3D racing line.
 */
export function computeRacingLineProfile(
  points: Array<{ x: number; y: number; z: number }>,
  wetness = 0
): RacingLinePoint[] {
  const n = points.length;
  if (n < 3) return [];

  const gripScale = Math.max(0.76, 1.0 - wetness * 0.24);
  const raw: RacingLinePoint[] = new Array(n);

  for (let i = 0; i < n; i++) {
    const prev = points[(i - 2 + n) % n];
    const curr = points[i];
    const next = points[(i + 2) % n];

    const v1x = curr.x - prev.x;
    const v1z = curr.z - prev.z;
    const v2x = next.x - curr.x;
    const v2z = next.z - curr.z;
    const l1 = Math.hypot(v1x, v1z) || 1;
    const l2 = Math.hypot(v2x, v2z) || 1;

    const dot = Math.max(-1, Math.min(1, (v1x * v2x + v1z * v2z) / (l1 * l2)));
    const angle = Math.acos(dot);
    const avgLen = (l1 + l2) * 0.5;
    const curvature = angle / Math.max(0.5, avgLen);

    // Arcade-sim grip limit ~2.9g downforce + tire cornering
    const lateralAccel = 29.0 * gripScale;
    const rawSpeed = curvature > 0.002 ? Math.sqrt(lateralAccel / curvature) : 96;
    const targetSpeedMs = Math.max(22, Math.min(96, rawSpeed));

    raw[i] = { x: curr.x, y: curr.y, z: curr.z, curvature, targetSpeedMs };
  }

  // Look-ahead braking smoothing (backward pass) so braking zones glow red *before* the apex
  const smoothed = raw.map((p) => ({ ...p }));
  const maxBrakingDecel = 31.0 * gripScale;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = n - 1; i >= 0; i--) {
      const curr = smoothed[i];
      const next = smoothed[(i + 1) % n];
      const segDist = Math.hypot(next.x - curr.x, next.z - curr.z) || 1;
      const allowable = Math.sqrt(next.targetSpeedMs * next.targetSpeedMs + 2 * maxBrakingDecel * segDist);
      if (allowable < curr.targetSpeedMs) {
        curr.targetSpeedMs = allowable;
      }
    }
  }

  return smoothed;
}

/**
 * Returns RGB [0..1] color cue for a racing-line segment given current player speed vs corner target speed.
 */
export function getRacingLineColor(playerSpeedMs: number, targetSpeedMs: number): [number, number, number] {
  const effectiveSpeed = Math.max(26, playerSpeedMs);
  const ratio = effectiveSpeed / Math.max(12, targetSpeedMs);

  // ratio <= 0.88: green (flat out), ~1.0: amber (lift/trail brake), >= 1.16: crimson (hard brake!)
  if (ratio <= 0.88) {
    return [0.1, 0.88, 0.42];
  }
  if (ratio <= 1.04) {
    const t = (ratio - 0.88) / 0.16;
    return [0.1 + t * 0.9, 0.88 - t * 0.16, 0.42 - t * 0.34];
  }
  const t = Math.min(1, (ratio - 1.04) / 0.18);
  return [1.0, 0.72 - t * 0.62, 0.08];
}
