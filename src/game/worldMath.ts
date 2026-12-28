import type { BiomeName } from './types';

export const ROAD_WIDTH = 22;
export const HALF_ROAD = ROAD_WIDTH / 2;
export const SHOULDER_WIDTH = 3.2;
export const SEA_LEVEL = 0;

export const TUNNEL_START_S = 0.675;
export const TUNNEL_END_S = 0.805;
export const TUNNEL_HEIGHT = 9.2;

export const LOOP_SAMPLES = 720;

export interface RoadSample {
  s: number;
  x: number;
  y: number;
  z: number;
  tx: number; // unit tangent x
  ty: number; // unit tangent y
  tz: number; // unit tangent z
  nx: number; // unit right normal x (horizontal)
  nz: number; // unit right normal z (horizontal)
  inTunnel: boolean;
  biome: BiomeName;
  distFromStart: number;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function getBiomeAtProgress(s: number): BiomeName {
  const u = ((s % 1) + 1) % 1;
  if (u >= TUNNEL_START_S && u <= TUNNEL_END_S) return 'Harbor Tunnel';
  if (u < 0.22) return 'City District';
  if (u < 0.45) return 'Ocean Coast';
  if (u < TUNNEL_START_S) return 'Alpine Pass';
  return 'Countryside';
}

export function isProgressInTunnel(s: number): boolean {
  const u = ((s % 1) + 1) % 1;
  return u >= TUNNEL_START_S && u <= TUNNEL_END_S;
}

/**
 * Raw closed-loop grand coastal circuit parametric coordinates.
 * Sweeps smoothly along downtown bay, golden sandy oceanfront, winding
 * mountain climb, underground tunnel through massif, and rolling countryside.
 */
function rawRoadPoint(s: number): { x: number; y: number; z: number } {
  const u = ((s % 1) + 1) % 1;
  const a = u * Math.PI * 2;

  // Base sculpted coastal figure (~1.1 km across, ~3.8 km loop)
  const rBase =
    495 +
    75 * Math.cos(a * 2 - 0.35) +
    46 * Math.sin(a * 3 + 0.5) -
    24 * Math.cos(a * 4 + 0.2);

  const x = Math.cos(a) * rBase + 38 * Math.sin(a * 2);
  const z = Math.sin(a) * (rBase * 0.86) - 22 * Math.cos(a * 3);

  // Smooth elevation profile:
  // City waterfront: 3.0m
  // Ocean beach highway: 3.6m - 5.2m
  // Alpine mountain pass: rises smoothly up to ~28m
  // Harbor Tunnel: descends smoothly from 20m -> 9m through the mountain
  // Countryside: rolling 5m -> 3m back to city
  const climb = smoothstep(0.42, 0.58, u);
  const plateau = 1 - smoothstep(0.66, 0.82, u);
  const mountainY = climb * plateau * 24.0;
  const coastalUndulation =
    Math.sin(a * 2 + 0.4) * 1.4 +
    Math.sin(a * 5) * 0.55 * (1 - smoothstep(0.0, 0.22, u));
  const y = 3.2 + mountainY + coastalUndulation;

  return { x, y, z };
}

export const ROAD_SAMPLES: RoadSample[] = [];
export let TOTAL_ROAD_LENGTH = 0;

function initSamples() {
  if (ROAD_SAMPLES.length > 0) return;
  const rawPts: Array<{ x: number; y: number; z: number }> = [];
  for (let i = 0; i < LOOP_SAMPLES; i++) {
    rawPts.push(rawRoadPoint(i / LOOP_SAMPLES));
  }

  let accumDist = 0;
  for (let i = 0; i < LOOP_SAMPLES; i++) {
    const prev = rawPts[(i - 1 + LOOP_SAMPLES) % LOOP_SAMPLES];
    const curr = rawPts[i];
    const next = rawPts[(i + 1) % LOOP_SAMPLES];

    if (i > 0) {
      accumDist += Math.hypot(curr.x - prev.x, curr.y - prev.y, curr.z - prev.z);
    }

    let tx = next.x - prev.x;
    let ty = next.y - prev.y;
    let tz = next.z - prev.z;
    const tLen = Math.hypot(tx, ty, tz) || 1;
    tx /= tLen;
    ty /= tLen;
    tz /= tLen;

    // Horizontal right-hand normal perpendicular to tangent (for cross-section & lanes)
    let nx = -tz;
    let nz = tx;
    const nLen = Math.hypot(nx, nz) || 1;
    nx /= nLen;
    nz /= nLen;

    const s = i / LOOP_SAMPLES;
    ROAD_SAMPLES.push({
      s,
      x: curr.x,
      y: curr.y,
      z: curr.z,
      tx,
      ty,
      tz,
      nx,
      nz,
      inTunnel: isProgressInTunnel(s),
      biome: getBiomeAtProgress(s),
      distFromStart: accumDist,
    });
  }

  const last = rawPts[LOOP_SAMPLES - 1];
  const first = rawPts[0];
  TOTAL_ROAD_LENGTH = accumDist + Math.hypot(first.x - last.x, first.y - last.y, first.z - last.z);
}

initSamples();

export function getRoadSample(s: number): RoadSample {
  const u = ((s % 1) + 1) % 1;
  const f = u * LOOP_SAMPLES;
  const i0 = Math.floor(f) % LOOP_SAMPLES;
  const i1 = (i0 + 1) % LOOP_SAMPLES;
  const t = f - Math.floor(f);

  const a = ROAD_SAMPLES[i0];
  const b = ROAD_SAMPLES[i1];

  const tx = a.tx + (b.tx - a.tx) * t;
  const ty = a.ty + (b.ty - a.ty) * t;
  const tz = a.tz + (b.tz - a.tz) * t;
  const tLen = Math.hypot(tx, ty, tz) || 1;

  const nx = -(tz / tLen);
  const nz = tx / tLen;
  const nLen = Math.hypot(nx, nz) || 1;

  return {
    s: u,
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
    tx: tx / tLen,
    ty: ty / tLen,
    tz: tz / tLen,
    nx: nx / nLen,
    nz: nz / nLen,
    inTunnel: isProgressInTunnel(u),
    biome: getBiomeAtProgress(u),
    distFromStart: a.distFromStart + (b.distFromStart - a.distFromStart) * t,
  };
}

export interface ClosestRoadResult {
  sample: RoadSample;
  distSq: number;
  dist: number;
  signedOffset: number; // positive = right side of tangent (outer), negative = inner
  s: number;
}

/**
 * Finds closest point on the road loop. Optionally uses a hint progress `hintS`
 * for O(1) per-frame lookup during driving physics.
 */
export function findClosestRoad(x: number, z: number, hintS?: number): ClosestRoadResult {
  let bestIdx = 0;
  let bestDistSq = Infinity;

  if (hintS !== undefined) {
    const center = Math.floor((((hintS % 1) + 1) % 1) * LOOP_SAMPLES);
    const window = 28;
    for (let d = -window; d <= window; d++) {
      const i = (center + d + LOOP_SAMPLES) % LOOP_SAMPLES;
      const p = ROAD_SAMPLES[i];
      const dx = x - p.x;
      const dz = z - p.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = i;
      }
    }
  } else {
    for (let i = 0; i < LOOP_SAMPLES; i++) {
      const p = ROAD_SAMPLES[i];
      const dx = x - p.x;
      const dz = z - p.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = i;
      }
    }
  }

  // Refine continuously between adjacent samples
  const prev = ROAD_SAMPLES[(bestIdx - 1 + LOOP_SAMPLES) % LOOP_SAMPLES];
  const curr = ROAD_SAMPLES[bestIdx];
  const next = ROAD_SAMPLES[(bestIdx + 1) % LOOP_SAMPLES];

  const vx = x - curr.x;
  const vz = z - curr.z;
  const proj = vx * curr.tx + vz * curr.tz;
  let segLen = 5;
  if (proj >= 0) {
    segLen = Math.hypot(next.x - curr.x, next.z - curr.z) || 1;
  } else {
    segLen = Math.hypot(curr.x - prev.x, curr.z - prev.z) || 1;
  }
  const deltaS = Math.max(-1, Math.min(1, proj / segLen)) / LOOP_SAMPLES;
  const refinedS = (((curr.s + deltaS) % 1) + 1) % 1;
  const sample = getRoadSample(refinedS);

  const rx = x - sample.x;
  const rz = z - sample.z;
  const distSq = rx * rx + rz * rz;
  const signedOffset = rx * sample.nx + rz * sample.nz;

  return {
    sample,
    distSq,
    dist: Math.sqrt(distSq),
    signedOffset,
    s: refinedS,
  };
}

