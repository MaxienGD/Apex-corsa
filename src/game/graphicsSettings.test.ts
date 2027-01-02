import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clampGraphicIntensity,
  DEFAULT_GRAPHIC_INTENSITY,
  getGraphicIntensityProfile,
  GRAPHIC_INTENSITY_LIST,
} from './graphicsSettings';

test('Graphic Intensity defaults to efficient 3GI and defines all 5 levels monotonically', () => {
  assert.equal(DEFAULT_GRAPHIC_INTENSITY, 3);
  assert.equal(GRAPHIC_INTENSITY_LIST.length, 5);
  assert.deepEqual(
    GRAPHIC_INTENSITY_LIST.map((p) => p.code),
    ['1GI', '2GI', '3GI', '4GI', '5GI']
  );

  for (let i = 1; i < GRAPHIC_INTENSITY_LIST.length; i++) {
    const prev = GRAPHIC_INTENSITY_LIST[i - 1];
    const curr = GRAPHIC_INTENSITY_LIST[i];
    assert.ok(curr.maxPixelRatio >= prev.maxPixelRatio, `${curr.code} pixel ratio >= ${prev.code}`);
    assert.ok(curr.shadowMapSize >= prev.shadowMapSize, `${curr.code} shadowMapSize >= ${prev.code}`);
    assert.ok(curr.cloudSteps >= prev.cloudSteps, `${curr.code} cloudSteps >= ${prev.code}`);
    assert.ok(curr.cloudQuality >= prev.cloudQuality, `${curr.code} cloudQuality >= ${prev.code}`);
    assert.ok(curr.maxAnisotropy >= prev.maxAnisotropy, `${curr.code} maxAnisotropy >= ${prev.code}`);
    assert.ok(curr.leafDensity >= prev.leafDensity, `${curr.code} leafDensity >= ${prev.code}`);
    assert.ok(curr.rainDensity >= prev.rainDensity, `${curr.code} rainDensity >= ${prev.code}`);
  }
});

test('1GI keeps core visuals enabled (shadows, clouds, PBR reflections) while 3GI stays efficient', () => {
  const g1 = getGraphicIntensityProfile(1);
  const g3 = getGraphicIntensityProfile(3);
  const g5 = getGraphicIntensityProfile(5);

  assert.ok(g1.shadowMapSize >= 512, '1GI must keep real shadows enabled');
  assert.ok(g1.cloudSteps >= 4, '1GI must keep volumetric clouds visible');
  assert.ok(g1.maxPixelRatio >= 0.8, '1GI must stay sharp enough not to look degraded');

  assert.ok(g3.shadowMapSize < g5.shadowMapSize, '3GI uses smaller shadow map than 5GI for efficiency');
  assert.ok(g3.cloudSteps < g5.cloudSteps, '3GI uses fewer raymarch steps than 5GI');
  assert.equal(g5.shadowMapSize, 2048);
  assert.equal(g5.cloudQuality, 2);
});

test('clampGraphicIntensity safely normalizes invalid or out-of-range values', () => {
  assert.equal(clampGraphicIntensity(undefined), 3);
  assert.equal(clampGraphicIntensity('abc'), 3);
  assert.equal(clampGraphicIntensity(0), 1);
  assert.equal(clampGraphicIntensity(-4), 1);
  assert.equal(clampGraphicIntensity(99), 5);
  assert.equal(clampGraphicIntensity(4.2), 4);
});
