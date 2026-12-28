import type { ActiveMissionState, MissionDef } from './types';
import { TOTAL_ROAD_LENGTH, getRoadSample } from './worldMath';

export const MISSION_STORAGE_KEY = 'nexus_drive_progress_v1';

export interface SavedProgress {
  credits: number;
  completedIds: string[];
  bestTimes: Record<string, number>;
}

export const MISSIONS: MissionDef[] = [
  {
    id: 'coastal-sprint',
    title: 'Coastal Sprint',
    subtitle: 'Race through 5 oceanfront checkpoints',
    type: 'checkpoints',
    biome: 'Ocean Coast',
    startS: 0.045,
    checkpointsS: [0.095, 0.145, 0.195, 0.255, 0.315],
    timeLimitSec: 52,
    rewardCredits: 1200,
  },
  {
    id: 'apex-speed-trap',
    title: 'Apex Speed Trap',
    subtitle: 'Hit 220 km/h before the coast bend',
    type: 'speed_trap',
    biome: 'City District',
    startS: 0.02,
    checkpointsS: [0.16],
    targetSpeedKmh: 220,
    timeLimitSec: 34,
    rewardCredits: 1500,
  },
  {
    id: 'alpine-climb',
    title: 'Alpine Switchback',
    subtitle: 'Climb the pass with under 20% damage',
    type: 'clean_climb',
    biome: 'Alpine Pass',
    startS: 0.42,
    checkpointsS: [0.47, 0.52, 0.57, 0.62, 0.66],
    maxDamagePct: 20,
    timeLimitSec: 56,
    rewardCredits: 1800,
  },
  {
    id: 'tunnel-blitz',
    title: 'Harbor Tunnel Blitz',
    subtitle: 'Clear the underground tunnel in 20s',
    type: 'tunnel_blitz',
    biome: 'Harbor Tunnel',
    startS: 0.665,
    checkpointsS: [0.715, 0.76, 0.808],
    timeLimitSec: 20,
    rewardCredits: 2100,
  },
  {
    id: 'drift-master',
    title: 'Harbor Drift Show',
    subtitle: 'Score 1,200 drift points with Space',
    type: 'drift',
    biome: 'Countryside',
    startS: 0.815,
    checkpointsS: [],
    targetDriftScore: 1200,
    timeLimitSec: 45,
    rewardCredits: 2400,
  },
  {
    id: 'grand-loop',
    title: 'Grand Coastal Tour',
    subtitle: 'Clear 8 checkpoints across all biomes',
    type: 'checkpoints',
    biome: 'Ocean Coast',
    startS: 0.0,
    checkpointsS: [0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 0.99],
    timeLimitSec: 118,
    rewardCredits: 3500,
  },
];

export function loadSavedProgress(storage?: Storage): SavedProgress {
  const fallback: SavedProgress = { credits: 0, completedIds: [], bestTimes: {} };
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return fallback;
    const raw = store.getItem(MISSION_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SavedProgress>;
    const credits = typeof parsed.credits === 'number' && Number.isFinite(parsed.credits) ? Math.max(0, Math.round(parsed.credits)) : 0;
    const completedIds = Array.isArray(parsed.completedIds)
      ? Array.from(new Set(parsed.completedIds.filter((id): id is string => typeof id === 'string')))
      : [];
    const bestTimes: Record<string, number> = {};
    if (parsed.bestTimes && typeof parsed.bestTimes === 'object') {
      for (const [k, v] of Object.entries(parsed.bestTimes)) {
        if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
          bestTimes[k] = Number(v.toFixed(2));
        }
      }
    }
    return { credits, completedIds, bestTimes };
  } catch {
    return fallback;
  }
}

export function saveProgress(progress: SavedProgress, storage?: Storage): void {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return;
    store.setItem(MISSION_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // ignore quota or sandbox errors
  }
}

export function getMissionById(id: string | null | undefined): MissionDef | null {
  if (!id) return null;
  return MISSIONS.find((m) => m.id === id) ?? null;
}

