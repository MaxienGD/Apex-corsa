import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWeatherTimeline,
  computeDynamicGripMultiplier,
  evaluateDynamicWeather,
} from './dynamicWeather.ts';

test('buildWeatherTimeline static mode locks weather constant', () => {
  const tl = buildWeatherTimeline('dry', 42, false);
  const early = evaluateDynamicWeather(tl, 0.1);
  const mid = evaluateDynamicWeather(tl, 0.5);
  const late = evaluateDynamicWeather(tl, 0.9);
  assert.equal(early.mode, 'dry');
  assert.equal(mid.mode, 'dry');
  assert.equal(late.mode, 'dry');
  assert.equal(mid.rainIntensity, 0);
});

test('dynamic dry start transitions smoothly into wet shower mid-race', () => {
  const tl = buildWeatherTimeline('dry', 0, true);
  const start = evaluateDynamicWeather(tl, 0.0);
  const shower = evaluateDynamicWeather(tl, 0.55);
  const finish = evaluateDynamicWeather(tl, 0.99);
  assert.equal(start.mode, 'dry');
  assert.equal(shower.mode, 'wet');
  assert.ok(shower.rainIntensity > 0.5);
  assert.ok(finish.wetness < shower.wetness);
});

test('computeDynamicGripMultiplier drops continuously from dry to wet', () => {
  const dry = computeDynamicGripMultiplier(0, 0);
  const damp = computeDynamicGripMultiplier(0.5, 0.5);
  const wet = computeDynamicGripMultiplier(1, 1);
  assert.ok(dry > damp);
  assert.ok(damp > wet);
  assert.ok(dry <= 1.0 && wet >= 0.8);
});
