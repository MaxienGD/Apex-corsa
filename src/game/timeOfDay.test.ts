import test from 'node:test';
import assert from 'node:assert/strict';
import { getCircuitById } from './circuits.ts';
import {
  getTimeOfDayAtmosphere,
  resolveEffectiveTimeOfDay,
  TIME_OF_DAY_OPTIONS,
} from './timeOfDay.ts';

test('TIME_OF_DAY_OPTIONS contains all five requested presets in order', () => {
  assert.deepEqual(
    TIME_OF_DAY_OPTIONS.map((o) => o.label),
    ['Sunrise', 'Morning', 'Evening', 'Sunset', 'Night']
  );
});

test('resolveEffectiveTimeOfDay honors explicit selection and circuit defaults', () => {
  assert.equal(resolveEffectiveTimeOfDay('sunset', true, 'night'), 'sunset');
  assert.equal(resolveEffectiveTimeOfDay('morning', true), 'morning');
  assert.equal(resolveEffectiveTimeOfDay(undefined, true), 'night');
  assert.equal(resolveEffectiveTimeOfDay(undefined, false, 'night'), 'night');
  assert.equal(resolveEffectiveTimeOfDay(undefined, false), 'morning');
});

test('getTimeOfDayAtmosphere produces daylight palette for Singapore in morning and night palette for Monza at night', () => {
  const sgp = getCircuitById('singapore').biome;
  const monza = getCircuitById('monza').biome;

  const sgpMorning = getTimeOfDayAtmosphere('morning', sgp);
  assert.equal(sgpMorning.isNight, false);
  assert.ok(sgpMorning.sunIntensity > 2.0);

  const monzaNight = getTimeOfDayAtmosphere('night', monza);
  assert.equal(monzaNight.isNight, true);
  assert.ok(monzaNight.sunIntensity < 1.0);

  const sunset = getTimeOfDayAtmosphere('sunset', monza);
  assert.equal(sunset.isNight, false);
  assert.ok(sunset.sunPos[1] < 50); // low dramatic horizon sun
});