export function createIdleMissionState(progress: SavedProgress): ActiveMissionState {
  return {
    phase: 'idle',
    missionId: null,
    title: '',
    subtitle: '',
    type: null,
    checkpointIndex: 0,
    totalCheckpoints: 0,
    nextCheckpointS: null,
    nextCheckpointX: null,
    nextCheckpointZ: null,
    nextCheckpointDistM: 0,
    elapsedSec: 0,
    timeRemainingSec: 0,
    timeLimitSec: 0,
    progressPct: 0,
    targetSpeedKmh: 0,
    peakSpeedKmh: 0,
    driftScore: 0,
    targetDriftScore: 0,
    damageTaken: 0,
    maxDamagePct: 100,
    rewardCredits: 0,
    completedIds: [...progress.completedIds],
    bestTimes: { ...progress.bestTimes },
    failReason: null,
  };
}

export function createActiveMissionState(
  mission: MissionDef,
  progress: SavedProgress,
): ActiveMissionState {
  const firstS = mission.checkpointsS.length > 0 ? mission.checkpointsS[0] : null;
  const firstPos = firstS !== null ? getRoadSample(firstS) : null;
  return {
    phase: 'active',
    missionId: mission.id,
    title: mission.title,
    subtitle: mission.subtitle,
    type: mission.type,
    checkpointIndex: 0,
    totalCheckpoints: mission.checkpointsS.length,
    nextCheckpointS: firstS,
    nextCheckpointX: firstPos?.x ?? null,
    nextCheckpointZ: firstPos?.z ?? null,
    nextCheckpointDistM: 0,
    elapsedSec: 0,
    timeRemainingSec: mission.timeLimitSec,
    timeLimitSec: mission.timeLimitSec,
    progressPct: 0,
    targetSpeedKmh: mission.targetSpeedKmh ?? 0,
    peakSpeedKmh: 0,
    driftScore: 0,
    targetDriftScore: mission.targetDriftScore ?? 0,
    damageTaken: 0,
    maxDamagePct: mission.maxDamagePct ?? 100,
    rewardCredits: mission.rewardCredits,
    completedIds: [...progress.completedIds],
    bestTimes: { ...progress.bestTimes },
    failReason: null,
  };
}

export function circularRoadDeltaMeters(fromS: number, toS: number): number {
  let ds = toS - fromS;
  if (ds < -0.5) ds += 1;
  if (ds > 0.5) ds -= 1;
  return Math.abs(ds) * TOTAL_ROAD_LENGTH;
}

export interface MissionStepInput {
  dt: number;
  playerX: number;
  playerZ: number;
  roadProgress: number;
  speedKmh: number;
  driftPointsDelta: number;
  damageDelta: number;
}

export interface MissionStepResult {
  state: ActiveMissionState;
  checkpointCleared: boolean;
  completedNow: boolean;
  failedNow: boolean;
  earnedCredits: number;
}

/**
 * Pure mission progression step. Never mutates the input state.
 */
