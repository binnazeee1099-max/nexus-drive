import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MISSIONS,
  createActiveMissionState,
  getMissionById,
  stepMissionState,
} from './missions';
import { getRoadSample } from './worldMath';

test('mission catalog has 6 unique valid missions', () => {
  assert.equal(MISSIONS.length, 6);
  const ids = new Set(MISSIONS.map((m) => m.id));
  assert.equal(ids.size, 6);
  for (const m of MISSIONS) {
    assert.ok(m.timeLimitSec > 0);
    assert.ok(m.rewardCredits > 0);
  }
});

test('checkpoint mission advances and awards full credits on first completion', () => {
  const mission = getMissionById('tunnel-blitz')!;
  let state = createActiveMissionState(mission, {
    credits: 0,
    completedIds: [],
    bestTimes: {},
  });

  let earned = 0;
  for (const s of mission.checkpointsS) {
    const gate = getRoadSample(s);
    const res = stepMissionState(state, mission, {
      dt: 0.05,
      playerX: gate.x,
      playerZ: gate.z,
      roadProgress: s,
      speedKmh: 160,
      driftPointsDelta: 0,
      damageDelta: 0,
    });
    assert.equal(res.checkpointCleared, true);
    state = res.state;
    earned += res.earnedCredits;
  }

  assert.equal(state.phase, 'completed');
  assert.equal(state.progressPct, 100);
  assert.equal(earned, mission.rewardCredits);
  assert.ok(state.completedIds.includes(mission.id));
  assert.ok(typeof state.bestTimes[mission.id] === 'number');
});

test('speed trap mission completes immediately once target speed is reached', () => {
  const mission = getMissionById('apex-speed-trap')!;
  const state = createActiveMissionState(mission, {
    credits: 500,
    completedIds: [],
    bestTimes: {},
  });
  const res = stepMissionState(state, mission, {
    dt: 0.05,
    playerX: 0,
    playerZ: 0,
    roadProgress: 0.05,
    speedKmh: 235,
    driftPointsDelta: 0,
    damageDelta: 0,
  });
  assert.equal(res.completedNow, true);
  assert.equal(res.state.phase, 'completed');
  assert.equal(res.earnedCredits, mission.rewardCredits);
});

test('clean climb mission fails when damage exceeds threshold', () => {
  const mission = getMissionById('alpine-climb')!;
  const state = createActiveMissionState(mission, {
    credits: 0,
    completedIds: [],
    bestTimes: {},
  });
  const res = stepMissionState(state, mission, {
    dt: 0.05,
    playerX: 0,
    playerZ: 0,
    roadProgress: 0.43,
    speedKmh: 90,
    driftPointsDelta: 0,
    damageDelta: 25,
  });
  assert.equal(res.failedNow, true);
  assert.equal(res.state.phase, 'failed');
  assert.ok(res.state.failReason?.includes('Damage'));
});

test('drift mission completes when drift score hits target and times out otherwise', () => {
  const mission = getMissionById('drift-master')!;
  let state = createActiveMissionState(mission, {
    credits: 0,
    completedIds: [mission.id], // replay awards 50%
    bestTimes: { [mission.id]: 30 },
  });
  const winRes = stepMissionState(state, mission, {
    dt: 0.05,
    playerX: 0,
    playerZ: 0,
    roadProgress: 0.85,
    speedKmh: 110,
    driftPointsDelta: 1250,
    damageDelta: 0,
  });
  assert.equal(winRes.completedNow, true);
  assert.equal(winRes.earnedCredits, Math.round(mission.rewardCredits * 0.5));

  // Verify timeout failure path
  state = createActiveMissionState(mission, { credits: 0, completedIds: [], bestTimes: {} });
  state = { ...state, elapsedSec: mission.timeLimitSec - 0.02 };
  const failRes = stepMissionState(state, mission, {
    dt: 0.05,
    playerX: 0,
    playerZ: 0,
    roadProgress: 0.85,
    speedKmh: 60,
    driftPointsDelta: 0,
    damageDelta: 0,
  });
  assert.equal(failRes.failedNow, true);
  assert.equal(failRes.state.failReason, 'Time expired');
});
