import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildQualifyingAiTimes,
  computeRacingLineProfile,
  createInitialRaceControlState,
  getRacingLineColor,
  rankQualifyingGrid,
  stepRaceControl,
  triggerRaceControlIncident,
} from './raceControl';

test('one-shot qualifying generates deterministic AI times and ranks player into earned grid slot', () => {
  const ai = buildQualifyingAiTimes(2200, 'pro', [
    {
      id: 'ai_1',
      name: 'Fast AI',
      surname: 'Fast',
      code: 'FST',
      teamCode: 'RBR',
      color: '#0a1f63',
      compound: 'soft',
      aiSkill: 1.03,
    },
    {
      id: 'ai_2',
      name: 'Mid AI',
      surname: 'Mid',
      code: 'MID',
      teamCode: 'FER',
      color: '#e01b22',
      compound: 'soft',
      aiSkill: 0.96,
    },
  ]);

  assert.equal(ai.length, 2);
  assert.ok(ai[0].lapTimeMs < ai[1].lapTimeMs);

  const midTime = Math.round((ai[0].lapTimeMs + ai[1].lapTimeMs) / 2);
  const ranked = rankQualifyingGrid(
    {
      id: 'player',
      name: 'You',
      surname: 'You',
      code: 'YOU',
      teamCode: 'MER',
      color: '#00d2be',
      compound: 'soft',
      isPlayer: true,
      lapTimeMs: midTime,
    },
    ai
  );

  assert.equal(ranked.playerPosition, 2);
  assert.equal(ranked.playerGridSlot, 1);
  assert.equal(ranked.standings[0].gapToPoleText, 'POLE');
  assert.match(ranked.standings[1].gapToPoleText, /^\+\d+\.\d{3}s$/);
});

test('safety car / VSC deploys, flags over-delta speed, warns ending, and returns to green', () => {
  let rc = createInitialRaceControlState();
  rc = triggerRaceControlIncident(rc, 'sc', 'Debris on Track', 0.25);
  assert.equal(rc.flag, 'sc');
  assert.equal(rc.triggeredCount, 1);

  const over = stepRaceControl(rc, 1.0, {
    enabled: true,
    raceProgress: 0.45,
    totalLaps: 3,
    playerSpeedKmh: 240,
    leaderProgress: 0.28,
    severePlayerIncident: false,
  });
  assert.equal(over.next.overDelta, true);

  const ending = stepRaceControl(over.next, 16.0, {
    enabled: true,
    raceProgress: 0.52,
    totalLaps: 3,
    playerSpeedKmh: 150,
    leaderProgress: 0.4,
    severePlayerIncident: false,
  });
  assert.equal(ending.next.flag, 'ending');

  const green = stepRaceControl(ending.next, 3.0, {
    enabled: true,
    raceProgress: 0.55,
    totalLaps: 3,
    playerSpeedKmh: 150,
    leaderProgress: 0.45,
    severePlayerIncident: false,
  });
  assert.equal(green.next.flag, 'green');
  assert.equal(green.justWentGreen, true);
});

test('racing line profile lowers target speed before sharp corners and shifts green -> amber -> red', () => {
  const loop: Array<{ x: number; y: number; z: number }> = [];
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    loop.push({ x: Math.cos(a) * 180, y: 0, z: Math.sin(a) * 90 });
  }
  const dry = computeRacingLineProfile(loop, 0);
  const wet = computeRacingLineProfile(loop, 1);
  assert.equal(dry.length, loop.length);
  const minDry = Math.min(...dry.map((p) => p.targetSpeedMs));
  const minWet = Math.min(...wet.map((p) => p.targetSpeedMs));
  assert.ok(minWet < minDry, 'wet track should reduce recommended corner speed');

  const green = getRacingLineColor(35, 55);
  const red = getRacingLineColor(75, 45);
  assert.ok(green[1] > green[0], 'flat-out section should be green-dominant');
  assert.ok(red[0] > red[1] * 2, 'hard braking section should be red-dominant');
});
