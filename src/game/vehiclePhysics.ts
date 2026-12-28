import type { CarArchetype, SeasonMode, WeatherMode } from './types';

export interface HandlingProfile {
  label: string;
  topSpeedMps: number; // without booster
  reverseMaxMps: number;
  accelRate: number; // m/s^2 peak
  brakeRate: number; // m/s^2
  turnRate: number; // rad/s base yaw authority
  lateralGrip: number; // higher = tighter rails, lower = more drift slide
  driftGrip: number; // grip when handbrake engaged
  collisionRadius: number;
  aeroDrag: number;
  climbRate: number;
  autoTakeoffSpeedMps: number; // 0 = no auto-takeoff
  isAircraft: boolean;
  isTwoWheeler: boolean;
}

const DEFAULT_CAR_PROFILE: HandlingProfile = {
  label: 'Sport Coupe',
  topSpeedMps: 78, // ~281 km/h
  reverseMaxMps: 22,
  accelRate: 25,
  brakeRate: 40,
  turnRate: 2.35,
  lateralGrip: 7.4,
  driftGrip: 2.15,
  collisionRadius: 2.4,
  aeroDrag: 0.26,
  climbRate: 24,
  autoTakeoffSpeedMps: 0,
  isAircraft: false,
  isTwoWheeler: false,
};

export const HANDLING_PROFILES: Record<CarArchetype, HandlingProfile> = {
  bmw: { ...DEFAULT_CAR_PROFILE, label: 'M-Coupe', topSpeedMps: 81, accelRate: 27, turnRate: 2.45, lateralGrip: 7.6, driftGrip: 2.0 },
  supercar: { ...DEFAULT_CAR_PROFILE, label: 'Supercar', topSpeedMps: 90, accelRate: 32, brakeRate: 46, turnRate: 2.55, lateralGrip: 8.6, driftGrip: 2.3 },
  hypercar: { ...DEFAULT_CAR_PROFILE, label: 'Hypercar', topSpeedMps: 98, accelRate: 36, brakeRate: 50, turnRate: 2.65, lateralGrip: 9.2, driftGrip: 2.5 },
  muscle: { ...DEFAULT_CAR_PROFILE, label: 'Muscle', topSpeedMps: 80, accelRate: 28, brakeRate: 37, turnRate: 2.15, lateralGrip: 6.1, driftGrip: 1.75 },
  jdm: { ...DEFAULT_CAR_PROFILE, label: 'JDM Drift', topSpeedMps: 82, accelRate: 27, turnRate: 2.6, lateralGrip: 6.4, driftGrip: 1.65 },
  suv: { ...DEFAULT_CAR_PROFILE, label: 'Off-Road SUV', topSpeedMps: 66, accelRate: 20, brakeRate: 34, turnRate: 1.95, lateralGrip: 6.8, driftGrip: 2.6, collisionRadius: 2.9 },
  truck: { ...DEFAULT_CAR_PROFILE, label: 'Pickup', topSpeedMps: 64, accelRate: 19, brakeRate: 32, turnRate: 1.85, lateralGrip: 6.5, driftGrip: 2.4, collisionRadius: 3.0 },
  sedan: { ...DEFAULT_CAR_PROFILE, label: 'Sedan', topSpeedMps: 74, accelRate: 23, brakeRate: 38, turnRate: 2.25, lateralGrip: 7.2, driftGrip: 2.25 },
  hatchback: { ...DEFAULT_CAR_PROFILE, label: 'Hot Hatch', topSpeedMps: 68, accelRate: 22, brakeRate: 38, turnRate: 2.55, lateralGrip: 7.5, driftGrip: 2.0 },
  f1: { ...DEFAULT_CAR_PROFILE, label: 'Formula 1', topSpeedMps: 103, accelRate: 42, brakeRate: 58, turnRate: 3.1, lateralGrip: 11.4, driftGrip: 3.4, collisionRadius: 2.2 },
  van: { ...DEFAULT_CAR_PROFILE, label: 'Van', topSpeedMps: 56, accelRate: 16, brakeRate: 30, turnRate: 1.8, lateralGrip: 6.2, driftGrip: 2.9, collisionRadius: 2.9 },
  classic: { ...DEFAULT_CAR_PROFILE, label: 'Classic', topSpeedMps: 64, accelRate: 18, brakeRate: 32, turnRate: 2.05, lateralGrip: 5.8, driftGrip: 1.9 },
  bike: { ...DEFAULT_CAR_PROFILE, label: 'Superbike', topSpeedMps: 88, accelRate: 35, brakeRate: 44, turnRate: 2.9, lateralGrip: 8.8, driftGrip: 2.4, collisionRadius: 1.4, isTwoWheeler: true },
  cycle: { ...DEFAULT_CAR_PROFILE, label: 'Bicycle', topSpeedMps: 22, accelRate: 11, brakeRate: 26, turnRate: 2.95, lateralGrip: 9.0, driftGrip: 3.2, collisionRadius: 1.1, isTwoWheeler: true },
  helicopter: { ...DEFAULT_CAR_PROFILE, label: 'Helicopter', topSpeedMps: 84, accelRate: 26, brakeRate: 36, turnRate: 2.4, lateralGrip: 5.2, driftGrip: 3.0, collisionRadius: 3.2, climbRate: 28, isAircraft: true },
  plane: { ...DEFAULT_CAR_PROFILE, label: 'Prop Plane', topSpeedMps: 92, accelRate: 24, brakeRate: 30, turnRate: 1.9, lateralGrip: 5.5, driftGrip: 3.2, collisionRadius: 3.6, climbRate: 24, autoTakeoffSpeedMps: 28, isAircraft: true },
  jet: { ...DEFAULT_CAR_PROFILE, label: 'Fighter Jet', topSpeedMps: 122, accelRate: 40, brakeRate: 38, turnRate: 2.2, lateralGrip: 6.0, driftGrip: 3.6, collisionRadius: 3.6, climbRate: 34, autoTakeoffSpeedMps: 26, isAircraft: true },
  train: { ...DEFAULT_CAR_PROFILE, label: 'Express Train', topSpeedMps: 90, accelRate: 16, brakeRate: 24, turnRate: 1.55, lateralGrip: 10.5, driftGrip: 6.0, collisionRadius: 4.5 },
  bus: { ...DEFAULT_CAR_PROFILE, label: 'Express Bus', topSpeedMps: 52, accelRate: 14, brakeRate: 28, turnRate: 1.65, lateralGrip: 6.8, driftGrip: 3.6, collisionRadius: 3.6 },
  autorickshaw: { ...DEFAULT_CAR_PROFILE, label: 'Auto Rickshaw', topSpeedMps: 38, accelRate: 16, brakeRate: 28, turnRate: 2.75, lateralGrip: 6.8, driftGrip: 1.9, collisionRadius: 1.8 },
  tractor: { ...DEFAULT_CAR_PROFILE, label: 'Tractor', topSpeedMps: 32, accelRate: 13, brakeRate: 26, turnRate: 1.9, lateralGrip: 8.5, driftGrip: 4.5, collisionRadius: 2.8 },
  tank: { ...DEFAULT_CAR_PROFILE, label: 'Battle Tank', topSpeedMps: 36, accelRate: 14, brakeRate: 34, turnRate: 1.8, lateralGrip: 11.0, driftGrip: 7.0, collisionRadius: 3.5 },
  boat: { ...DEFAULT_CAR_PROFILE, label: 'Speedboat', topSpeedMps: 70, accelRate: 21, brakeRate: 26, turnRate: 2.1, lateralGrip: 4.8, driftGrip: 2.2, collisionRadius: 3.0 },
  quad: { ...DEFAULT_CAR_PROFILE, label: 'ATV Quad', topSpeedMps: 54, accelRate: 22, brakeRate: 34, turnRate: 2.7, lateralGrip: 6.6, driftGrip: 1.8, collisionRadius: 1.9 },
};

