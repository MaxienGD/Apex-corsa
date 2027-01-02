import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeTelemetrySeries,
  ReplayRecorder,
  sampleReplayFrame,
} from './telemetryReplay';

test('ReplayRecorder throttles high-frequency frames and interpolates playback smoothly', () => {
  const rec = new ReplayRecorder();
  rec.record({
    tMs: 0,
    lap: 1,
    speedKmh: 100,
    gear: 3,
    rpm: 0.6,
    throttle: 1,
    brake: 0,
    drs: false,
    ers: false,
    steer: 0,
    player: { id: 'player', x: 0, y: 0, z: 0, heading: 0 },
    cars: [{ id: 'ai_1', x: 10, y: 0, z: 0, heading: 0 }],
  });
  // Ignored due to interval throttle
  rec.record({
    tMs: 20,
    lap: 1,
    speedKmh: 110,
    gear: 3,
    rpm: 0.65,
    throttle: 1,
    brake: 0,
    drs: false,
    ers: false,
    steer: 0,
    player: { id: 'player', x: 2, y: 0, z: 0, heading: 0 },
    cars: [{ id: 'ai_1', x: 12, y: 0, z: 0, heading: 0 }],
  });
  rec.record({
    tMs: 100,
    lap: 1,
    speedKmh: 200,
    gear: 5,
    rpm: 0.85,
    throttle: 0.5,
    brake: 0.5,
    drs: true,
    ers: true,
    steer: 0.2,
    player: { id: 'player', x: 20, y: 0, z: 10, heading: 0.4 },
    cars: [{ id: 'ai_1', x: 30, y: 0, z: 10, heading: 0.4 }],
  });

  assert.equal(rec.frames.length, 2);
  assert.equal(rec.getDurationMs(), 100);

  const mid = sampleReplayFrame(rec.frames, 50);
  assert.ok(mid);
  assert.equal(Math.round(mid.speedKmh), 150);
  assert.equal(Math.round(mid.player.x), 10);
  assert.equal(Math.round(mid.cars[0].x), 20);
});

test('computeTelemetrySeries caps sample count cleanly for SVG charts', () => {
  const frames = Array.from({ length: 400 }, (_, i) => ({
    tMs: i * 100,
    lap: 1 + Math.floor(i / 200),
    speedKmh: 120 + (i % 80),
    gear: 4,
    rpm: 0.8,
    throttle: 0.9,
    brake: 0,
    drs: false,
    ers: false,
    steer: 0,
    player: { id: 'player', x: i, y: 0, z: 0, heading: 0 },
    cars: [],
  }));

  const series = computeTelemetrySeries(frames, 120);
  assert.equal(series.length, 120);
  assert.equal(series[0].tMs, 0);
  assert.equal(series[series.length - 1].tMs, 39900);
});
