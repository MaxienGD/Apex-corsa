import type { ChampionshipSeason } from './championship';
import type { StoryState } from './storyMode';

export type EngineType = 'v6' | 'v8' | 'v10' | 'v12';
export type TurboConfig = 'single' | 'double' | 'triple' | 'quad';

export interface AudioSettings {
  exhaustPitch: number; // 0.70 .. 1.40 (default 1.0)
  shiftPopVolume: number; // 0.00 .. 1.50 (default 1.0)
  tireSquealIntensity: number; // 0.00 .. 1.50 (default 1.0)
  engineType: EngineType; // default 'v6'
  turboConfig: TurboConfig; // default 'single'
}

export const AUDIO_SETTINGS_STORAGE_KEY = 'apex_corsa_audio_settings_v1';

export const EXHAUST_PITCH_MIN = 0.7;
export const EXHAUST_PITCH_MAX = 1.4;
export const VOLUME_MIN = 0.0;
export const VOLUME_MAX = 1.5;

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  exhaustPitch: 1.0,
  shiftPopVolume: 1.0,
  tireSquealIntensity: 1.0,
  engineType: 'v6',
  turboConfig: 'single',
};

export interface EngineTypeMeta {
  id: EngineType;
  code: 'V6' | 'V8' | 'V10' | 'V12';
  label: string;
  spec: string;
  summary: string;
  accentHex: string;
  lockedByDefault: boolean;
}

export const ENGINE_TYPE_LIST: readonly EngineTypeMeta[] = [
  {
    id: 'v6',
    code: 'V6',
    label: 'V6 Hybrid',
    spec: '1.6L Turbo Hybrid',
    summary: 'Current 2026 spec · raw turbo whistle & electric MGU-K whine',
    accentHex: '#e10600',
    lockedByDefault: false,
  },
  {
    id: 'v8',
    code: 'V8',
    label: 'V8 Scream',
    spec: '2.4L 18,000 RPM',
    summary: 'Razor-edged metallic howl with crisp high-rev rasp',
    accentHex: '#38bdf8',
    lockedByDefault: false,
  },
  {
    id: 'v10',
    code: 'V10',
    label: 'V10 Legend',
    spec: '3.0L 19,000 RPM',
    summary: 'Iconic soaring brassy wail & explosive shift barks',
    accentHex: '#f59e0b',
    lockedByDefault: true,
  },
  {
    id: 'v12',
    code: 'V12',
    label: 'V12 Icon',
    spec: '3.5L Symphony',
    summary: 'Orchestral multi-harmonic scream from the golden era',
    accentHex: '#a855f7',
    lockedByDefault: true,
  },
];

export const ENGINE_TYPE_META: Record<EngineType, EngineTypeMeta> = {
  v6: ENGINE_TYPE_LIST[0],
  v8: ENGINE_TYPE_LIST[1],
  v10: ENGINE_TYPE_LIST[2],
  v12: ENGINE_TYPE_LIST[3],
};

export interface TurboConfigMeta {
  id: TurboConfig;
  code: '1×' | '2×' | '3×' | '4×';
  label: string;
  shortLabel: string;
  count: 1 | 2 | 3 | 4;
  summary: string;
}

export const TURBO_CONFIG_LIST: readonly TurboConfigMeta[] = [
  {
    id: 'single',
    code: '1×',
    label: 'Single Turbo',
    shortLabel: 'Single',
    count: 1,
    summary: 'Focused classic spool whistle & clean lift-off chirp',
  },
  {
    id: 'double',
    code: '2×',
    label: 'Double Turbo',
    shortLabel: 'Double',
    count: 2,
    summary: 'Twin-detuned harmonic spool with fuller air rush',
  },
  {
    id: 'triple',
    code: '3×',
    label: 'Triple Turbo',
    shortLabel: 'Triple',
    count: 3,
    summary: 'Tri-layered whistle triad & rapid wastegate flutter',
  },
  {
    id: 'quad',
    code: '4×',
    label: 'Quad Turbo',
    shortLabel: 'Quad',
    count: 4,
    summary: 'Hyper-dense quad spool scream & intense multi-chirp flutter',
  },
];

