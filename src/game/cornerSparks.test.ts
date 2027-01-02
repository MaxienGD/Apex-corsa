import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeFrontWingCornerSparks,
  computeLateralG,
  FRONT_WING_FLOOR_FORWARD_M,
  FRONT_WING_OUTER_SIDE_M,
  HIGH_G_SPARK_THRESHOLD,
  MIN_CORNER_SPARK_SPEED,
} from './cornerSparks';

test('computeLateralG calculates centripetal acceleration in G cleanly', () => {
  assert.equal(computeLateralG(0, 0), 0);
  assert.equal(computeLateralG(60, 0), 0);
  assert.ok(Math.abs(computeLateralG(60, -0.8175) - 5.0) < 0.02);
  assert.ok(Math.abs(computeLateralG(-40, 0.73575) - 3.0) < 0.02);
  assert.equal(computeLateralG(Number.NaN, 1), 0);
});

test('computeFrontWingCornerSparks stays inactive on straights and low-speed/low-G turns', () => {
  const straight = computeFrontWingCornerSparks({
    speed: 85,
    angularVel: 0.05,
    heading: 0,
    x: 0,
    y: 0,
    z: 0,
  });
  assert.equal(straight.active, false);
  assert.equal(straight.emitRatePerSec, 0);

  const slowTurn = computeFrontWingCornerSparks({
    speed: MIN_CORNER_SPARK_SPEED - 4,
    angularVel: -1.4,
    heading: 0,
    x: 0,
    y: 0,
    z: 0,
  });
  assert.equal(slowTurn.active, false);
  assert.equal(slowTurn.intensity, 0);

  const gentleTurn = computeFrontWingCornerSparks({
    speed: 45,
    angularVel: 0.35, // ~1.6 G
    heading: 0,
    x: 0,
    y: 0,
    z: 0,
  });
  assert.ok(gentleTurn.lateralG < HIGH_G_SPARK_THRESHOLD);
  assert.equal(gentleTurn.active, false);
});

test('computeFrontWingCornerSparks loads outside front wing edge opposite to turn direction', () => {
  // Heading 0 => forward = (0, 0, +1), right = (-1, 0, 0)
  const rightTurn = computeFrontWingCornerSparks({
    speed: 62,
    angularVel: -0.78, // right turn (~4.9G) => left/outside side (-right = +X)
    heading: 0,
    x: 10,
    y: 2,
    z: 20,
    frontWing: 8,
  });
  assert.equal(rightTurn.active, true);
  assert.equal(rightTurn.outsideSide, -1);
  assert.ok(rightTurn.outwardBias < 0);
  assert.ok(Math.abs(rightTurn.wingOrigin.z - (20 + FRONT_WING_FLOOR_FORWARD_M)) < 0.001);
  assert.ok(Math.abs(rightTurn.wingOrigin.x - (10 + FRONT_WING_OUTER_SIDE_M)) < 0.001);
  assert.equal(rightTurn.emitSplitter, true);

  const leftTurn = computeFrontWingCornerSparks({
    speed: 62,
    angularVel: 0.78, // left turn (~4.9G) => right/outside side (+right = -X)
    heading: 0,
    x: 10,
    y: 2,
    z: 20,
    frontWing: 8,
  });
  assert.equal(leftTurn.active, true);
  assert.equal(leftTurn.outsideSide, 1);
  assert.ok(leftTurn.outwardBias > 0);
  assert.ok(Math.abs(leftTurn.wingOrigin.x - (10 - FRONT_WING_OUTER_SIDE_M)) < 0.001);
});

test('computeFrontWingCornerSparks scales intensity with G-force, aero frontWing load, and kerbs', () => {
  const lowWing = computeFrontWingCornerSparks({
    speed: 52,
    angularVel: -0.58,
    heading: 0,
    x: 0,
    y: 0,
    z: 0,
    frontWing: 2,
  });
  const highWingKerb = computeFrontWingCornerSparks({
    speed: 52,
    angularVel: -0.58,
    heading: 0,
    x: 0,
    y: 0,
    z: 0,
    frontWing: 10,
    onKerb: true,
  });
  assert.equal(lowWing.active, true);
  assert.equal(highWingKerb.active, true);
  assert.ok(highWingKerb.intensity > lowWing.intensity);
  assert.ok(highWingKerb.emitRatePerSec > lowWing.emitRatePerSec);
});

test('computeFrontWingCornerSparks adjusts floorY cleanly along uphill/downhill slopes', () => {
  const uphill = computeFrontWingCornerSparks({
    speed: 60,
    angularVel: -0.75,
    heading: 0,
    x: 0,
    y: 5,
    z: 0,
    groundPitch: -0.1, // nose pitched up
  });
  assert.ok(uphill.wingOrigin.floorY > 5);
  assert.ok(uphill.splitterOrigin.floorY > 5);
  assert.ok(uphill.wingOrigin.floorY > uphill.splitterOrigin.floorY);
});
