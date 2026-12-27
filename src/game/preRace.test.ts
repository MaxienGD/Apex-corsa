import test from 'node:test';
import assert from 'node:assert/strict';
import { getPreRaceState, PRE_RACE_TIMINGS } from './preRace';

test('pre-race map overview spans 0..5.0s with cars held and camera active', () => {
  const s = getPreRaceState(2.2, true);
  assert.equal(s.phase, 'map');
  assert.equal(s.countdownNumber, null);
  assert.equal(s.racing, false);
  assert.equal(s.cameraActive, true);
  assert.equal(s.lightsCount, 0);
  assert.equal(PRE_RACE_TIMINGS.mapEnd, 5.0);
});

test('pre-race starting grid overview spans 5.0..7.0s (2 seconds)', () => {
  const g = getPreRaceState(5.6, true);
  assert.equal(g.phase, 'grid');
  assert.equal(g.countdownNumber, null);
  assert.equal(g.racing, false);
  assert.equal(g.cameraActive, true);
  assert.equal(g.lightsCount, 0);
  assert.equal(PRE_RACE_TIMINGS.gridEnd - PRE_RACE_TIMINGS.mapEnd, 2.0);
});

test('countdown cycles cleanly through 3, 2, 1 over 7.0..10.0s before GO', () => {
  const c3 = getPreRaceState(PRE_RACE_TIMINGS.gridEnd + 0.2, true);
  assert.equal(c3.phase, 'count3');
  assert.equal(c3.countdownNumber, 3);
  assert.equal(c3.racing, false);
  assert.ok(c3.lightsCount >= 1 && c3.lightsCount <= 2);

  const c2 = getPreRaceState(PRE_RACE_TIMINGS.count3End + 0.6, true);
  assert.equal(c2.phase, 'count2');
  assert.equal(c2.countdownNumber, 2);
  assert.equal(c2.racing, false);
  assert.equal(c2.lightsCount, 4);

  const c1 = getPreRaceState(PRE_RACE_TIMINGS.count2End + 0.5, true);
  assert.equal(c1.phase, 'count1');
  assert.equal(c1.countdownNumber, 1);
  assert.equal(c1.racing, false);
  assert.equal(c1.lightsCount, 5);
  assert.equal(c1.cameraActive, true);

  const go = getPreRaceState(PRE_RACE_TIMINGS.count1End + 0.1, true);
  assert.equal(go.phase, 'go');
  assert.equal(go.racing, true);
  assert.equal(go.lightsCount, 0);
  assert.equal(go.cameraActive, false);

  const done = getPreRaceState(PRE_RACE_TIMINGS.goEnd + 0.5, true);
  assert.equal(done.phase, 'none');
  assert.equal(done.racing, true);
});

test('pre-race total countdown release occurs at exactly 10 seconds', () => {
  assert.equal(PRE_RACE_TIMINGS.count1End, 10.0);
});