export const BOOST_MAX_SPEED_MPS = 500 / 3.6; // 500 km/h cap

export function getSurfaceGrip(weather: WeatherMode, season: SeasonMode): number {
  const weatherGrip = weather === 'storm' ? 0.68 : weather === 'rain' ? 0.78 : weather === 'overcast' ? 0.94 : 1.0;
  const seasonGrip = season === 'winter' ? 0.76 : season === 'autumn' ? 0.94 : 1.0;
  return weatherGrip * seasonGrip;
}

export function getHandlingProfile(archetype: CarArchetype): HandlingProfile {
  return HANDLING_PROFILES[archetype] ?? DEFAULT_CAR_PROFILE;
}

export interface KinematicsInput {
  dt: number;
  archetype: CarArchetype;
  weather: WeatherMode;
  season: SeasonMode;
  speed: number;
  lateralSpeed: number;
  heading: number;
  steerAngle: number;
  throttleKey: boolean;
  brakeKey: boolean;
  leftKey: boolean;
  rightKey: boolean;
  handbrake: boolean;
  boostKey: boolean;
  controlsActive: boolean;
  countdownLocked: boolean;
}

export interface KinematicsOutput {
  speed: number;
  lateralSpeed: number;
  heading: number;
  steerAngle: number;
  accel: number;
  throttle: number;
  braking: boolean;
  slip: number;
  isDrifting: boolean;
  driftPointsDelta: number;
  worldDx: number;
  worldDz: number;
}

function dampValue(current: number, target: number, lambda: number, dt: number): number {
  return target + (current - target) * Math.exp(-lambda * dt);
}

/**
 * Pure deterministic vehicle dynamics step with archetype profiles,
 * lateral slip / drift physics, weather/season grip, and booster coast-down.
 */
