import test from 'node:test';
import assert from 'node:assert/strict';
import { CIRCUITS } from './circuits';
import { buildTrackData } from './trackMath';
import {
  computeAiInput,
  computeThermalGripFactor,
  createCarAtGrid,
  formatDelta,
  formatLapTime,
  getWeatherGripMultiplier,
  stepCarPhysics,
} from './physics';

function makePlayer(track = buildTrackData(CIRCUITS[0])) {
  return {
    track,
    car: createCarAtGrid(track, 0, {
      id: 'player',
      isPlayer: true,
      teamId: 'rosso',
      driverName: 'Test Driver',
      driverCode: 'TST',
      teamCode: 'ROS',
      color: '#dc0f16',
      compound: 'soft',
    }),
  };
}

test('car accelerates strongly with throttle and shifts gears up', () => {
  const { track, car } = makePlayer();
  const dt = 1 / 60;
  for (let i = 0; i < 180; i++) {
    stepCarPhysics(car, { throttle: 1, brake: 0, steer: 0, drs: false, ers: false }, track, dt, {
      weather: 'dry',
      assists: 'standard',
      totalLaps: 3,
      racing: true,
    });
  }
  assert.ok(car.speed > 50, `Expected speed > 50 m/s, got ${car.speed.toFixed(2)}`);
  assert.ok(car.gear >= 4, `Expected gear >= 4, got ${car.gear}`);
});

test('braking brings fast car to a stop', () => {
  const { track, car } = makePlayer();
  const dt = 1 / 60;
  for (let i = 0; i < 120; i++) {
    stepCarPhysics(car, { throttle: 1, brake: 0, steer: 0, drs: false, ers: false }, track, dt, {
      weather: 'dry',
      assists: 'pro',
      totalLaps: 3,
      racing: true,
    });
  }
  const peak = car.speed;
  for (let i = 0; i < 180; i++) {
    stepCarPhysics(car, { throttle: 0, brake: 1, steer: 0, drs: false, ers: false }, track, dt, {
      weather: 'dry',
      assists: 'pro',
      totalLaps: 3,
      racing: true,
    });
  }
  assert.ok(car.speed < peak * 0.25, `Expected car to slow down drastically from ${peak} to ${car.speed}`);
});

test('steering right turns car right and warms left outer tires', () => {
  const { track, car } = makePlayer();
  const initHeading = car.heading;
  const dt = 1 / 60;
  for (let i = 0; i < 90; i++) {
    stepCarPhysics(car, { throttle: 0.7, brake: 0, steer: 0.8, drs: false, ers: false }, track, dt, {
      weather: 'dry',
      assists: 'pro',
      totalLaps: 3,
      racing: true,
    });
  }
  assert.notEqual(car.heading, initHeading);
  assert.ok(car.tireTemp[0] > 78, `Front-left loaded tire should warm above 78C, got ${car.tireTemp[0]}`);
});

test('thermal grip peaks in optimal window and wet weather reduces grip', () => {
  const opt = computeThermalGripFactor(92, 'soft');
  const cold = computeThermalGripFactor(45, 'soft');
  const hot = computeThermalGripFactor(135, 'soft');
  assert.equal(opt, 1.0);
  assert.ok(cold < opt);
  assert.ok(hot < opt);
  assert.ok(getWeatherGripMultiplier('wet') < getWeatherGripMultiplier('dry'));
});

test('countdown mode holds position while allowing engine revving', () => {
  const { track, car } = makePlayer();
  const startX = car.x;
  const startZ = car.z;
  stepCarPhysics(car, { throttle: 1, brake: 0, steer: 0, drs: false, ers: false }, track, 0.05, {
    weather: 'dry',
    assists: 'standard',
    totalLaps: 3,
    racing: false,
  });
  assert.equal(car.x, startX);
  assert.equal(car.z, startZ);
  assert.ok(car.rpm > 0.9);
});

