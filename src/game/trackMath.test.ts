import test from 'node:test';
import assert from 'node:assert/strict';
import { CIRCUITS } from './circuits';
import {
  buildTrackData,
  computeSlopeAngles,
  findClearTracksidePlacement,
  getSectorForT,
  isTInDrsZone,
  projectOntoTrack,
  sampleSurfaceAt,
  wrapAngle,
} from './trackMath';

test('all 4 circuits build valid closed splines with reasonable dimensions', () => {
  for (const circuit of CIRCUITS) {
    const track = buildTrackData(circuit);
    assert.equal(track.samples.length, circuit.sampleCount);
    assert.ok(track.totalLength > 800, `${circuit.id} length ${track.totalLength} too short`);
    assert.ok(track.totalLength < 8000, `${circuit.id} length ${track.totalLength} too long`);

    // Check continuity between last sample and first sample
    const first = track.samples[0];
    const last = track.samples[track.samples.length - 1];
    const closeGap = Math.hypot(first.x - last.x, first.z - last.z);
    const avgSeg = track.totalLength / track.samples.length;
    assert.ok(closeGap < avgSeg * 2.0, `${circuit.id} closing gap ${closeGap} > 2 * ${avgSeg}`);

    // Verify minimap points stay normalized [0..1]
    for (const p of track.minimapPoints) {
      assert.ok(p.x >= -0.001 && p.x <= 1.001);
      assert.ok(p.z >= -0.001 && p.z <= 1.001);
    }
  }
});

test('projectOntoTrack accurately computes signed lateral offset', () => {
  const track = buildTrackData(CIRCUITS[0]);
  const s = track.samples[50];
  const offRight = 4.5;
  const projRight = projectOntoTrack(track, s.x + s.rx * offRight, s.z + s.rz * offRight, 50);
  assert.ok(Math.abs(projRight.lateralOffset - offRight) < 0.25, `expected ~${offRight}, got ${projRight.lateralOffset}`);

  const offLeft = -3.8;
  const projLeft = projectOntoTrack(track, s.x + s.rx * offLeft, s.z + s.rz * offLeft, 50);
  assert.ok(Math.abs(projLeft.lateralOffset - offLeft) < 0.25, `expected ~${offLeft}, got ${projLeft.lateralOffset}`);
});

test('DRS wrap-around zone detection works across t=0', () => {
  const zones = [{ startT: 0.9, endT: 0.08 }];
  assert.equal(isTInDrsZone(0.95, zones), true);
  assert.equal(isTInDrsZone(0.0, zones), true);
  assert.equal(isTInDrsZone(0.05, zones), true);
  assert.equal(isTInDrsZone(0.5, zones), false);
});

test('sector splits and angle wrapping behave cleanly', () => {
  assert.equal(getSectorForT(0.1, [0.33, 0.67]), 1);
  assert.equal(getSectorForT(0.5, [0.33, 0.67]), 2);
  assert.equal(getSectorForT(0.9, [0.33, 0.67]), 3);
  assert.ok(Math.abs(wrapAngle(Math.PI * 3) - Math.PI) < 1e-6 || Math.abs(wrapAngle(Math.PI * 3) + Math.PI) < 1e-6);
  assert.ok(Math.abs(wrapAngle(-Math.PI * 2.5) + Math.PI * 0.5) < 1e-6);
});

test('pit garage complex and grandstands maintain strict barrier clearance on all 4 circuits', () => {
  for (const circuit of CIRCUITS) {
    const track = buildTrackData(circuit);
    const wallDist = circuit.trackWidth * 0.5 + circuit.runoffWidth + 0.6;
    const minReq = wallDist + 2.5;

    const pit = findClearTracksidePlacement(track, 0.045, 1, 7.6, 29, wallDist + 11.2, minReq);
    assert.ok(
      pit.minClearance >= minReq,
      `${circuit.id} pit garage clearance ${pit.minClearance.toFixed(2)}m < ${minReq.toFixed(2)}m`
    );

    const gs1 = findClearTracksidePlacement(track, 0.025, -1, 7.2, 28, wallDist + 10.6, minReq);
    const gs2 = findClearTracksidePlacement(track, 0.09, -1, 7.2, 22, wallDist + 10.6, minReq);
    const gs3 = findClearTracksidePlacement(track, 0.5, -1, 7.2, 24, wallDist + 10.6, minReq);
    for (const [label, g] of [
      ['gs1', gs1],
      ['gs2', gs2],
      ['gs3', gs3],
    ] as const) {
      assert.ok(
        g.minClearance >= minReq,
        `${circuit.id} ${label} clearance ${g.minClearance.toFixed(2)}m < ${minReq.toFixed(2)}m`
      );
    }
  }
});

