import test from 'node:test';
import assert from 'node:assert/strict';
import { getCircuitById } from './circuits.ts';
import { buildTrackData } from './trackMath.ts';
import { createCarAtGrid, stepCarPhysics } from './physics.ts';
import {
  formatPerfDelta,
  getEffectiveTrackTempC,
  getTimeOfDayAtmosphere,
  getTimeOfDayPerformance,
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

test('getTimeOfDayPerformance models cold dense air power vs hot sticky track grip and wear', () => {
  const morning = getTimeOfDayPerformance('morning');
  const night = getTimeOfDayPerformance('night');
  const evening = getTimeOfDayPerformance('evening');
  const sunset = getTimeOfDayPerformance('sunset');

  assert.equal(morning.gripMult, 1.0);
  assert.equal(morning.powerMult, 1.0);
  assert.ok(night.powerMult > morning.powerMult && night.maxSpeedDeltaKmh > 0);
  assert.ok(night.gripMult < morning.gripMult && night.wearMult < morning.wearMult);
  assert.ok(evening.gripMult > morning.gripMult && evening.wearMult > morning.wearMult);
  assert.ok(evening.powerMult < morning.powerMult);
  assert.ok(sunset.gripMult > morning.gripMult && sunset.powerMult > morning.powerMult);
  assert.equal(getEffectiveTrackTempC('night', 'wet'), 10);
  assert.equal(formatPerfDelta(1.055), '+5.5%');
  assert.equal(formatPerfDelta(0.915), '-8.5%');
  assert.equal(formatPerfDelta(1.0), '0%');
});

test('stepCarPhysics applies time-of-day speed, tire temperature, and wear differences', () => {
  const track = buildTrackData(getCircuitById('monza'));
  const makeCar = () =>
    createCarAtGrid(track, 0, {
      id: 'p',
      isPlayer: true,
      teamId: 'rosso',
      driverName: 'Test',
      driverCode: 'TST',
      teamCode: 'ROS',
      color: '#dc0f16',
      compound: 'soft',
    });

  const nightCar = makeCar();
  const eveningCar = makeCar();
  const dt = 0.02;

  for (let i = 0; i < 650; i++) {
    stepCarPhysics(
      nightCar,
      { throttle: 1, brake: 0, steer: 0.12, drs: false, ers: false },
      track,
      dt,
      { weather: 'dry', assists: 'pro', totalLaps: 3, racing: true, timeOfDay: 'night' }
    );
    stepCarPhysics(
      eveningCar,
      { throttle: 1, brake: 0, steer: 0.12, drs: false, ers: false },
      track,
      dt,
      { weather: 'dry', assists: 'pro', totalLaps: 3, racing: true, timeOfDay: 'evening' }
    );
  }

  assert.ok(nightCar.speed > eveningCar.speed, `Night (${nightCar.speed}) should be faster than Evening (${eveningCar.speed})`);
  assert.ok(eveningCar.tireTemp[0] > nightCar.tireTemp[0], 'Evening tires should run hotter than Night tires');
  assert.ok(eveningCar.tireWear[0] < nightCar.tireWear[0], 'Evening tires should degrade faster than Night tires');
});