test('DRS & ERS boost top speed compared to baseline', () => {
  const runBoost = (drs: boolean, ers: boolean) => {
    const { track, car } = makePlayer();
    const dt = 1 / 60;
    for (let i = 0; i < 150; i++) {
      stepCarPhysics(car, { throttle: 1, brake: 0, steer: 0, drs, ers }, track, dt, {
        weather: 'dry',
        assists: 'pro',
        totalLaps: 3,
        racing: true,
      });
    }
    return car.speed;
  };
  const baseSpeed = runBoost(false, false);
  const boostSpeed = runBoost(true, true);
  assert.ok(boostSpeed > baseSpeed + 3, `Expected boost ${boostSpeed} > base ${baseSpeed} + 3`);
});

test('AI drives cleanly forward along track spline', () => {
  const { track, car } = makePlayer();
  car.isPlayer = false;
  car.aiSkill = 0.92;
  const dt = 1 / 60;
  for (let i = 0; i < 300; i++) {
    const input = computeAiInput(car, track, [car], 'dry');
    stepCarPhysics(car, input, track, dt, {
      weather: 'dry',
      assists: 'pro',
      totalLaps: 3,
      racing: true,
    });
  }
  assert.ok(car.maxProgress > 0.1, `AI should progress along track, got ${car.maxProgress}`);
  assert.equal(car.wrongWay, false);
});

test('time formatters output clean tabular strings', () => {
  assert.equal(formatLapTime(null), '--:--.---');
  assert.equal(formatLapTime(82456), '1:22.456');
  assert.equal(formatDelta(-342), '-0.342');
  assert.equal(formatDelta(1250), '+1.250');
});

test('standard assist brakes ahead of sharp corners compared to pro mode', () => {
  // Monaco has tight corners early in the lap so overspeed assist engages clearly
  const monaco = buildTrackData(CIRCUITS[1]);
  const makeAtCornerEntry = () => {
    const car = createCarAtGrid(monaco, 0, {
      id: 'p',
      isPlayer: true,
      teamId: 'rosso',
      driverName: 'Player',
      driverCode: 'PLY',
      teamCode: 'ROS',
      color: '#dc0f16',
      compound: 'soft',
    });
    // Place car on the straight heading fast into the tightest sample
    let tightIdx = 0;
    let lowest = Infinity;
    for (let i = 0; i < monaco.samples.length; i++) {
      if (monaco.samples[i].targetSpeed < lowest) {
        lowest = monaco.samples[i].targetSpeed;
        tightIdx = i;
      }
    }
    const entryIdx = (tightIdx - 10 + monaco.samples.length) % monaco.samples.length;
    const s = monaco.samples[entryIdx];
    car.trackIdx = entryIdx;
    car.trackT = s.t;
    car.x = s.x;
    car.y = s.y;
    car.z = s.z;
    car.heading = s.heading;
    car.vx = Math.sin(s.heading) * 62;
    car.vz = Math.cos(s.heading) * 62;
    car.speed = 62;
    return car;
  };

  const assisted = makeAtCornerEntry();
  const pro = makeAtCornerEntry();
  let assistedBarriers = 0;
  let proBarriers = 0;
  let assistedSpeedEarly = 0;
  let proSpeedEarly = 0;
  const dt = 1 / 60;
  for (let i = 0; i < 45; i++) {
    const evA = stepCarPhysics(assisted, { throttle: 1, brake: 0, steer: 0, drs: false, ers: false }, monaco, dt, {
      weather: 'dry',
      assists: 'standard',
      totalLaps: 3,
      racing: true,
    });
    const evP = stepCarPhysics(pro, { throttle: 1, brake: 0, steer: 0, drs: false, ers: false }, monaco, dt, {
      weather: 'dry',
      assists: 'pro',
      totalLaps: 3,
      racing: true,
    });
    assistedBarriers += evA.filter((e) => e.type === 'barrier').length;
    proBarriers += evP.filter((e) => e.type === 'barrier').length;
    if (i === 12) {
      assistedSpeedEarly = assisted.speed;
      proSpeedEarly = pro.speed;
    }
  }
  assert.ok(
    assistedSpeedEarly < proSpeedEarly - 5,
    `Expected Standard assist to brake early before corner (${assistedSpeedEarly.toFixed(1)} vs ${proSpeedEarly.toFixed(1)})`
  );
  assert.ok(
    assistedBarriers <= proBarriers && assisted.speed > pro.speed,
    `Expected Standard assist to carry clean apex speed without slamming barrier (AST ${assisted.speed.toFixed(1)}m/s ${assistedBarriers} hits vs PRO ${pro.speed.toFixed(1)}m/s ${proBarriers} hits)`
  );
});

