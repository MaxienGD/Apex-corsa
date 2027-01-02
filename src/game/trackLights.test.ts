import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeReactiveCarShadow,
  computeTrackLightFixtures,
  computeTrackLightProfile,
  selectNearestTrackLights,
} from './trackLights';
import type { TrackSample } from './trackMath';

function makeStraightSamples(count: number, spacing = 10): TrackSample[] {
  const out: TrackSample[] = [];
  for (let i = 0; i < count; i++) {
    out.push({
      t: i / count,
      dist: i * spacing,
      x: 0,
      y: 0,
      z: i * spacing,
      tx: 0,
      ty: 0,
      tz: 1,
      rx: -1,
      rz: 0,
      curvature: 0,
      heading: 0,
      targetSpeed: 75,
      inDrs: false,
    });
  }
  return out;
}

test('computeTrackLightProfile switches floodlights on for night, sunset, and wet daylight conditions', () => {
  const clearMorning = computeTrackLightProfile({ timeOfDay: 'morning', isNight: false, weather: 'dry' });
  assert.equal(clearMorning.lightsOn, 0);
  assert.equal(clearMorning.coneOpacity, 0);
  assert.equal(clearMorning.dynamicLightIntensity, 0);

  const wetMorning = computeTrackLightProfile({ timeOfDay: 'morning', isNight: false, weather: 'wet', wetness: 1 });
  assert.ok(wetMorning.lightsOn > 0.5);
  assert.ok(wetMorning.dynamicLightIntensity > 10);

  const sunset = computeTrackLightProfile({ timeOfDay: 'sunset', isNight: false, weather: 'dry' });
  assert.ok(sunset.lightsOn >= 0.7);
  assert.ok(sunset.poolOpacity > 0.15);

  const night = computeTrackLightProfile({ timeOfDay: 'night', isNight: true, weather: 'dry' });
  assert.equal(night.lightsOn, 1);
  assert.ok(night.dynamicLightIntensity >= 40);
  assert.ok(night.coneOpacity > sunset.coneOpacity);
});

test('computeTrackLightFixtures keeps tower bases clear of track and runoff with overhanging lamps', () => {
  const samples = makeStraightSamples(120, 12);
  const trackWidth = 12;
  const runoffWidth = 4;
  const fixtures = computeTrackLightFixtures(samples, trackWidth, runoffWidth, 24);
  assert.ok(fixtures.length >= 12);
  assert.ok(fixtures.length <= 24);

  // Start grid gets a paired gantry
  assert.equal(fixtures[0].isStartGrid, true);
  assert.equal(fixtures[1].isStartGrid, true);
  assert.equal(fixtures[0].side, -fixtures[1].side);

  for (const f of fixtures) {
    assert.ok(Math.abs(f.baseX) > trackWidth * 0.5 + runoffWidth);
    assert.ok(Math.abs(f.lampX) < Math.abs(f.baseX)); // arm reaches inward over the track
    assert.ok(f.lampY > f.baseY + 9);
  }
});

test('selectNearestTrackLights returns closest fixtures sorted by distance', () => {
  const samples = makeStraightSamples(100, 15);
  const fixtures = computeTrackLightFixtures(samples, 12, 4, 20);
  const target = fixtures[6];
  const nearest = selectNearestTrackLights(fixtures, target.x, target.y, target.z, 3);
  assert.equal(nearest.length, 3);
  assert.equal(nearest[0].index, target.index);
});

test('computeReactiveCarShadow swings away from the overhead floodlight and spawns secondary penumbra', () => {
  const samples = makeStraightSamples(80, 12);
  const fixtures = computeTrackLightFixtures(samples, 12, 4, 16);
  const f0 = fixtures[4]; // lamp on one side of car
  const f1 = fixtures[5]; // next tower along track

  // Car ahead of tower f0 heading toward f1 so shadow swings away from f0 while picking up f1 penumbra
  const carShadow = computeReactiveCarShadow(
    f0.x,
    0,
    f0.z + 14,
    0,
    [0, 150, 0],
    1.0,
    0.9,
    [f0, f1]
  );

  // Since car is at +14 Z past f0, shadow must push toward +Z (away from tower)
  assert.ok(carShadow.offsetZ > 0.15, `expected positive offsetZ, got ${carShadow.offsetZ}`);
  assert.equal(carShadow.secondaryActive, true);
  assert.ok(carShadow.secondaryOpacity > 0.05);
  assert.ok(carShadow.overheadFlash > 0.15);

  // Low sunset angle elongates shadow relative to midday overhead sun
  const midday = computeReactiveCarShadow(0, 0, 0, 0, [10, 220, 10], 0, 0.85, []);
  const sunset = computeReactiveCarShadow(0, 0, 0, 0, [-235, 32, -108], 0, 0.85, []);
  assert.ok(sunset.scaleZ > midday.scaleZ);
});