test('sampleSurfaceAt interpolates height continuously across inclines with no stair-step jumps', () => {
  const hillyCircuits = CIRCUITS.filter((c) => c.id === 'monaco' || c.id === 'spa');
  assert.ok(hillyCircuits.length >= 2, 'Expected both monaco and spa circuits');

  for (const circuit of hillyCircuits) {
    const track = buildTrackData(circuit);
    // Find the steepest uphill sample on the circuit
    let steepIdx = 0;
    let maxTy = -Infinity;
    for (let i = 0; i < track.samples.length; i++) {
      if (track.samples[i].ty > maxTy) {
        maxTy = track.samples[i].ty;
        steepIdx = i;
      }
    }
    assert.ok(maxTy > 0.04, `${circuit.id} should have a noticeable incline, max ty=${maxTy.toFixed(3)}`);

    const steps = 60;
    let prevY: number | null = null;
    for (let k = 0; k <= steps; k++) {
      // Walk continuously across 3 spline segments through the steepest climb
      const frac = (k / steps) * 3;
      const baseOffset = Math.floor(frac);
      const localAlpha = frac - baseOffset;
      const i0 = (steepIdx - 1 + baseOffset + track.samples.length) % track.samples.length;
      const i1 = (i0 + 1) % track.samples.length;
      const s0 = track.samples[i0];
      const s1 = track.samples[i1];
      const x = s0.x + (s1.x - s0.x) * localAlpha;
      const z = s0.z + (s1.z - s0.z) * localAlpha;
      const proj = projectOntoTrack(track, x, z, i0);
      const surf = sampleSurfaceAt(track, x, z, s0.heading, proj.index);
      if (prevY !== null) {
        const dy = Math.abs(surf.y - prevY);
        assert.ok(
          dy < 0.08,
          `${circuit.id} height jump ${dy.toFixed(4)}m between micro-steps indicates stair-stepping`
        );
      }
      prevY = surf.y;
    }
  }
});

test('computeSlopeAngles yields negative pitch uphill, positive pitch downhill, and roll when sideways', () => {
  // Pure climb facing +Z: tangent = (0, sin(10°), cos(10°)), right = (-1, 0, 0)
  const rad = (10 * Math.PI) / 180;
  const tx = 0;
  const ty = Math.sin(rad);
  const tz = Math.cos(rad);
  const rx = -1;
  const rz = 0;

  // Facing straight uphill (+Z, heading = 0): negative rotation.x lifts +Z nose UP
  const uphill = computeSlopeAngles(tx, ty, tz, rx, rz, 0);
  assert.ok(uphill.groundPitch < -0.15 && uphill.groundPitch > -0.2, `expected ~-0.175, got ${uphill.groundPitch}`);
  assert.ok(Math.abs(uphill.groundRoll) < 1e-6, `expected ~0 roll uphill, got ${uphill.groundRoll}`);

  // Facing straight downhill (-Z, heading = PI): positive rotation.x tilts +Z nose DOWN
  const downhill = computeSlopeAngles(tx, ty, tz, rx, rz, Math.PI);
  assert.ok(downhill.groundPitch > 0.15 && downhill.groundPitch < 0.2, `expected ~+0.175, got ${downhill.groundPitch}`);
  assert.ok(Math.abs(downhill.groundRoll) < 1e-6, `expected ~0 roll downhill, got ${downhill.groundRoll}`);

  // Turned 90° sideways across the slope (heading = PI/2): pitch ~0, roll tilts car across incline
  const sidewaysLeft = computeSlopeAngles(tx, ty, tz, rx, rz, Math.PI * 0.5);
  assert.ok(Math.abs(sidewaysLeft.groundPitch) < 1e-6, `expected ~0 pitch sideways, got ${sidewaysLeft.groundPitch}`);
  assert.ok(sidewaysLeft.groundRoll < -0.15, `expected left side down (negative roll), got ${sidewaysLeft.groundRoll}`);

  const sidewaysRight = computeSlopeAngles(tx, ty, tz, rx, rz, -Math.PI * 0.5);
  assert.ok(Math.abs(sidewaysRight.groundPitch) < 1e-6, `expected ~0 pitch sideways, got ${sidewaysRight.groundPitch}`);
  assert.ok(sidewaysRight.groundRoll > 0.15, `expected left side up (positive roll), got ${sidewaysRight.groundRoll}`);
});