test('standard assist gently pulls drifting car back toward track centerline', () => {
  const { track, car: assisted } = makePlayer();
  const { car: pro } = makePlayer();
  for (const c of [assisted, pro]) {
    const s = track.samples[10];
    c.trackIdx = 10;
    c.trackT = s.t;
    c.x = s.x + s.rx * 5.0;
    c.z = s.z + s.rz * 5.0;
    c.lateralOffset = 5.0;
    c.heading = s.heading;
    c.vx = Math.sin(s.heading) * 45;
    c.vz = Math.cos(s.heading) * 45;
    c.speed = 45;
  }
  const dt = 1 / 60;
  for (let i = 0; i < 60; i++) {
    stepCarPhysics(assisted, { throttle: 0.7, brake: 0, steer: 0, drs: false, ers: false }, track, dt, {
      weather: 'dry',
      assists: 'standard',
      totalLaps: 3,
      racing: true,
    });
    stepCarPhysics(pro, { throttle: 0.7, brake: 0, steer: 0, drs: false, ers: false }, track, dt, {
      weather: 'dry',
      assists: 'pro',
      totalLaps: 3,
      racing: true,
    });
  }
  assert.ok(
    Math.abs(assisted.lateralOffset) < Math.abs(pro.lateralOffset),
    `Expected assisted car closer to centerline (${assisted.lateralOffset.toFixed(2)} vs ${pro.lateralOffset.toFixed(2)})`
  );
});

test('car climbs and pitches smoothly on Monaco, Spa, and Interlagos inclines without vertical snapping', () => {
  const hillyCircuits = CIRCUITS.filter(
    (c) =>
      c.id === 'monaco' ||
      c.id === 'spa' ||
      c.id === 'interlagos' ||
      c.id === 'mugello' ||
      c.id === 'nurburgring_gp' ||
      c.id === 'nurburgring_nordschleife'
  );
  assert.ok(hillyCircuits.length >= 3);

  for (const circuit of hillyCircuits) {
    const track = buildTrackData(circuit);
    let steepIdx = 0;
    let maxTy = -Infinity;
    for (let i = 0; i < track.samples.length; i++) {
      if (track.samples[i].ty > maxTy) {
        maxTy = track.samples[i].ty;
        steepIdx = i;
      }
    }
    const startIdx = (steepIdx - 4 + track.samples.length) % track.samples.length;
    const s = track.samples[startIdx];
    const car = createCarAtGrid(track, 0, {
      id: 'slope-test',
      isPlayer: true,
      teamId: 'mercedes',
      driverName: 'Test',
      driverCode: 'TST',
      teamCode: 'MER',
      color: '#00d2be',
      compound: 'soft',
    });
    car.trackIdx = startIdx;
    car.trackT = s.t;
    car.x = s.x;
    car.y = s.y;
    car.z = s.z;
    car.heading = s.heading;
    car.vx = Math.sin(s.heading) * 35;
    car.vz = Math.cos(s.heading) * 35;
    car.speed = 35;

    let minPitch = 0;
    let maxStepDy = 0;
    let prevY = car.y;
    const dt = 1 / 60;
    for (let i = 0; i < 40; i++) {
      stepCarPhysics(car, { throttle: 0.7, brake: 0, steer: 0, drs: false, ers: false }, track, dt, {
        weather: 'dry',
        assists: 'pro',
        totalLaps: 3,
        racing: true,
      });
      minPitch = Math.min(minPitch, car.groundPitch);
      maxStepDy = Math.max(maxStepDy, Math.abs(car.y - prevY));
      prevY = car.y;
    }

    assert.ok(minPitch < -0.03, `${circuit.id} car nose should pitch UP uphill (minPitch=${minPitch.toFixed(4)})`);
    assert.ok(
      maxStepDy < 0.2,
      `${circuit.id} per-frame vertical delta ${maxStepDy.toFixed(4)}m is too abrupt`
    );
  }
});

