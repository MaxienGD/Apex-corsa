import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeShiftLights,
  detectShiftDirection,
  SHIFT_LED_COUNT,
} from './shiftLights.ts';

test('computeShiftLights keeps LEDs idle below active powerband and scales smoothly across green/red/cyan', () => {
  const idle = computeShiftLights(0.2, 1);
  assert.equal(idle.zone, 'idle');
  assert.equal(idle.litCount, 0);
  assert.equal(idle.isShiftPoint, false);
  assert.equal(idle.leds.length, SHIFT_LED_COUNT);

  const green = computeShiftLights(0.45, 2);
  assert.equal(green.zone, 'green');
  assert.ok(green.litCount >= 1 && green.litCount <= 5);

  const red = computeShiftLights(0.68, 3);
  assert.equal(red.zone, 'red');
  assert.ok(red.litCount >= 6 && red.litCount <= 10);

  const cyan = computeShiftLights(0.86, 4);
  assert.equal(cyan.zone, 'cyan');
  assert.ok(cyan.litCount >= 11 && cyan.litCount <= 15);
  assert.equal(cyan.isShiftPoint, false);
});

test('computeShiftLights triggers shift-now state at high RPM in forward gears only', () => {
  const shift = computeShiftLights(0.95, 5);
  assert.equal(shift.isShiftPoint, true);
  assert.equal(shift.zone, 'shift');
  assert.equal(shift.litCount, SHIFT_LED_COUNT);
  assert.ok(shift.leds.every((l) => l.lit && l.intensity === 1));

  const neutralRev = computeShiftLights(0.98, 0);
  assert.equal(neutralRev.isShiftPoint, false);
});

test('computeShiftLights interpolates intermediate LED intensity smoothly', () => {
  const state = computeShiftLights(0.55, 2);
  const partial = state.leds.find((l) => l.intensity > 0 && l.intensity < 1);
  assert.ok(partial, 'Expected a smooth partially illuminated leading LED');
});

test('detectShiftDirection identifies upshift, downshift, and ignores neutral/reverse transitions', () => {
  assert.equal(detectShiftDirection(2, 3), 'up');
  assert.equal(detectShiftDirection(5, 3), 'down');
  assert.equal(detectShiftDirection(4, 4), null);
  assert.equal(detectShiftDirection(0, 1), null);
  assert.equal(detectShiftDirection(-1, 1), null);
  assert.equal(detectShiftDirection(1, 0), null);
});
