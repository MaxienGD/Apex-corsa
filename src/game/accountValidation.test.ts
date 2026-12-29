import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildProgressFingerprint,
  deriveInitialUsername,
  mergeProgress,
  sanitizeProgressPayload,
  USERNAME_MAX_LENGTH,
  validateUsernameInput,
} from './accountValidation';
import { createInitialStoryState } from './storyMode';

test('validateUsernameInput accepts clean names and rejects invalid or oversized ones', () => {
  assert.equal(validateUsernameInput('Max_Verstappen').valid, true);
  assert.equal(validateUsernameInput('L. Hamilton').valid, false);
  assert.equal(validateUsernameInput('<script>').valid, false);
  assert.equal(validateUsernameInput('   ').valid, false);
  assert.equal(validateUsernameInput('A'.repeat(USERNAME_MAX_LENGTH + 1)).valid, false);
  assert.equal(validateUsernameInput('  Apex   Driver  ').value, 'Apex Driver');
});

test('deriveInitialUsername prefers non-default existing name or sanitized display name', () => {
  assert.equal(deriveInitialUsername('Rook', 'Alex Rivera!'), 'Alex Rivera');
  assert.equal(deriveInitialUsername('SpeedKing', 'Alex Rivera'), 'SpeedKing');
  assert.equal(deriveInitialUsername('', '@@@'), 'Driver');
});

test('sanitizeProgressPayload strips invalid records, clamps story stats, and enforces limits', () => {
  const dirtyRecords: Record<string, unknown> = {
    monza: { bestLapMs: 78500, teamId: 'rosso', weather: 'dry', date: '2026-12-27' },
    bad1: { bestLapMs: -5, teamId: 'rosso', weather: 'dry', date: '2026-12-27' },
    bad2: { bestLapMs: 80000, teamId: 'rosso', weather: 'tornado', date: '2026-12-27' },
  };
  const payload = sanitizeProgressPayload({
    username: 'Bad<Name>',
    records: dirtyRecords as never,
    customLiveries: { rosso: { primary: '#ff0000', secondary: 'not-a-hex' } },
    storyState: {
      ...createInitialStoryState('Bad'),
      loyalty: 240,
      respect: -15,
      selectedEpisode: 99,
    },
    championship: null,
  });

  assert.equal(payload.username, 'Driver');
  assert.ok(payload.records.monza);
  assert.equal(Object.keys(payload.records).length, 1);
  assert.equal(payload.customLiveries.rosso?.primary, '#ff0000');
  assert.equal(payload.customLiveries.rosso?.secondary, undefined);
  assert.equal(payload.storyState.loyalty, 100);
  assert.equal(payload.storyState.respect, 0);
  assert.equal(payload.storyState.selectedEpisode, 15);
  assert.equal(payload.storyState.playerUsername, 'Driver');
});

test('mergeProgress keeps faster lap times and higher story completion across devices', () => {
  const localStory = createInitialStoryState('LocalAce');
  localStory.episodes[1] = {
    completed: true,
    bestFinish: 2,
    choiceKey: 'A',
    targetMet: true,
    completedAt: '2026-12-20',
  };

  const cloudStory = createInitialStoryState('CloudAce');
  cloudStory.episodes[1] = {
    completed: true,
    bestFinish: 1,
    choiceKey: 'A',
    targetMet: true,
    completedAt: '2026-12-21',
  };
  cloudStory.episodes[2] = {
    completed: true,
    bestFinish: 3,
    choiceKey: 'B',
    targetMet: true,
    completedAt: '2026-12-22',
  };

  const local = sanitizeProgressPayload({
    username: 'LocalAce',
    records: {
      monza: { bestLapMs: 76000, teamId: 'bull', weather: 'dry', date: '2026-12-25' },
      spa: { bestLapMs: 102000, teamId: 'rosso', weather: 'wet', date: '2026-12-26' },
    },
    customLiveries: { bull: { primary: '#0a1f63' } },
    storyState: localStory,
    championship: null,
  });

  const cloud = sanitizeProgressPayload({
    username: 'CloudAce',
    records: {
      monza: { bestLapMs: 78500, teamId: 'rosso', weather: 'dry', date: '2026-12-21' },
      monaco: { bestLapMs: 71200, teamId: 'silver', weather: 'dry', date: '2026-12-22' },
    },
    customLiveries: { rosso: { accent: '#facc15' } },
    storyState: cloudStory,
    championship: null,
  });

  const merged = mergeProgress(local, cloud);
  assert.equal(merged.username, 'CloudAce');
  assert.equal(merged.records.monza?.bestLapMs, 76000);
  assert.equal(merged.records.spa?.bestLapMs, 102000);
  assert.equal(merged.records.monaco?.bestLapMs, 71200);
  assert.equal(merged.customLiveries.bull?.primary, '#0a1f63');
  assert.equal(merged.customLiveries.rosso?.accent, '#facc15');
  assert.equal(merged.storyState.episodes[2]?.completed, true);
  assert.equal(merged.storyState.playerUsername, 'CloudAce');
  assert.equal(buildProgressFingerprint(merged), buildProgressFingerprint(merged));
});
