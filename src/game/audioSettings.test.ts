import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clampAudioSettings,
  computeEngineUnlocks,
  DEFAULT_AUDIO_SETTINGS,
  ENGINE_TYPE_LIST,
  isDefaultAudioSettings,
  resolveSelectableEngine,
  TURBO_CONFIG_LIST,
} from './audioSettings';
import { createChampionshipSeason, ChampionshipSeason } from './championship';
import { createInitialStoryState, StoryState } from './storyMode';

test('default audio settings start on V6 Hybrid and single turbo at 100%', () => {
  assert.equal(DEFAULT_AUDIO_SETTINGS.engineType, 'v6');
  assert.equal(DEFAULT_AUDIO_SETTINGS.turboConfig, 'single');
  assert.equal(DEFAULT_AUDIO_SETTINGS.exhaustPitch, 1.0);
  assert.equal(DEFAULT_AUDIO_SETTINGS.shiftPopVolume, 1.0);
  assert.equal(DEFAULT_AUDIO_SETTINGS.tireSquealIntensity, 1.0);
  assert.equal(isDefaultAudioSettings(DEFAULT_AUDIO_SETTINGS), true);
  assert.deepEqual(
    ENGINE_TYPE_LIST.map((e) => e.id),
    ['v6', 'v8', 'v10', 'v12']
  );
  assert.deepEqual(
    TURBO_CONFIG_LIST.map((t) => t.id),
    ['single', 'double', 'triple', 'quad']
  );
});

test('clampAudioSettings bounds numeric ranges and rejects invalid enums', () => {
  const clamped = clampAudioSettings({
    exhaustPitch: 99,
    shiftPopVolume: -2,
    tireSquealIntensity: 2.5,
    engineType: 'v99' as never,
    turboConfig: 'hexa' as never,
  });
  assert.equal(clamped.exhaustPitch, 1.4);
  assert.equal(clamped.shiftPopVolume, 0.0);
  assert.equal(clamped.tireSquealIntensity, 1.5);
  assert.equal(clamped.engineType, 'v6');
  assert.equal(clamped.turboConfig, 'single');
});

test('fresh player has V6 and V8 unlocked, V10 and V12 locked', () => {
  const unlocks = computeEngineUnlocks(null, createInitialStoryState());
  assert.equal(unlocks.v6.unlocked, true);
  assert.equal(unlocks.v8.unlocked, true);
  assert.equal(unlocks.v10.unlocked, false);
  assert.equal(unlocks.v12.unlocked, false);
  assert.equal(resolveSelectableEngine('v10', unlocks), 'v6');
  assert.equal(resolveSelectableEngine('v12', unlocks), 'v6');
  assert.equal(resolveSelectableEngine('v8', unlocks), 'v8');
});

function makeSeasonWithWins(wins: number): ChampionshipSeason {
  const season = createChampionshipSeason({
    playerTeamId: 'rosso',
    laps: 3,
    difficulty: 'pro',
    assists: 'standard',
  });
  for (let i = 0; i < wins; i++) {
    season.rounds[i].completed = true;
    season.rounds[i].results = [
      {
        teamId: 'rosso',
        driverName: 'Player',
        driverCode: 'BEL',
        teamCode: 'FER',
        position: 1,
        points: 25,
        fastestLap: false,
        bestLapMs: 80000,
        totalTimeMs: 240000,
        gapText: 'WINNER',
        isPlayer: true,
      },
    ];
  }
  return season;
}

function makeStoryWithCompleted(count: number): StoryState {
  const story = createInitialStoryState();
  for (let ep = 1; ep <= count; ep++) {
    story.episodes[ep] = {
      completed: true,
      bestFinish: 1,
      choiceKey: 'A',
      targetMet: true,
      completedAt: '2026-12-31T00:00:00.000Z',
    };
  }
  return story;
}

test('season wins unlock V10 at 1 win and V12 at 3 wins', () => {
  const oneWin = computeEngineUnlocks(makeSeasonWithWins(1), createInitialStoryState());
  assert.equal(oneWin.v10.unlocked, true);
  assert.equal(oneWin.v10.seasonGoal?.done, true);
  assert.equal(oneWin.v12.unlocked, false);
  assert.equal(oneWin.v12.seasonGoal?.current, 1);
  assert.equal(resolveSelectableEngine('v10', oneWin), 'v10');

  const threeWins = computeEngineUnlocks(makeSeasonWithWins(3), createInitialStoryState());
  assert.equal(threeWins.v12.unlocked, true);
  assert.equal(threeWins.v12.seasonGoal?.done, true);
  assert.equal(resolveSelectableEngine('v12', threeWins), 'v12');
});

test('story progress unlocks V10 after Chapter 1 (5 ep) and V12 after all 15 episodes', () => {
  const ch1 = computeEngineUnlocks(null, makeStoryWithCompleted(5));
  assert.equal(ch1.v10.unlocked, true);
  assert.equal(ch1.v10.storyGoal?.done, true);
  assert.equal(ch1.v12.unlocked, false);
  assert.equal(ch1.v12.storyGoal?.current, 5);

  const allEp = computeEngineUnlocks(null, makeStoryWithCompleted(15));
  assert.equal(allEp.v12.unlocked, true);
  assert.equal(allEp.v12.storyGoal?.done, true);
});