export const TURBO_CONFIG_META: Record<TurboConfig, TurboConfigMeta> = {
  single: TURBO_CONFIG_LIST[0],
  double: TURBO_CONFIG_LIST[1],
  triple: TURBO_CONFIG_LIST[2],
  quad: TURBO_CONFIG_LIST[3],
};

export interface UnlockGoalStatus {
  label: string;
  current: number;
  target: number;
  done: boolean;
}

export interface EngineUnlockStatus {
  engineType: EngineType;
  unlocked: boolean;
  seasonGoal: UnlockGoalStatus | null;
  storyGoal: UnlockGoalStatus | null;
}

export type EngineUnlocksMap = Record<EngineType, EngineUnlockStatus>;

export const V10_SEASON_WINS_TARGET = 1;
export const V10_STORY_CHAPTER1_TARGET = 5;
export const V12_SEASON_WINS_TARGET = 3;
export const V12_STORY_TOTAL_TARGET = 15;

const VALID_ENGINE_TYPES = new Set<EngineType>(['v6', 'v8', 'v10', 'v12']);
const VALID_TURBO_CONFIGS = new Set<TurboConfig>(['single', 'double', 'triple', 'quad']);

function clampNum(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.round(Math.max(min, Math.min(max, n)) * 100) / 100;
}

export function clampAudioSettings(
  partial: Partial<AudioSettings> | null | undefined,
  base: AudioSettings = DEFAULT_AUDIO_SETTINGS
): AudioSettings {
  const src = partial ?? {};
  const engineType =
    src.engineType && VALID_ENGINE_TYPES.has(src.engineType)
      ? src.engineType
      : VALID_ENGINE_TYPES.has(base.engineType)
        ? base.engineType
        : DEFAULT_AUDIO_SETTINGS.engineType;
  const turboConfig =
    src.turboConfig && VALID_TURBO_CONFIGS.has(src.turboConfig)
      ? src.turboConfig
      : VALID_TURBO_CONFIGS.has(base.turboConfig)
        ? base.turboConfig
        : DEFAULT_AUDIO_SETTINGS.turboConfig;

  return {
    exhaustPitch: clampNum(
      src.exhaustPitch !== undefined ? src.exhaustPitch : base.exhaustPitch,
      EXHAUST_PITCH_MIN,
      EXHAUST_PITCH_MAX,
      DEFAULT_AUDIO_SETTINGS.exhaustPitch
    ),
    shiftPopVolume: clampNum(
      src.shiftPopVolume !== undefined ? src.shiftPopVolume : base.shiftPopVolume,
      VOLUME_MIN,
      VOLUME_MAX,
      DEFAULT_AUDIO_SETTINGS.shiftPopVolume
    ),
    tireSquealIntensity: clampNum(
      src.tireSquealIntensity !== undefined ? src.tireSquealIntensity : base.tireSquealIntensity,
      VOLUME_MIN,
      VOLUME_MAX,
      DEFAULT_AUDIO_SETTINGS.tireSquealIntensity
    ),
    engineType,
    turboConfig,
  };
}

export function countSeasonPlayerWins(season: ChampionshipSeason | null | undefined): number {
  if (!season) return 0;
  let wins = 0;
  for (const round of season.rounds) {
    if (!round.completed) continue;
    const won = round.results.some(
      (r) => (r.isPlayer || r.teamId === season.playerTeamId) && r.position === 1
    );
    if (won) wins += 1;
  }
  return wins;
}

export function countStoryCompleted(
  story: StoryState | null | undefined,
  maxEpisodeNumber = 15
): number {
  if (!story || !story.episodes) return 0;
  let count = 0;
  for (let ep = 1; ep <= maxEpisodeNumber; ep++) {
    if (story.episodes[ep]?.completed) {
      count += 1;
    }
  }
  return count;
}

