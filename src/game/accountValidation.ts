import { ChampionshipSeason, sanitizeChampionshipSeason } from './championship';
import { CustomLiveriesMap, sanitizeCustomLiveries } from './livery';
import {
  createInitialStoryState,
  sanitizeStoryState,
  StoryState,
  getCompletedEpisodesCount,
} from './storyMode';
import { CircuitId, RecordsMap } from './types';

// Exact schema constraints synchronized with firebase-blueprint.json and firestore.rules
export const ACCOUNT_ID_REGEX = /^[a-zA-Z0-9_\-]+$/;
export const USERNAME_MIN_LENGTH = 1;
export const USERNAME_MAX_LENGTH = 18;
export const USERNAME_REGEX = /^[a-zA-Z0-9 _\-]+$/;
export const MAX_RECORDS_COUNT = 16;
export const MAX_LIVERIES_COUNT = 20;
export const MAX_STORY_EPISODES_COUNT = 15;

export interface AccountProgressPayload {
  username: string;
  records: RecordsMap;
  customLiveries: CustomLiveriesMap;
  storyState: StoryState;
  championship: ChampionshipSeason | null;
}

export interface UsernameValidationResult {
  valid: boolean;
  value: string;
  error: string | null;
}

export function validateUsernameInput(raw: string): UsernameValidationResult {
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (trimmed.length < USERNAME_MIN_LENGTH) {
    return { valid: false, value: '', error: 'Enter a username.' };
  }
  if (trimmed.length > USERNAME_MAX_LENGTH) {
    return {
      valid: false,
      value: trimmed.slice(0, USERNAME_MAX_LENGTH),
      error: `Keep it under ${USERNAME_MAX_LENGTH} characters.`,
    };
  }
  if (!USERNAME_REGEX.test(trimmed)) {
    return {
      valid: false,
      value: trimmed,
      error: 'Use only letters, numbers, spaces, _ or -.',
    };
  }
  return { valid: true, value: trimmed, error: null };
}

export function deriveInitialUsername(
  existingUsername: string | null | undefined,
  displayName: string | null | undefined
): string {
  if (existingUsername && existingUsername.trim().toLowerCase() !== 'rook') {
    const check = validateUsernameInput(existingUsername);
    if (check.valid) return check.value;
  }
  if (displayName) {
    const cleaned = displayName
      .replace(/[^a-zA-Z0-9 _\-]/g, '')
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, USERNAME_MAX_LENGTH);
    const check = validateUsernameInput(cleaned);
    if (check.valid) return check.value;
  }
  return 'Driver';
}

export function sanitizeRecordsForCloud(raw: unknown): RecordsMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: RecordsMap = {};
  let count = 0;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= MAX_RECORDS_COUNT) break;
    if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
    const entry = v as Record<string, unknown>;
    const bestLapMs = entry.bestLapMs;
    const teamId = entry.teamId;
    const weather = entry.weather;
    const date = entry.date;
    if (
      typeof bestLapMs === 'number' &&
      Number.isFinite(bestLapMs) &&
      bestLapMs > 0 &&
      typeof teamId === 'string' &&
      teamId.length > 0 &&
      teamId.length <= 40 &&
      (weather === 'dry' || weather === 'overcast' || weather === 'wet') &&
      typeof date === 'string' &&
      date.length <= 32
    ) {
      result[k as CircuitId] = { bestLapMs, teamId, weather, date };
      count++;
    }
  }
  return result;
}

export function sanitizeProgressPayload(input: Partial<AccountProgressPayload>): AccountProgressPayload {
  const usernameCheck = validateUsernameInput(input.username ?? '');
  const username = usernameCheck.valid ? usernameCheck.value : 'Driver';
  const records = sanitizeRecordsForCloud(input.records);
  const customLiveriesRaw = sanitizeCustomLiveries(input.customLiveries);
  const customLiveries: CustomLiveriesMap = {};
  let liveryCount = 0;
  for (const [teamId, colors] of Object.entries(customLiveriesRaw)) {
    if (liveryCount >= MAX_LIVERIES_COUNT) break;
    customLiveries[teamId] = colors;
    liveryCount++;
  }
  const baseStory = input.storyState
    ? sanitizeStoryState(input.storyState)
    : createInitialStoryState(username);
  const trimmedEpisodes: StoryState['episodes'] = {};
  let epCount = 0;
  for (const [k, v] of Object.entries(baseStory.episodes)) {
    if (epCount >= MAX_STORY_EPISODES_COUNT) break;
    const num = Number(k);
    if (Number.isInteger(num) && num >= 1 && num <= MAX_STORY_EPISODES_COUNT) {
      trimmedEpisodes[num] = v;
      epCount++;
    }
  }
  const storyState: StoryState = {
    playerUsername: username,
    loyalty: Math.max(0, Math.min(100, Math.round(baseStory.loyalty))),
    respect: Math.max(0, Math.min(100, Math.round(baseStory.respect))),
    selectedEpisode: Math.max(1, Math.min(MAX_STORY_EPISODES_COUNT, Math.round(baseStory.selectedEpisode))),
    episodes: trimmedEpisodes,
  };
  const championship = input.championship ? sanitizeChampionshipSeason(input.championship) : null;
  return {
    username,
    records,
    customLiveries,
    storyState,
    championship,
  };
}

/**
 * Merges local guest progress and cloud account progress without losing faster lap times
 * or completed story episodes when signing in on a new or existing device.
 */
export function mergeProgress(
  local: AccountProgressPayload,
  cloud: AccountProgressPayload
): AccountProgressPayload {
  const mergedRecords: RecordsMap = { ...sanitizeRecordsForCloud(cloud.records) };
  for (const [circuitId, localRec] of Object.entries(sanitizeRecordsForCloud(local.records))) {
    const cid = circuitId as CircuitId;
    const cloudRec = mergedRecords[cid];
    if (!cloudRec || (localRec && localRec.bestLapMs < cloudRec.bestLapMs)) {
      mergedRecords[cid] = localRec;
    }
  }

  const mergedLiveries: CustomLiveriesMap = {
    ...sanitizeCustomLiveries(local.customLiveries),
    ...sanitizeCustomLiveries(cloud.customLiveries),
  };

  const cloudCompleted = getCompletedEpisodesCount(cloud.storyState);
  const localCompleted = getCompletedEpisodesCount(local.storyState);
  const preferredStory = cloudCompleted >= localCompleted ? cloud.storyState : local.storyState;

  const username = validateUsernameInput(cloud.username).valid
    ? cloud.username
    : validateUsernameInput(local.username).valid
      ? local.username
      : 'Driver';

  const championship = cloud.championship ?? local.championship ?? null;

  return sanitizeProgressPayload({
    username,
    records: mergedRecords,
    customLiveries: mergedLiveries,
    storyState: { ...preferredStory, playerUsername: username },
    championship,
  });
}

export function buildProgressFingerprint(payload: AccountProgressPayload): string {
  return JSON.stringify({
    u: payload.username,
    r: payload.records,
    l: payload.customLiveries,
    s: payload.storyState,
    c: payload.championship,
  });
}
