import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BASE_PIT_STOP_SEC,
  clampWingLevel,
  computeAeroEffects,
  computeAverageTireWear,
  estimatePitStopDurationSec,
  formatStopTime,
  isTrackInPitBoxTrigger,
  isTrackInPitWindow,
} from './pitStrategy';

test('clampWingLevel bounds values cleanly between 1 and 10', () => {
  assert.equal(clampWingLevel(-2), 1);
  assert.equal(clampWingLevel(0), 1);
  assert.equal(clampWingLevel(5.6), 6);
  assert.equal(clampWingLevel(15), 10);
  assert.equal(clampWingLevel(Number.NaN), 5);
});

test('computeAeroEffects balances downforce, drag, top speed, and turn-in', () => {
  const neutral = computeAeroEffects({ frontWing: 5, rearWing: 5 });
  assert.equal(neutral.balanceLabel, 'Neutral');
  assert.equal(neutral.topSpeedDeltaKmh, 0);
  assert.equal(neutral.downforceMult, 1);

  const highDf = computeAeroEffects({ frontWing: 9, rearWing: 9 });
  assert.ok(highDf.downforceMult > neutral.downforceMult);
  assert.ok(highDf.dragMult > neutral.dragMult);
  assert.ok(highDf.topSpeedDeltaKmh < 0);

  const lowDrag = computeAeroEffects({ frontWing: 2, rearWing: 2 });
  assert.ok(lowDrag.topSpeedDeltaKmh > 0);
  assert.ok(lowDrag.dragMult < neutral.dragMult);

  const oversteer = computeAeroEffects({ frontWing: 8, rearWing: 4 });
  assert.equal(oversteer.balanceLabel, 'Oversteer');
  assert.ok(oversteer.turnInMult > 1);

  const understeer = computeAeroEffects({ frontWing: 3, rearWing: 7 });
  assert.equal(understeer.balanceLabel, 'Understeer');
  assert.ok(understeer.turnInMult < 1);
});

test('estimatePitStopDurationSec adds time penalty per wing click changed', () => {
  assert.equal(
    estimatePitStopDurationSec({ frontWing: 5, rearWing: 5 }, { frontWing: 5, rearWing: 5 }),
    BASE_PIT_STOP_SEC
  );
  assert.equal(
    estimatePitStopDurationSec({ frontWing: 5, rearWing: 5 }, { frontWing: 7, rearWing: 5 }),
    BASE_PIT_STOP_SEC + 0.5
  );
  assert.equal(
    estimatePitStopDurationSec({ frontWing: 2, rearWing: 8 }, { frontWing: 6, rearWing: 6 }),
    BASE_PIT_STOP_SEC + 1.5
  );
});

test('pit window and box trigger match wrap-around pit straight', () => {
  assert.equal(isTrackInPitWindow(0.94), true);
  assert.equal(isTrackInPitWindow(0.02), true);
  assert.equal(isTrackInPitWindow(0.5), false);
  assert.equal(isTrackInPitBoxTrigger(0.94), true);
  assert.equal(isTrackInPitBoxTrigger(0.82), false);
});

test('average wear and stop time formatting behave cleanly', () => {
  assert.equal(computeAverageTireWear([80, 76, 72, 72]), 75);
  assert.equal(formatStopTime(2.65), '2.65s');
  assert.equal(formatStopTime(null), '--.--s');
});
