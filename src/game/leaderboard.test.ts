import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeLeaderboardRank,
  formatLeaderboardGap,
  sanitizeLeaderboardEntryInput,
} from './leaderboardValidation.ts';

test('sanitizeLeaderboardEntryInput enforces bounds and cleans valid submissions', () => {
  const ok = sanitizeLeaderboardEntryInput({
    uid: 'user_123',
    circuitId: 'singapore',
    username: '  Apex Driver  ',
    bestLapMs: 74234.6,
    teamId: 'bull',
    weather: 'dry',
  });
  assert.ok(ok);
  assert.equal(ok.username, 'Apex Driver');
  assert.equal(ok.bestLapMs, 74235);

  // Too fast (cheated) lap rejected
  assert.equal(
    sanitizeLeaderboardEntryInput({
      uid: 'user_123',
      circuitId: 'monza',
      username: 'Cheater',
      bestLapMs: 4200,
      teamId: 'bull',
      weather: 'dry',
    }),
    null
  );
  // Invalid username characters rejected
  assert.equal(
    sanitizeLeaderboardEntryInput({
      uid: 'user_123',
      circuitId: 'monza',
      username: 'Bad<Script>',
      bestLapMs: 65000,
      teamId: 'bull',
      weather: 'dry',
    }),
    null
  );
});

test('computeLeaderboardRank and formatLeaderboardGap behave cleanly', () => {
  const entries = [
    { uid: 'a', circuitId: 'monza' as const, username: 'One', bestLapMs: 61000, teamId: 'rosso', weather: 'dry' as const, updatedAtMs: 1 },
    { uid: 'b', circuitId: 'monza' as const, username: 'Two', bestLapMs: 61452, teamId: 'bull', weather: 'wet' as const, updatedAtMs: 2 },
  ];
  assert.equal(computeLeaderboardRank(entries, 'a'), 1);
  assert.equal(computeLeaderboardRank(entries, 'b'), 2);
  assert.equal(computeLeaderboardRank(entries, 'c'), null);
  assert.equal(formatLeaderboardGap(61000, 61000), 'LEADER');
  assert.equal(formatLeaderboardGap(61452, 61000), '+0.452');
});