export function computeEngineUnlocks(
  season: ChampionshipSeason | null | undefined,
  story: StoryState | null | undefined
): EngineUnlocksMap {
  const seasonWins = countSeasonPlayerWins(season);
  const ch1Done = countStoryCompleted(story, V10_STORY_CHAPTER1_TARGET);
  const allStoryDone = countStoryCompleted(story, V12_STORY_TOTAL_TARGET);

  const v10SeasonGoal: UnlockGoalStatus = {
    label: 'Win 1 Season race',
    current: Math.min(seasonWins, V10_SEASON_WINS_TARGET),
    target: V10_SEASON_WINS_TARGET,
    done: seasonWins >= V10_SEASON_WINS_TARGET,
  };
  const v10StoryGoal: UnlockGoalStatus = {
    label: 'Finish Story Ch. 1 (Ep 1–5)',
    current: Math.min(ch1Done, V10_STORY_CHAPTER1_TARGET),
    target: V10_STORY_CHAPTER1_TARGET,
    done: ch1Done >= V10_STORY_CHAPTER1_TARGET,
  };

  const v12SeasonGoal: UnlockGoalStatus = {
    label: 'Win 3 Season races',
    current: Math.min(seasonWins, V12_SEASON_WINS_TARGET),
    target: V12_SEASON_WINS_TARGET,
    done: seasonWins >= V12_SEASON_WINS_TARGET,
  };
  const v12StoryGoal: UnlockGoalStatus = {
    label: 'Complete Apex & Ashes (15 Ep)',
    current: Math.min(allStoryDone, V12_STORY_TOTAL_TARGET),
    target: V12_STORY_TOTAL_TARGET,
    done: allStoryDone >= V12_STORY_TOTAL_TARGET,
  };

  return {
    v6: { engineType: 'v6', unlocked: true, seasonGoal: null, storyGoal: null },
    v8: { engineType: 'v8', unlocked: true, seasonGoal: null, storyGoal: null },
    v10: {
      engineType: 'v10',
      unlocked: v10SeasonGoal.done || v10StoryGoal.done,
      seasonGoal: v10SeasonGoal,
      storyGoal: v10StoryGoal,
    },
    v12: {
      engineType: 'v12',
      unlocked: v12SeasonGoal.done || v12StoryGoal.done,
      seasonGoal: v12SeasonGoal,
      storyGoal: v12StoryGoal,
    },
  };
}

export function resolveSelectableEngine(
  desired: EngineType,
  unlocks: EngineUnlocksMap
): EngineType {
  if (unlocks[desired]?.unlocked) return desired;
  return 'v6';
}

export function isDefaultAudioSettings(settings: AudioSettings): boolean {
  return (
    Math.abs(settings.exhaustPitch - DEFAULT_AUDIO_SETTINGS.exhaustPitch) < 0.005 &&
    Math.abs(settings.shiftPopVolume - DEFAULT_AUDIO_SETTINGS.shiftPopVolume) < 0.005 &&
    Math.abs(settings.tireSquealIntensity - DEFAULT_AUDIO_SETTINGS.tireSquealIntensity) < 0.005 &&
    settings.engineType === DEFAULT_AUDIO_SETTINGS.engineType &&
    settings.turboConfig === DEFAULT_AUDIO_SETTINGS.turboConfig
  );
}

export function loadAudioSettings(): AudioSettings {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_AUDIO_SETTINGS };
    }
    const raw = window.localStorage.getItem(AUDIO_SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AUDIO_SETTINGS };
    return clampAudioSettings(JSON.parse(raw) as Partial<AudioSettings>, DEFAULT_AUDIO_SETTINGS);
  } catch {
    return { ...DEFAULT_AUDIO_SETTINGS };
  }
}

export function saveAudioSettings(settings: AudioSettings): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const clean = clampAudioSettings(settings, DEFAULT_AUDIO_SETTINGS);
    window.localStorage.setItem(AUDIO_SETTINGS_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}
