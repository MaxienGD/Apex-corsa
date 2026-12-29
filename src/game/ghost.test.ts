import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeGhostDeltaMs,
  GhostRecorder,
  GHOST_SAMPLE_INTERVAL_MS,
  sampleGhostAtTime,
} from './ghost.ts';

test('GhostRecorder samples at configured interval and finalizes valid laps', () => {
  const rec = new GhostRecorder();
  for (let i = 0; i < 20; i++) {
    rec.record({
      tMs: i * 40, // denser than 100ms interval -> should downsample
      x: i * 2,
      y: 0,
      z: -i * 5,
      h: 0.1 * i,
      p: 0,
      r: 0,
      s: 0.05,
      u: i / 100,
    });
  }
  const lap = rec.finalize('monza', 18000, 'rosso');
  assert.ok(lap === null || lap.samples.length <= 10);

  const rec2 = new GhostRecorder();
  for (let i = 0; i < 15; i++) {
    rec2.record({
      tMs: i * GHOST_SAMPLE_INTERVAL_MS,
      x: i * 3,
      y: 0.2,
      z: -i * 10,
      h: 0,
      p: 0.01,
      r: -0.02,
      s: 0.1,
      u: i / 20,
    });
  }
  const valid = rec2.finalize('singapore', 25432, 'bull');
  assert.ok(valid);
  assert.equal(valid.samples.length, 15);
  assert.equal(valid.lapTimeMs, 25432);
});

test('sampleGhostAtTime interpolates position and shortest-path angle smoothly', () => {
  const samples = [
    { tMs: 0, x: 0, y: 0, z: 0, h: Math.PI - 0.1, p: 0, r: 0, s: 0, u: 0.0 },
    { tMs: 1000, x: 10, y: 2, z: -20, h: -Math.PI + 0.1, p: 0.1, r: -0.1, s: 0.2, u: 0.1 },
  ];
  const mid = sampleGhostAtTime(samples, 500);
  assert.ok(mid);
  assert.equal(mid.x, 5);
  assert.equal(mid.y, 1);
  assert.equal(mid.z, -10);
  // Crossing +pi / -pi should interpolate near pi, not pass through 0
  assert.ok(Math.abs(Math.abs(mid.h) - Math.PI) < 0.02);
});

test('computeGhostDeltaMs reports negative when ahead and positive when behind', () => {
  const ghost = [
    { tMs: 0, x: 0, y: 0, z: 0, h: 0, p: 0, r: 0, s: 0, u: 0 },
    { tMs: 5000, x: 0, y: 0, z: -100, h: 0, p: 0, r: 0, s: 0, u: 0.1 },
    { tMs: 10000, x: 0, y: 0, z: -200, h: 0, p: 0, r: 0, s: 0, u: 0.2 },
  ];
  assert.equal(computeGhostDeltaMs(4500, 0.1, ghost), -500);
  assert.equal(computeGhostDeltaMs(5400, 0.1, ghost), 400);
  assert.equal(computeGhostDeltaMs(500, 0.01, ghost), null);
});
