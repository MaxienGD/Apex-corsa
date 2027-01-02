import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPhotoCssFilter,
  clampPhotoNumber,
  computeAutoFocusDistance,
  DEFAULT_PHOTO_SETTINGS,
  formatApertureFStop,
  formatPhotoPresetString,
  PHOTO_FILTERS,
} from './photoMode';

test('photo filter presets produce valid CSS filter strings with exposure modulation', () => {
  for (const preset of PHOTO_FILTERS) {
    const str = buildPhotoCssFilter({ filter: preset.id, exposure: 0 });
    assert.ok(str.includes('brightness('), `${preset.id} missing brightness`);
    assert.ok(str.includes('contrast('), `${preset.id} missing contrast`);
  }

  const dark = buildPhotoCssFilter({ filter: 'none', exposure: -30 });
  const bright = buildPhotoCssFilter({ filter: 'none', exposure: 30 });
  assert.ok(dark.includes('brightness(0.700)'), `unexpected dark filter: ${dark}`);
  assert.ok(bright.includes('brightness(1.300)'), `unexpected bright filter: ${bright}`);

  const mono = buildPhotoCssFilter({ filter: 'mono', exposure: 0 });
  assert.ok(mono.includes('grayscale(1.00)'));
});

test('aperture f-stop formatter scales realistically from OFF to wide f/1.2', () => {
  assert.equal(formatApertureFStop(0), 'OFF');
  assert.equal(formatApertureFStop(100), 'f/1.2');
  const mid = formatApertureFStop(50);
  assert.match(mid, /^f\/\d+(\.\d)?$/);
});

test('autofocus distance computes exact Euclidean distance clamped to optics range', () => {
  assert.equal(computeAutoFocusDistance({ x: 0, y: 0, z: 0 }, { x: 3, y: 4, z: 0 }), 5);
  assert.equal(computeAutoFocusDistance({ x: 0, y: 0, z: 0 }, { x: 0.5, y: 0, z: 0 }), 2);
  assert.equal(computeAutoFocusDistance({ x: 0, y: 0, z: 0 }, { x: 120, y: 0, z: 0 }), 60);
  assert.equal(clampPhotoNumber(NaN, 1, 10), 1);
  assert.equal(DEFAULT_PHOTO_SETTINGS.camMode, 'orbit');
});

test('formatPhotoPresetString produces deterministic clamped preset string', () => {
  assert.equal(
    formatPhotoPresetString(DEFAULT_PHOTO_SETTINGS),
    'apex-photo:v1|filter=none|fov=50|roll=0|ap=0|focus=8.0|ev=0|vig=18|cam=orbit|bars=0|wm=1|grid=1'
  );
  assert.equal(
    formatPhotoPresetString({
      filter: 'sunset',
      fov: 120,
      roll: -30,
      aperture: 55.6,
      focusDistance: 12.34,
      exposure: 12,
      vignette: 42,
      letterbox: true,
      watermark: false,
      grid: false,
      camMode: 'free',
    }),
    'apex-photo:v1|filter=sunset|fov=88|roll=-25|ap=56|focus=12.3|ev=12|vig=42|cam=free|bars=1|wm=0|grid=0'
  );
});

