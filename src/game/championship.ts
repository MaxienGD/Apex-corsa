import { CIRCUITS } from './circuits';
import {
  AssistMode,
  CircuitId,
  DifficultyMode,
  StandingEntry,
  TEAMS,
  WeatherMode,
} from './types';

export const SEASON_CALENDAR: ReadonlyArray<{
  circuitId: CircuitId;
  defaultWeather: WeatherMode;
}> = [
  { circuitId: 'monza', defaultWeather: 'dry' },
  { circuitId: 'monaco', defaultWeather: 'dry' },
  { circuitId: 'spa', defaultWeather: 'wet' },
  { circuitId: 'silverstone', defaultWeather: 'overcast' },
  { circuitId: 'suzuka', defaultWeather: 'dry' },
  { circuitId: 'interlagos', defaultWeather: 'dry' },
  { circuitId: 'montreal', defaultWeather: 'dry' },
  { circuitId: 'singapore', defaultWeather: 'dry' },
  { circuitId: 'mugello', defaultWeather: 'dry' },
  { circuitId: 'nurburgring_gp', defaultWeather: 'overcast' },
];

export const POINTS_TABLE: readonly number[] = [25, 18, 15, 12, 10, 8, 6, 4];
export const FASTEST_LAP_BONUS = 1;
export const SEASON_GRID_SIZE = 8;

export interface RoundDriverResult {
  teamId: string;
  driverName: string;
  driverCode: string;
  teamCode: string;
  position: number;
  points: number;
  fastestLap: boolean;
  bestLapMs: number | null;
  totalTimeMs: number;
  gapText: string;
  isPlayer: boolean;
}

export interface ChampionshipRound {
  roundNumber: number; // 1..4
  circuitId: CircuitId;
  weather: WeatherMode;
  completed: boolean;
  fastestLapTeamId: string | null;
  fastestLapMs: number | null;
  results: RoundDriverResult[];
}

export interface ChampionshipSeason {
  id: string;
  playerTeamId: string;
  rosterTeamIds: string[]; // fixed 8 teams (player + 7 rivals)
  laps: number;
  difficulty: DifficultyMode;
  assists: AssistMode;
  rounds: ChampionshipRound[];
  createdAt: string;
  completedAt: string | null;
}

export interface DriverStandingRow {
  rank: number;
  teamId: string;
  number: number;
  driverName: string;
  driverCode: string;
  teamName: string;
  teamCode: string;
  primaryColor: string;
  points: number;
  wins: number;
  podiums: number;
  fastestLaps: number;
  bestFinish: number | null;
  roundResults: Array<{ position: number; points: number; fastestLap: boolean } | null>;
  gapToLeader: number;
  isPlayer: boolean;
}

export interface ConstructorStandingRow {
  rank: number;
  teamId: string;
  teamName: string;
  teamCode: string;
  driverCode: string;
  primaryColor: string;
  accentColor: string;
  points: number;
  wins: number;
  podiums: number;
  fastestLaps: number;
  bestFinish: number | null;
  gapToLeader: number;
  isPlayer: boolean;
}

export interface CreateSeasonOptions {
  playerTeamId: string;
  laps: number;
  difficulty: DifficultyMode;
  assists: AssistMode;
  weatherOverride?: WeatherMode;
}

const VALID_CIRCUITS = new Set<CircuitId>(CIRCUITS.map((c) => c.id));
const VALID_TEAM_IDS = new Set<string>(TEAMS.map((t) => t.id));
const VALID_WEATHER = new Set<WeatherMode>(['dry', 'overcast', 'wet']);
const VALID_DIFFICULTY = new Set<DifficultyMode>(['rookie', 'pro', 'alien']);
const VALID_ASSISTS = new Set<AssistMode>(['standard', 'pro']);

export function getPointsForPosition(position: number, hasFastestLap = false): number {
  const base = position >= 1 && position <= POINTS_TABLE.length ? POINTS_TABLE[position - 1] : 0;
  return base + (hasFastestLap && base > 0 ? FASTEST_LAP_BONUS : 0);
}