test('Monaco, Silverstone, Suzuka, Spa, Interlagos, Montreal, Mugello, and all 7 Nürburgring layouts inner and outer barriers never fold backward on any corner', () => {
  for (const id of [
    'monaco',
    'silverstone',
    'suzuka',
    'spa',
    'interlagos',
    'montreal',
    'mugello',
    'nurburgring_gp',
    'nurburgring_sprint',
    'nurburgring_nordschleife',
    'nurburgring_combined',
    'nurburgring_sudschleife',
    'nurburgring_betonschleife',
    'nurburgring_gesamtstrecke',
  ] as const) {
    const circuit = CIRCUITS.find((c) => c.id === id);
    assert.ok(circuit, `Expected ${id} circuit`);
    const track = buildTrackData(circuit);
    const wallDist = circuit.trackWidth * 0.5 + circuit.runoffWidth + 0.6;
    const n = track.samples.length;

    for (let i = 0; i < n; i++) {
      const a = track.samples[i];
      const b = track.samples[(i + 1) % n];
      for (const side of [-1, 1]) {
        const dot =
          (b.x + b.rx * side * wallDist - (a.x + a.rx * side * wallDist)) * a.tx +
          (b.z + b.rz * side * wallDist - (a.z + a.rz * side * wallDist)) * a.tz;
        assert.ok(
          dot > 0,
          `${id} barrier side=${side} folds backward at t=${a.t.toFixed(3)} (dot=${dot.toFixed(3)})`
        );
      }
    }
  }
});

test('Suzuka Figure-8 crossover bridge maintains safe vertical clearance and zero accidental overlaps', () => {
  const suzuka = CIRCUITS.find((c) => c.id === 'suzuka');
  assert.ok(suzuka, 'Expected suzuka circuit');
  const track = buildTrackData(suzuka);
  const s = track.samples;
  const n = s.length;
  let crossD = Infinity;
  let crossI = 0;
  let crossJ = 0;
  for (let i = 0; i < n; i++) {
    for (let j = i + 80; j < n; j++) {
      if (Math.min(j - i, n - (j - i)) < 80) continue;
      const d = Math.hypot(s[i].x - s[j].x, s[i].z - s[j].z);
      if (d < crossD) {
        crossD = d;
        crossI = i;
        crossJ = j;
      }
    }
  }
  assert.ok(crossD < 5, `Expected Figure-8 crossing near 0m horizontally, got ${crossD.toFixed(2)}m`);
  const dy = Math.abs(s[crossJ].y - s[crossI].y);
  assert.ok(dy >= 8.0, `Expected >= 8.0m vertical bridge clearance, got ${dy.toFixed(2)}m`);
});

test('all 7 Nürburgring layouts maintain non-adjacent barrier separation with zero border overlap', () => {
  const nurbIds = [
    'nurburgring_gp',
    'nurburgring_sprint',
    'nurburgring_nordschleife',
    'nurburgring_combined',
    'nurburgring_sudschleife',
    'nurburgring_betonschleife',
    'nurburgring_gesamtstrecke',
  ] as const;

  for (const id of nurbIds) {
    const circuit = CIRCUITS.find((c) => c.id === id);
    assert.ok(circuit, `Expected ${id} circuit`);
    const track = buildTrackData(circuit);
    const s = track.samples;
    const n = s.length;
    const wallDist = circuit.trackWidth * 0.5 + circuit.runoffWidth + 0.6;
    const minSafeCenterDist = wallDist * 2 + 4.0;
    let minD = Infinity;
    let worstI = 0;
    let worstJ = 0;

    for (let i = 0; i < n; i++) {
      for (let j = i + 35; j < n; j++) {
        if (Math.min(j - i, n - (j - i)) < 35) continue;
        const d = Math.hypot(s[i].x - s[j].x, s[i].z - s[j].z);
        if (d < minD) {
          minD = d;
          worstI = i;
          worstJ = j;
        }
      }
    }

    assert.ok(
      minD >= minSafeCenterDist,
      `${id} non-adjacent segments too close: minD=${minD.toFixed(2)}m < safe=${minSafeCenterDist.toFixed(2)}m (i=${worstI}, j=${worstJ})`
    );
  }
});