export function stepMissionState(
  current: ActiveMissionState,
  mission: MissionDef,
  input: MissionStepInput,
): MissionStepResult {
  if (current.phase !== 'active') {
    return {
      state: current,
      checkpointCleared: false,
      completedNow: false,
      failedNow: false,
      earnedCredits: 0,
    };
  }

  const dt = Math.max(0, Math.min(0.1, input.dt));
  const elapsedSec = current.elapsedSec + dt;
  const timeRemainingSec = Math.max(0, mission.timeLimitSec - elapsedSec);
  const peakSpeedKmh = Math.max(current.peakSpeedKmh, Math.round(input.speedKmh));
  const driftScore = Math.round(current.driftScore + Math.max(0, input.driftPointsDelta));
  const damageTaken = Math.min(100, current.damageTaken + Math.max(0, input.damageDelta));

  let checkpointIndex = current.checkpointIndex;
  let checkpointCleared = false;
  let completedNow = false;
  let failedNow = false;
  let failReason: string | null = null;
  let earnedCredits = 0;

  // Check checkpoint hit (within 24m radius of gate center)
  if (mission.checkpointsS.length > 0 && checkpointIndex < mission.checkpointsS.length) {
    const targetS = mission.checkpointsS[checkpointIndex];
    const gate = getRoadSample(targetS);
    const dist = Math.hypot(input.playerX - gate.x, input.playerZ - gate.z);
    if (dist <= 24) {
      checkpointIndex++;
      checkpointCleared = true;
    }
  }

  // Evaluate mission-type specific win/loss conditions
  if (mission.type === 'speed_trap') {
    const target = mission.targetSpeedKmh ?? 220;
    if (peakSpeedKmh >= target) {
      completedNow = true;
    } else if (checkpointIndex >= mission.checkpointsS.length && mission.checkpointsS.length > 0) {
      failedNow = true;
      failReason = `Reached only ${peakSpeedKmh} / ${target} km/h`;
    }
  } else if (mission.type === 'drift') {
    const target = mission.targetDriftScore ?? 1200;
    if (driftScore >= target) {
      completedNow = true;
    }
  } else if (mission.type === 'clean_climb') {
    const maxDmg = mission.maxDamagePct ?? 20;
    if (damageTaken > maxDmg) {
      failedNow = true;
      failReason = `Damage exceeded ${maxDmg}%`;
    } else if (checkpointIndex >= mission.checkpointsS.length) {
      completedNow = true;
    }
  } else {
    // checkpoints or tunnel_blitz
    if (mission.checkpointsS.length > 0 && checkpointIndex >= mission.checkpointsS.length) {
      completedNow = true;
    }
  }

  if (!completedNow && !failedNow && timeRemainingSec <= 0) {
    failedNow = true;
    failReason = 'Time expired';
  }

  const nextS =
    !completedNow && !failedNow && checkpointIndex < mission.checkpointsS.length
      ? mission.checkpointsS[checkpointIndex]
      : null;
  const nextSample = nextS !== null ? getRoadSample(nextS) : null;
  const nextCheckpointDistM =
    nextSample !== null
      ? Math.round(Math.hypot(input.playerX - nextSample.x, input.playerZ - nextSample.z))
      : 0;

  let progressPct = 0;
  if (completedNow) {
    progressPct = 100;
  } else if (mission.type === 'speed_trap') {
    progressPct = Math.min(99, Math.round((peakSpeedKmh / Math.max(1, mission.targetSpeedKmh ?? 220)) * 100));
  } else if (mission.type === 'drift') {
    progressPct = Math.min(99, Math.round((driftScore / Math.max(1, mission.targetDriftScore ?? 1200)) * 100));
  } else if (mission.checkpointsS.length > 0) {
    progressPct = Math.round((checkpointIndex / mission.checkpointsS.length) * 100);
  }

  const completedIds = [...current.completedIds];
  const bestTimes = { ...current.bestTimes };
  let phase: ActiveMissionState['phase'] = 'active';

  if (completedNow) {
    phase = 'completed';
    const isFirstClear = !completedIds.includes(mission.id);
    if (isFirstClear) completedIds.push(mission.id);
    const roundedTime = Number(elapsedSec.toFixed(2));
    const prevBest = bestTimes[mission.id];
    if (prevBest === undefined || roundedTime < prevBest) {
      bestTimes[mission.id] = roundedTime;
    }
    // Bonus credits for first clear, replay payout 50%
    earnedCredits = isFirstClear ? mission.rewardCredits : Math.round(mission.rewardCredits * 0.5);
  } else if (failedNow) {
    phase = 'failed';
  }

  return {
    state: {
      ...current,
      phase,
      checkpointIndex,
      nextCheckpointS: nextS,
      nextCheckpointX: nextSample?.x ?? null,
      nextCheckpointZ: nextSample?.z ?? null,
      nextCheckpointDistM,
      elapsedSec: Number(elapsedSec.toFixed(2)),
      timeRemainingSec: Number(timeRemainingSec.toFixed(2)),
      progressPct,
      peakSpeedKmh,
      driftScore,
      damageTaken: Math.round(damageTaken),
      completedIds,
      bestTimes,
      failReason,
    },
    checkpointCleared,
    completedNow,
    failedNow,
    earnedCredits,
  };
}
