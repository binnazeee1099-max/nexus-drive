import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOOST_MAX_SPEED_MPS,
  getHandlingProfile,
  getSurfaceGrip,
  stepVehicleKinematics,
} from './vehiclePhysics';

test('archetype handling profiles differentiate F1, bus, bike, and jet', () => {
  const f1 = getHandlingProfile('f1');
  const bus = getHandlingProfile('bus');
  const bike = getHandlingProfile('bike');
  const jet = getHandlingProfile('jet');

  assert.ok(f1.accelRate > bus.accelRate * 2);
  assert.ok(f1.lateralGrip > bus.lateralGrip);
  assert.equal(bike.isTwoWheeler, true);
  assert.equal(jet.isAircraft, true);
  assert.ok(jet.topSpeedMps > bus.topSpeedMps * 2);
});

test('weather and winter reduce surface grip deterministically', () => {
  const dry = getSurfaceGrip('clear', 'summer');
  const rain = getSurfaceGrip('rain', 'summer');
  const stormWinter = getSurfaceGrip('storm', 'winter');

  assert.equal(dry, 1);
  assert.ok(rain < dry);
  assert.ok(stormWinter < rain);
});

test('throttle accelerates vehicle and booster pushes past normal top speed', () => {
  let speed = 0;
  let lateralSpeed = 0;
  let heading = 0;
  let steerAngle = 0;

  for (let i = 0; i < 60; i++) {
    const out = stepVehicleKinematics({
      dt: 0.05,
      archetype: 'bmw',
      weather: 'clear',
      season: 'summer',
      speed,
      lateralSpeed,
      heading,
      steerAngle,
      throttleKey: true,
      brakeKey: false,
      leftKey: false,
      rightKey: false,
      handbrake: false,
      boostKey: false,
      controlsActive: true,
      countdownLocked: false,
    });
    speed = out.speed;
    lateralSpeed = out.lateralSpeed;
    heading = out.heading;
    steerAngle = out.steerAngle;
  }
  assert.ok(speed > 35, `expected speed > 35 m/s, got ${speed}`);

  // Booster pushes toward 500 km/h cap
  let boostedSpeed = speed;
  for (let i = 0; i < 120; i++) {
    boostedSpeed = stepVehicleKinematics({
      dt: 0.05,
      archetype: 'bmw',
      weather: 'clear',
      season: 'summer',
      speed: boostedSpeed,
      lateralSpeed: 0,
      heading: 0,
      steerAngle: 0,
      throttleKey: false,
      brakeKey: false,
      leftKey: false,
      rightKey: false,
      handbrake: false,
      boostKey: true,
      controlsActive: true,
      countdownLocked: false,
    }).speed;
  }
  assert.ok(boostedSpeed > getHandlingProfile('bmw').topSpeedMps);
  assert.ok(boostedSpeed <= BOOST_MAX_SPEED_MPS);
});

test('handbrake cornering generates lateral drift slip and drift points', () => {
  let state = { speed: 32, lateralSpeed: 0, heading: 0, steerAngle: 0 };
  let totalDriftPts = 0;
  let drifted = false;
  for (let i = 0; i < 20; i++) {
    const out = stepVehicleKinematics({
      dt: 0.05,
      archetype: 'jdm',
      weather: 'clear',
      season: 'summer',
      speed: state.speed,
      lateralSpeed: state.lateralSpeed,
      heading: state.heading,
      steerAngle: state.steerAngle,
      throttleKey: false,
      brakeKey: false,
      leftKey: true,
      rightKey: false,
      handbrake: true,
      boostKey: false,
      controlsActive: true,
      countdownLocked: false,
    });
    state = {
      speed: out.speed,
      lateralSpeed: out.lateralSpeed,
      heading: out.heading,
      steerAngle: out.steerAngle,
    };
    totalDriftPts += out.driftPointsDelta;
    if (out.isDrifting) drifted = true;
  }
  assert.equal(drifted, true);
  assert.ok(totalDriftPts > 20);
  assert.ok(state.heading > 0.1);
});

test('countdown lock holds vehicle completely stationary', () => {
  const out = stepVehicleKinematics({
    dt: 0.05,
    archetype: 'hypercar',
    weather: 'clear',
    season: 'summer',
    speed: 10,
    lateralSpeed: 2,
    heading: 0,
    steerAngle: 0.5,
    throttleKey: true,
    brakeKey: false,
    leftKey: true,
    rightKey: false,
    handbrake: false,
    boostKey: true,
    controlsActive: true,
    countdownLocked: true,
  });
  assert.equal(out.speed, 0);
  assert.equal(out.lateralSpeed, 0);
  assert.equal(out.worldDx, 0);
  assert.equal(out.worldDz, 0);
});