/** Deterministic smooth value noise for natural mountains, beaches, and meadows */
function hash2(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

export function fbm(x: number, z: number): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < 4; i++) {
    const px = x * freq;
    const pz = z * freq;
    const ix = Math.floor(px);
    const iz = Math.floor(pz);
    const fx = px - ix;
    const fz = pz - iz;
    const ux = fx * fx * (3 - 2 * fx);
    const uz = fz * fz * (3 - 2 * fz);
    const a = hash2(ix, iz);
    const b = hash2(ix + 1, iz);
    const c = hash2(ix, iz + 1);
    const d = hash2(ix + 1, iz + 1);
    const mix = a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
    value += mix * amp;
    freq *= 2.02;
    amp *= 0.5;
  }
  return value;
}

/**
 * Evaluates procedural terrain elevation (outside the tunnel ceiling rock dome,
 * drops seamlessly to ocean seabed along the east/south coast).
 */
export function getTerrainHeight(x: number, z: number): number {
  const closest = findClosestRoad(x, z);
  const { sample, dist, signedOffset } = closest;
  const angle = sample.s * Math.PI * 2;
  const rFromOrigin = Math.hypot(x, z);

  // Outer ocean dominates eastern & southern side outside the coastal highway
  const isOceanSide = signedOffset > 0 && sample.s > 0.02 && sample.s < 0.48;
  const oceanFactor = isOceanSide ? smoothstep(HALF_ROAD + 8, HALF_ROAD + 62, signedOffset) : 0;

  // Base terrain roll
  const noise = fbm(x * 0.0042, z * 0.0042);
  const detail = fbm(x * 0.015 + 11.4, z * 0.015 - 3.2);

  // Mountain massif rises over the tunnel and alpine section
  const tunnelWeight =
    smoothstep(TUNNEL_START_S - 0.03, TUNNEL_START_S + 0.02, sample.s) *
    (1 - smoothstep(TUNNEL_END_S - 0.02, TUNNEL_END_S + 0.03, sample.s));
  const alpineWeight =
    smoothstep(0.45, 0.55, sample.s) * (1 - smoothstep(0.8, 0.9, sample.s));

  let naturalH = sample.y - 0.4;

  if (isOceanSide) {
    // Smooth sandy beach shelf dipping into deep ocean seabed
    const beachSlope = (1 - oceanFactor) * (sample.y - 0.35) + oceanFactor * (-7.5 - noise * 6.0);
    naturalH = beachSlope;
  } else {
    // Inland terrain rises into skyline plateau, meadows, and alpine peaks
    const inlandDist = Math.abs(signedOffset);
    const farRise = smoothstep(22, 160, inlandDist) * (18 + alpineWeight * 78) * (0.55 + noise * 0.9);
    const outerMountainRing = smoothstep(660, 1080, rFromOrigin) * (sample.s > 0.42 && sample.s < 0.96 ? 120 : 12) * (0.5 + noise);
    const centerValley = (1 - smoothstep(0, 320, rFromOrigin)) * (14 * Math.sin(angle * 0.5 + 0.8) + 8 * noise);
    naturalH =
      sample.y -
      0.35 +
      farRise +
      outerMountainRing +
      centerValley +
      (detail - 0.5) * 3.8 * smoothstep(HALF_ROAD + 8, HALF_ROAD + 40, dist);
  }

  // Carve solid rock mountain directly OVER the tunnel roof (leaving tunnel portals open!)
  if (tunnelWeight > 0.01) {
    const portalMask =
      smoothstep(TUNNEL_START_S + 0.008, TUNNEL_START_S + 0.024, sample.s) *
      (1 - smoothstep(TUNNEL_END_S - 0.024, TUNNEL_END_S - 0.008, sample.s));
    const overRoadRoof = sample.y + TUNNEL_HEIGHT + 24 + noise * 34;
    const widthFalloff = 1 - smoothstep(HALF_ROAD + 22, HALF_ROAD + 130, dist);
    const mountainH = Math.max(naturalH, overRoadRoof * (0.65 + 0.35 * widthFalloff));
    naturalH = naturalH + (mountainH - naturalH) * portalMask * (1 - smoothstep(HALF_ROAD + 14, HALF_ROAD + 160, dist) * 0.45);
    return naturalH;
  }

  // Flatten terrain smoothly right underneath the highway roadbed (outside tunnel)
  const flatten = 1 - smoothstep(HALF_ROAD + 3.0, HALF_ROAD + 18.0, dist);
  return naturalH * (1 - flatten) + (sample.y - 0.28) * flatten;
}