export function buildSeasonRoster(playerTeamId: string): string[] {
  const resolvedPlayer = VALID_TEAM_IDS.has(playerTeamId) ? playerTeamId : TEAMS[0].id;
  const rivals = TEAMS.filter((t) => t.id !== resolvedPlayer)
    .slice(0, SEASON_GRID_SIZE - 1)
    .map((t) => t.id);
  return [resolvedPlayer, ...rivals];
}

export function getOpponentTeamIds(season: ChampionshipSeason): string[] {
  return season.rosterTeamIds.filter((id) => id !== season.playerTeamId);
}

export function createChampionshipSeason(options: CreateSeasonOptions): ChampionshipSeason {
  const playerTeamId = VALID_TEAM_IDS.has(options.playerTeamId) ? options.playerTeamId : TEAMS[0].id;
  const rosterTeamIds = buildSeasonRoster(playerTeamId);
  const clampedLaps = Math.max(1, Math.min(7, Math.round(options.laps || 3)));
  const createdAt = new Date().toISOString();

  return {
    id: `season_${Date.now()}`,
    playerTeamId,
    rosterTeamIds,
    laps: clampedLaps,
    difficulty: options.difficulty,
    assists: options.assists,
    createdAt,
    completedAt: null,
    rounds: SEASON_CALENDAR.map((entry, idx) => ({
      roundNumber: idx + 1,
      circuitId: entry.circuitId,
      weather: options.weatherOverride ?? entry.defaultWeather,
      completed: false,
      fastestLapTeamId: null,
      fastestLapMs: null,
      results: [],
    })),
  };
}

export function getCurrentRoundIndex(season: ChampionshipSeason): number {
  return season.rounds.findIndex((r) => !r.completed);
}

export function getCompletedRoundsCount(season: ChampionshipSeason): number {
  return season.rounds.filter((r) => r.completed).length;
}

export function isSeasonComplete(season: ChampionshipSeason): boolean {
  return season.rounds.length > 0 && season.rounds.every((r) => r.completed);
}

function resolveTeamByStanding(entry: StandingEntry, fallbackRoster: string[]): string | null {
  const byCode = TEAMS.find((t) => t.code === entry.teamCode);
  if (byCode && fallbackRoster.includes(byCode.id)) return byCode.id;
  if (byCode) return byCode.id;
  return null;
}

