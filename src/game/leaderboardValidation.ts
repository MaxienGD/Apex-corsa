import { CircuitId, WeatherMode } from './types';

// Exact schema constraints synchronized with firebase-blueprint.json and firestore.rules
export const LEADERBOARD_COLLECTION = 'leaderboards';
export const LEADERBOARD_ENTRIES_SUBCOLLECTION = 'entries';
export const LEADERBOARD_MIN_LAP_MS = 15000;
export const LEADERBOARD_MAX_LAP_MS = 1200000;
export const LEADERBOARD_MAX_FETCH = 25;

const UID_REGEX = /^[a-zA-Z0-9_\-]+$/;
const USERNAME_REGEX = /^[a-zA-Z0-9 _\-]+$/;
const TEAM_ID_REGEX = /^[a-zA-Z0-9_\-]+$/;

const VALID_CIRCUITS = new Set<string>([
  'monza',
  'monaco',
  'spa',
  'silverstone',
  'suzuka',
  'interlagos',
  'montreal',
  'singapore',
  'mugello',
  'nurburgring_gp',
  'nurburgring_sprint',
  'nurburgring_nordschleife',
  'nurburgring_combined',
  'nurburgring_sudschleife',
  'nurburgring_betonschleife',
  'nurburgring_gesamtstrecke',
]);

const VALID_WEATHERS = new Set<string>(['dry', 'overcast', 'wet']);

export interface LeaderboardEntryInput {
  uid: string;
  circuitId: CircuitId;
  username: string;
  bestLapMs: number;
  teamId: string;
  weather: WeatherMode;
}

export interface LeaderboardEntry extends LeaderboardEntryInput {
  updatedAtMs: number | null;
}

export function sanitizeLeaderboardEntryInput(
  input: LeaderboardEntryInput
): LeaderboardEntryInput | null {
  if (!input || typeof input !== 'object') return null;
  const uid = typeof input.uid === 'string' ? input.uid.trim() : '';
  if (uid.length < 1 || uid.length > 128 || !UID_REGEX.test(uid)) return null;

  const circuitId = typeof input.circuitId === 'string' ? input.circuitId : '';
  if (!VALID_CIRCUITS.has(circuitId)) return null;

  const username = typeof input.username === 'string' ? input.username.trim().replace(/\s+/g, ' ') : '';
  if (username.length < 1 || username.length > 18 || !USERNAME_REGEX.test(username)) return null;

  const rawLap = input.bestLapMs;
  if (typeof rawLap !== 'number' || !Number.isFinite(rawLap)) return null;
  const bestLapMs = Math.round(rawLap);
  if (bestLapMs < LEADERBOARD_MIN_LAP_MS || bestLapMs > LEADERBOARD_MAX_LAP_MS) return null;

  const teamId = typeof input.teamId === 'string' ? input.teamId.trim() : '';
  if (teamId.length < 1 || teamId.length > 32 || !TEAM_ID_REGEX.test(teamId)) return null;

  const weather = typeof input.weather === 'string' ? input.weather : '';
  if (!VALID_WEATHERS.has(weather)) return null;

  return {
    uid,
    circuitId: circuitId as CircuitId,
    username,
    bestLapMs,
    teamId,
    weather: weather as WeatherMode,
  };
}

export function computeLeaderboardRank(entries: LeaderboardEntry[], uid: string): number | null {
  const idx = entries.findIndex((e) => e.uid === uid);
  return idx >= 0 ? idx + 1 : null;
}

export function formatLeaderboardGap(lapMs: number, leaderMs: number): string {
  if (!Number.isFinite(lapMs) || !Number.isFinite(leaderMs) || lapMs <= leaderMs) {
    return 'LEADER';
  }
  return `+${((lapMs - leaderMs) / 1000).toFixed(3)}`;
}