export function stepVehicleKinematics(input: KinematicsInput): KinematicsOutput {
  const dt = Math.max(0.001, Math.min(0.05, input.dt));
  const profile = getHandlingProfile(input.archetype);
  const grip = getSurfaceGrip(input.weather, input.season);

  const throttleActive = input.controlsActive && (input.throttleKey || input.boostKey);
  const brakeActive = input.controlsActive && input.brakeKey;
  const handbrake = input.controlsActive && input.handbrake;
  const boostKey = input.controlsActive && input.boostKey;

  const normalMaxSpeedMps = profile.topSpeedMps * (input.season === 'winter' ? 0.92 : 1.0);
  const boostMult = boostKey ? Math.max(1.85, 2.55 * (76 / Math.max(38, profile.topSpeedMps))) : 1.0;

  let accel = 0;
  let braking = false;
  let slip = 0;

  if (brakeActive) {
    if (input.speed > 0.8) {
      accel = -profile.brakeRate * Math.max(0.72, grip);
      braking = true;
    } else {
      accel = -Math.max(12, profile.accelRate * 0.62) * Math.max(0.78, grip);
    }
  } else if (boostKey) {
    const speedNorm = Math.max(0, input.speed / BOOST_MAX_SPEED_MPS);
    accel = profile.accelRate * boostMult * (1.0 - speedNorm * 0.42) * Math.max(0.88, grip);
    if (input.speed < 0) accel = profile.brakeRate * 1.1;
  } else if (throttleActive) {
    if (input.speed > normalMaxSpeedMps) {
      // Smooth aerodynamic coast-down when releasing booster above normal top speed
      accel = -(input.speed - normalMaxSpeedMps) * 0.55 - 2.2;
    } else {
      const speedNorm = Math.max(0, input.speed / Math.max(1, normalMaxSpeedMps));
      accel = profile.accelRate * (1.0 - speedNorm * 0.54) * grip;
      if (input.speed < 0) accel = profile.brakeRate * 1.08;
    }
  } else {
    accel = -input.speed * profile.aeroDrag - Math.sign(input.speed) * Math.min(Math.abs(input.speed), 1.8);
  }

  if (handbrake) {
    accel -= Math.sign(input.speed) * (profile.brakeRate * 0.66);
    braking = true;
    if (Math.abs(input.speed) > 7) slip = 0.85;
  }

  let nextSpeed = input.speed;
  let throttle = throttleActive ? 1 : 0;

  if (input.controlsActive && !input.countdownLocked) {
    nextSpeed = Math.max(-profile.reverseMaxMps, Math.min(BOOST_MAX_SPEED_MPS, input.speed + accel * dt));
  } else {
    nextSpeed = 0;
    throttle = 0;
  }

  // Smooth steering angle with gentle speed-sensitive self-centering
  const steerInput = input.controlsActive && !input.countdownLocked
    ? (input.leftKey ? 1 : 0) - (input.rightKey ? 1 : 0)
    : 0;
  const steerRate = steerInput === 0 ? 11.5 : 8.5;
  const nextSteer = dampValue(input.steerAngle, steerInput, steerRate, dt);

  const absSpeed = Math.abs(nextSpeed);
  const speedTurnFactor =
    Math.min(1, absSpeed / 7.5) * (1 / (1 + absSpeed * 0.01));
  const turnDir = nextSpeed >= -0.1 ? 1 : -1;
  const yawRate =
    nextSteer *
    profile.turnRate *
    speedTurnFactor *
    turnDir *
    (handbrake ? 1.48 : 1.0) *
    (0.76 + grip * 0.24);
  const nextHeading = input.heading + yawRate * dt;

  // Lateral velocity (real rear-slip drift feel instead of rigid rails!)
  const desiredLat =
    handbrake && absSpeed > 8
      ? -nextSteer * Math.min(16, absSpeed * 0.42) * (1.25 - grip * 0.28)
      : absSpeed > 18 && Math.abs(nextSteer) > 0.35
        ? -nextSteer * Math.min(7.5, (absSpeed - 14) * 0.14) * (1.3 - grip * 0.35)
        : 0;
  const latLambda = handbrake ? profile.driftGrip : profile.lateralGrip * grip;
  const nextLateral =
    input.controlsActive && !input.countdownLocked
      ? dampValue(input.lateralSpeed, desiredLat, latLambda, dt)
      : 0;

  const latMag = Math.abs(nextLateral);
  if (latMag > 1.6 && absSpeed > 9) {
    slip = Math.max(slip, Math.min(1, (latMag - 1.2) / 10));
  }
  const isDrifting = !profile.isAircraft && absSpeed > 11 && latMag > 2.4;
  const driftPointsDelta = isDrifting ? latMag * (absSpeed / 16) * dt * 14 : 0;

  // Combine forward and lateral velocity in world XZ plane
  const sinH = Math.sin(nextHeading);
  const cosH = Math.cos(nextHeading);
  // Right vector is (cosH, -sinH)
  const worldDx = (sinH * nextSpeed + cosH * nextLateral) * dt;
  const worldDz = (cosH * nextSpeed - sinH * nextLateral) * dt;

  return {
    speed: nextSpeed,
    lateralSpeed: nextLateral,
    heading: nextHeading,
    steerAngle: nextSteer,
    accel,
    throttle,
    braking,
    slip,
    isDrifting,
    driftPointsDelta,
    worldDx,
    worldDz,
  };
}