export function recordRoundResult(
  season: ChampionshipSeason,
  roundIndex: number,
  standings: StandingEntry[]
): ChampionshipSeason {
  if (roundIndex < 0 || roundIndex >= season.rounds.length) return season;
  const targetRound = season.rounds[roundIndex];
  if (targetRound.completed) return season;
  if (standings.length === 0) return season;

  const sorted = [...standings].sort((a, b) => a.position - b.position);

  // Determine fastest lap among cars with a recorded best lap time
  let fastestLapMs: number | null = null;
  let fastestLapTeamId: string | null = null;

  const mapped = sorted
    .map((entry, idx) => {
      const teamId = resolveTeamByStanding(entry, season.rosterTeamIds);
      if (!teamId) return null;
      const position = entry.position > 0 ? entry.position : idx + 1;
      if (
        entry.bestLapMs !== null &&
        Number.isFinite(entry.bestLapMs) &&
        entry.bestLapMs > 0 &&
        (fastestLapMs === null || entry.bestLapMs < fastestLapMs)
      ) {
        fastestLapMs = entry.bestLapMs;
        fastestLapTeamId = teamId;
      }
      return { entry, teamId, position };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  if (mapped.length === 0) return season;

  const results: RoundDriverResult[] = mapped.map(({ entry, teamId, position }) => {
    const fastestLap = fastestLapTeamId !== null && teamId === fastestLapTeamId;
    const teamMeta = TEAMS.find((t) => t.id === teamId)!;
    return {
      teamId,
      driverName: entry.isPlayer ? teamMeta.driverName : entry.name,
      driverCode: entry.code,
      teamCode: entry.teamCode,
      position,
      points: getPointsForPosition(position, fastestLap),
      fastestLap,
      bestLapMs: entry.bestLapMs,
      totalTimeMs: entry.totalTimeMs,
      gapText: position === 1 ? 'WINNER' : entry.gapText,
      isPlayer: entry.isPlayer || teamId === season.playerTeamId,
    };
  });

  const nextRounds = season.rounds.map((r, i) =>
    i === roundIndex
      ? {
          ...r,
          completed: true,
          fastestLapTeamId,
          fastestLapMs,
          results,
        }
      : r
  );

  const allDone = nextRounds.every((r) => r.completed);
  return {
    ...season,
    rounds: nextRounds,
    completedAt: allDone ? new Date().toISOString() : null,
  };
}

function compareStandings<
  T extends { points: number; wins: number; podiums: number; bestFinish: number | null; teamName: string }
>(a: T, b: T): number {
  if (b.points !== a.points) return b.points - a.points;
  if (b.wins !== a.wins) return b.wins - a.wins;
  if (b.podiums !== a.podiums) return b.podiums - a.podiums;
  const bfA = a.bestFinish ?? 99;
  const bfB = b.bestFinish ?? 99;
  if (bfA !== bfB) return bfA - bfB;
  return a.teamName.localeCompare(b.teamName);
}

export function computeDriverStandings(season: ChampionshipSeason): DriverStandingRow[] {
  const rows: DriverStandingRow[] = season.rosterTeamIds.map((teamId) => {
    const team = TEAMS.find((t) => t.id === teamId) ?? TEAMS[0];
    let points = 0;
    let wins = 0;
    let podiums = 0;
    let fastestLaps = 0;
    let bestFinish: number | null = null;

    const roundResults = season.rounds.map((round) => {
      if (!round.completed) return null;
      const res = round.results.find((r) => r.teamId === teamId);
      if (!res) return null;
      points += res.points;
      if (res.position === 1) wins += 1;
      if (res.position <= 3) podiums += 1;
      if (res.fastestLap) fastestLaps += 1;
      if (bestFinish === null || res.position < bestFinish) bestFinish = res.position;
      return { position: res.position, points: res.points, fastestLap: res.fastestLap };
    });

    return {
      rank: 0,
      teamId: team.id,
      number: team.number,
      driverName: team.driverName,
      driverCode: team.driverCode,
      teamName: team.name,
      teamCode: team.code,
      primaryColor: team.primary,
      points,
      wins,
      podiums,
      fastestLaps,
      bestFinish,
      roundResults,
      gapToLeader: 0,
      isPlayer: team.id === season.playerTeamId,
    };
  });

  rows.sort(compareStandings);
  const leaderPts = rows[0]?.points ?? 0;
  return rows.map((row, idx) => ({
    ...row,
    rank: idx + 1,
    gapToLeader: leaderPts - row.points,
  }));
}

export function computeConstructorStandings(season: ChampionshipSeason): ConstructorStandingRow[] {
  const driverRows = computeDriverStandings(season);
  const rows: ConstructorStandingRow[] = driverRows.map((dr) => {
    const team = TEAMS.find((t) => t.id === dr.teamId) ?? TEAMS[0];
    return {
      rank: 0,
      teamId: dr.teamId,
      teamName: team.name,
      teamCode: team.code,
      driverCode: dr.driverCode,
      primaryColor: team.primary,
      accentColor: team.accent,
      points: dr.points,
      wins: dr.wins,
      podiums: dr.podiums,
      fastestLaps: dr.fastestLaps,
      bestFinish: dr.bestFinish,
      gapToLeader: 0,
      isPlayer: dr.isPlayer,
    };
  });

  rows.sort(compareStandings);
  const leaderPts = rows[0]?.points ?? 0;
  return rows.map((row, idx) => ({
    ...row,
    rank: idx + 1,
    gapToLeader: leaderPts - row.points,
  }));
}

export function sanitizeChampionshipSeason(raw: unknown): ChampionshipSeason | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || !obj.id) return null;
  if (typeof obj.playerTeamId !== 'string' || !VALID_TEAM_IDS.has(obj.playerTeamId)) return null;
  if (!Array.isArray(obj.rosterTeamIds) || obj.rosterTeamIds.length < 2) return null;

  const rosterTeamIds = obj.rosterTeamIds.filter(
    (id): id is string => typeof id === 'string' && VALID_TEAM_IDS.has(id)
  );
  if (!rosterTeamIds.includes(obj.playerTeamId)) return null;

  if (!Array.isArray(obj.rounds) || obj.rounds.length !== SEASON_CALENDAR.length) return null;

  const rounds: ChampionshipRound[] = [];
  for (let i = 0; i < obj.rounds.length; i++) {
    const r = obj.rounds[i] as Record<string, unknown>;
    if (!r || typeof r !== 'object') return null;
    if (typeof r.circuitId !== 'string' || !VALID_CIRCUITS.has(r.circuitId as CircuitId)) return null;
    if (typeof r.weather !== 'string' || !VALID_WEATHER.has(r.weather as WeatherMode)) return null;
    const completed = Boolean(r.completed);
    const rawResults = Array.isArray(r.results) ? r.results : [];
    const results: RoundDriverResult[] = [];
    for (const entry of rawResults) {
      if (!entry || typeof entry !== 'object') continue;
      const e = entry as Record<string, unknown>;
      if (typeof e.teamId !== 'string' || !VALID_TEAM_IDS.has(e.teamId)) continue;
      if (typeof e.position !== 'number' || !Number.isFinite(e.position)) continue;
      if (typeof e.points !== 'number' || !Number.isFinite(e.points)) continue;
      results.push({
        teamId: e.teamId,
        driverName: typeof e.driverName === 'string' ? e.driverName : e.teamId,
        driverCode: typeof e.driverCode === 'string' ? e.driverCode : 'DRV',
        teamCode: typeof e.teamCode === 'string' ? e.teamCode : 'TM',
        position: e.position,
        points: e.points,
        fastestLap: Boolean(e.fastestLap),
        bestLapMs: typeof e.bestLapMs === 'number' && Number.isFinite(e.bestLapMs) ? e.bestLapMs : null,
        totalTimeMs: typeof e.totalTimeMs === 'number' && Number.isFinite(e.totalTimeMs) ? e.totalTimeMs : 0,
        gapText: typeof e.gapText === 'string' ? e.gapText : '',
        isPlayer: Boolean(e.isPlayer),
      });
    }
    rounds.push({
      roundNumber: i + 1,
      circuitId: r.circuitId as CircuitId,
      weather: r.weather as WeatherMode,
      completed: completed && results.length > 0,
      fastestLapTeamId:
        typeof r.fastestLapTeamId === 'string' && VALID_TEAM_IDS.has(r.fastestLapTeamId)
          ? r.fastestLapTeamId
          : null,
      fastestLapMs:
        typeof r.fastestLapMs === 'number' && Number.isFinite(r.fastestLapMs) ? r.fastestLapMs : null,
      results,
    });
  }

  const difficulty: DifficultyMode =
    typeof obj.difficulty === 'string' && VALID_DIFFICULTY.has(obj.difficulty as DifficultyMode)
      ? (obj.difficulty as DifficultyMode)
      : 'pro';
  const assists: AssistMode =
    typeof obj.assists === 'string' && VALID_ASSISTS.has(obj.assists as AssistMode)
      ? (obj.assists as AssistMode)
      : 'standard';

  return {
    id: obj.id,
    playerTeamId: obj.playerTeamId,
    rosterTeamIds,
    laps: typeof obj.laps === 'number' && Number.isFinite(obj.laps) ? Math.max(1, Math.min(7, Math.round(obj.laps))) : 3,
    difficulty,
    assists,
    rounds,
    createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : new Date().toISOString(),
    completedAt: typeof obj.completedAt === 'string' ? obj.completedAt : null,
  };
}
