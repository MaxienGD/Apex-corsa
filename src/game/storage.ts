import { ChampionshipSeason, sanitizeChampionshipSeason } from './championship';
import { CustomLiveriesMap, sanitizeCustomLiveries } from './livery';
import { createInitialStoryState, sanitizeStoryState, StoryState } from './storyMode';
import { CircuitId, RecordsMap } from './types';

const STORAGE_KEY = 'apex_corsa_records_v1';
const LIVERY_STORAGE_KEY = 'apex_corsa_custom_liveries_v1';
const CHAMPIONSHIP_STORAGE_KEY = 'apex_corsa_championship_v1';
const STORY_STORAGE_KEY = 'apex_corsa_story_v1';

export function loadRecords(): RecordsMap {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as RecordsMap;
  } catch {
    return {};
  }
}

export function saveBestLap(
  circuitId: CircuitId,
  bestLapMs: number,
  teamId: string,
  weather: 'dry' | 'overcast' | 'wet'
): { records: RecordsMap; isNewRecord: boolean } {
  const records = loadRecords();
  const prev = records[circuitId];
  const isNewRecord = !prev || bestLapMs < prev.bestLapMs;
  if (isNewRecord) {
    records[circuitId] = {
      bestLapMs,
      teamId,
      weather,
      date: new Date().toISOString().slice(0, 10),
    };
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    } catch {
      // ignore storage quota errors
    }
  }
  return { records, isNewRecord };
}

export function saveRecordsMap(records: RecordsMap): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch {
    // ignore storage quota errors
  }
}

export function loadCustomLiveries(): CustomLiveriesMap {
  try {
    const raw = window.localStorage.getItem(LIVERY_STORAGE_KEY);
    if (!raw) return {};
    return sanitizeCustomLiveries(JSON.parse(raw));
  } catch {
    return {};
  }
}

export function saveCustomLiveries(map: CustomLiveriesMap): void {
  try {
    const cleaned = sanitizeCustomLiveries(map);
    if (Object.keys(cleaned).length === 0) {
      window.localStorage.removeItem(LIVERY_STORAGE_KEY);
    } else {
      window.localStorage.setItem(LIVERY_STORAGE_KEY, JSON.stringify(cleaned));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function loadChampionship(): ChampionshipSeason | null {
  try {
    const raw = window.localStorage.getItem(CHAMPIONSHIP_STORAGE_KEY);
    if (!raw) return null;
    return sanitizeChampionshipSeason(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveChampionship(season: ChampionshipSeason | null): void {
  try {
    if (!season) {
      window.localStorage.removeItem(CHAMPIONSHIP_STORAGE_KEY);
    } else {
      window.localStorage.setItem(CHAMPIONSHIP_STORAGE_KEY, JSON.stringify(season));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function loadStoryState(): StoryState {
  try {
    const raw = window.localStorage.getItem(STORY_STORAGE_KEY);
    if (!raw) return createInitialStoryState();
    return sanitizeStoryState(JSON.parse(raw));
  } catch {
    return createInitialStoryState();
  }
}

export function saveStoryState(state: StoryState | null): void {
  try {
    if (!state) {
      window.localStorage.removeItem(STORY_STORAGE_KEY);
    } else {
      window.localStorage.setItem(STORY_STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    // ignore storage quota errors
  }
}
