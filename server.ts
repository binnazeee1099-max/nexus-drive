import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import { findClosestRoad, getRoadSample, HALF_ROAD, TOTAL_ROAD_LENGTH } from './src/game/worldMath.ts';
import type { CarArchetype, PaintFinish, RacePhase, RaceRacer, RaceState, RemoteVehicleState } from './src/game/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const INSTANCE_CAPACITY = 120;

interface ConnectedPlayer {
  id: string;
  room: string;
  ws: WebSocket;
  state: RemoteVehicleState;
  lastSeen: number;
}

interface TrafficAgent {
  id: string;
  name: string;
  s: number; // progress along loop 0..1
  speedMps: number; // meters per second
  laneOffset: number;
  direction: 1 | -1;
  color: string;
  bodyStyle: 'sedan' | 'suv' | 'coupe';
}

const TRAFFIC_COLORS = [
  '#2c3440',
  '#d7dce2',
  '#1f3a5f',
  '#7c2429',
  '#3e4d41',
  '#8c7b65',
  '#1a1e24',
  '#b4b9c2',
  '#3c4a6b',
  '#6a2e35',
];

const TRAFFIC_AGENTS: TrafficAgent[] = Array.from({ length: 18 }, (_, i) => {
  const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
  const laneIdx = i % 4;
  // Two lanes per direction across the 22m-wide highway
  const laneOffset =
    dir === 1
      ? laneIdx % 2 === 0
        ? 3.1
        : 6.9
      : laneIdx % 2 === 0
        ? -3.1
        : -6.9;

  return {
    id: `traffic-${i + 1}`,
    name: '',
    s: ((i / 18) + (dir === -1 ? 0.03 : 0)) % 1,
    speedMps: 18 + (i % 5) * 3.8, // ~65–120 km/h highway cruise
    laneOffset,
    direction: dir,
    color: TRAFFIC_COLORS[i % TRAFFIC_COLORS.length],
    bodyStyle: i % 3 === 0 ? 'suv' : i % 3 === 1 ? 'sedan' : 'coupe',
  };
});

interface BotAgent {
  id: string;
  name: string;
  s: number;
  baseSpeedMps: number;
  laneBase: number;
  laneAmp: number;
  laneFreq: number;
  phase: number;
  direction: 1 | -1;
  color: string;
  finish: PaintFinish;
  hasSpoiler: boolean;
  archetype: CarArchetype;
}

const BOT_MAX_SPEED_MPS = 180 / 3.6; // 50 m/s (180 km/h max)

const BOT_AGENTS: BotAgent[] = [
  {
    id: 'bot-viper',
    name: 'BOT Viper',
    s: 0.056,
    baseSpeedMps: 42,
    laneBase: 3.1,
    laneAmp: 2.2,
    laneFreq: 0.55,
    phase: 0.2,
    direction: 1,
    color: '#c81d2c',
    finish: 'metallic',
    hasSpoiler: true,
    archetype: 'supercar',
  },
  {
    id: 'bot-ghost',
    name: 'BOT Ghost',
    s: 0.068,
    baseSpeedMps: 44,
    laneBase: 6.2,
    laneAmp: 2.6,
    laneFreq: 0.42,
    phase: 1.4,
    direction: 1,
    color: '#0d1015',
    finish: 'matte',
    hasSpoiler: true,
    archetype: 'bmw',
  },
  {
    id: 'bot-drift',
    name: 'BOT Drift',
    s: 0.088,
    baseSpeedMps: 39,
    laneBase: 4.5,
    laneAmp: 3.2,
    laneFreq: 0.72,
    phase: 2.1,
    direction: 1,
    color: '#ea580c',
    finish: 'metallic',
    hasSpoiler: true,
    archetype: 'jdm',
  },
  {
    id: 'bot-nova',
    name: 'BOT Nova',
    s: 0.145,
    baseSpeedMps: 46,
    laneBase: 3.6,
    laneAmp: 2.0,
    laneFreq: 0.48,
    phase: 0.8,
    direction: 1,
    color: '#1652c4',
    finish: 'chrome',
    hasSpoiler: true,
    archetype: 'hypercar',
  },
  {
    id: 'bot-titan',
    name: 'BOT Titan',
    s: 0.24,
    baseSpeedMps: 36,
    laneBase: 6.4,
    laneAmp: 1.6,
    laneFreq: 0.35,
    phase: 3.1,
    direction: 1,
    color: '#0d5742',
    finish: 'matte',
    hasSpoiler: false,
    archetype: 'suv',
  },
  {
    id: 'bot-pulse',
    name: 'BOT Pulse',
    s: 0.42,
    baseSpeedMps: 43,
    laneBase: 3.8,
    laneAmp: 2.8,
    laneFreq: 0.62,
    phase: 4.0,
    direction: 1,
    color: '#e8b915',
    finish: 'metallic',
    hasSpoiler: true,
    archetype: 'supercar',
  },
  {
    id: 'bot-rogue',
    name: 'BOT Rogue',
    s: 0.64,
    baseSpeedMps: 41,
    laneBase: -3.8,
    laneAmp: 2.2,
    laneFreq: 0.5,
    phase: 5.2,
    direction: -1,
    color: '#7e22ce',
    finish: 'metallic',
    hasSpoiler: true,
    archetype: 'muscle',
  },
  {
    id: 'bot-apex',
    name: 'BOT Apex',
    s: 0.88,
    baseSpeedMps: 45,
    laneBase: 4.8,
    laneAmp: 2.9,
    laneFreq: 0.58,
    phase: 2.7,
    direction: 1,
    color: '#eef2f6',
    finish: 'metallic',
    hasSpoiler: true,
    archetype: 'bmw',
  },
];

// Rough circumference of the parametric coastal loop (~3,450 m)
const APPROX_LOOP_METERS = 3450;

const players = new Map<string, ConnectedPlayer>();

const RACE_DISTANCE_M = 1800;

interface RaceParticipant {
  id: string;
  name: string;
  color: string;
  gridSlot: number;
  prevS: number;
  distanceM: number;
  speedKmh: number;
  finished: boolean;
  finishTimeSec: number | null;
}

interface RoomRace {
  room: string;
  phase: Exclude<RacePhase, 'idle'>;
  hostId: string;
  startS: number;
  raceDistanceM: number;
  countdownEndsAt: number;
  startedAt: number;
  firstFinishAt: number | null;
  participants: Map<string, RaceParticipant>;
}

const roomRaces = new Map<string, RoomRace>();

function buildRoomRaceState(race: RoomRace | undefined, now: number): RaceState | null {
  if (!race || race.participants.size === 0) return null;
  const elapsedSec =
    race.phase === 'racing' || race.phase === 'finished'
      ? Math.max(0, (now - race.startedAt) / 1000)
      : 0;
  const countdownSec =
    race.phase === 'countdown' ? Math.max(0, (race.countdownEndsAt - now) / 1000) : 0;

  const list = Array.from(race.participants.values());
  list.sort((a, b) => {
    if (a.finished && b.finished) {
      return (a.finishTimeSec ?? 9999) - (b.finishTimeSec ?? 9999);
    }
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.distanceM - a.distanceM;
  });

  const racers: RaceRacer[] = list.map((p, idx) => ({
    id: p.id,
    name: p.name,
    color: p.color,
    isBot: false,
    progress: Math.max(0, Math.min(1, p.distanceM / race.raceDistanceM)),
    distanceM: Math.round(p.distanceM),
    speedKmh: Math.round(p.speedKmh),
    position: idx + 1,
    finished: p.finished,
    finishTimeSec: p.finishTimeSec,
  }));

  const winner = racers.find((r) => r.finished);
  return {
    mode: 'players',
    phase: race.phase,
    raceDistanceM: race.raceDistanceM,
    countdownSec: Number(countdownSec.toFixed(1)),
    elapsedSec: Number(elapsedSec.toFixed(1)),
    myPosition: 1,
    totalRacers: racers.length,
    racers,
    winnerName: winner ? winner.name : null,
    hostId: race.hostId,
    joined: true,
  };
}

function getGridPose(startS: number, slot: number) {
  const row = Math.floor(slot / 2);
  const laneOffset = slot % 2 === 0 ? 3.1 : -3.1;
  const sBack = ((startS - (row * 8.5) / APPROX_LOOP_METERS) % 1 + 1) % 1;
  const sample = getRoadSample(sBack);
  return {
    s: sBack,
    x: sample.x + sample.nx * laneOffset,
    y: sample.y,
    z: sample.z + sample.nz * laneOffset,
    heading: Math.atan2(sample.tx, sample.tz),
  };
}

function sanitizeString(input: unknown, fallback: string, maxLen = 18): string {
  if (typeof input !== 'string') return fallback;
  const cleaned = input.replace(/[^\w\s-]/g, '').trim().slice(0, maxLen);
  return cleaned || fallback;
}

function sanitizeRoom(input: unknown): string {
  if (typeof input !== 'string') return 'COAST-1';
  const cleaned = input.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 14);
  return cleaned || 'COAST-1';
}

function sanitizePlate(input: unknown): string {
  if (typeof input !== 'string') return 'KL 01 NX 1';
  const cleaned = input
    .toUpperCase()
    .replace(/[^A-Z0-9 -]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 12);
  return cleaned || 'KL 01 NX 1';
}

function getRoomPlayers(room: string): ConnectedPlayer[] {
  const list: ConnectedPlayer[] = [];
  for (const p of players.values()) {
    if (p.room === room) list.push(p);
  }
  return list;
}

function clampFinite(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeColor(input: unknown, fallback = '#c8d1dc'): string {
  if (typeof input === 'string' && /^#[0-9a-fA-F]{6}$/.test(input)) return input;
  return fallback;
}

function sanitizeFinish(input: unknown): PaintFinish {
  if (input === 'matte' || input === 'chrome' || input === 'metallic') return input;
  return 'metallic';
}

const VALID_ARCHETYPES: ReadonlySet<string> = new Set<CarArchetype>([
  'bmw',
  'supercar',
  'hypercar',
  'muscle',
  'jdm',
  'suv',
  'truck',
  'sedan',
  'hatchback',
  'f1',
  'van',
  'classic',
  'bike',
  'cycle',
  'helicopter',
  'plane',
  'jet',
  'train',
  'bus',
  'autorickshaw',
  'tractor',
  'tank',
  'boat',
  'quad',
]);

function sanitizeArchetype(input: unknown, fallback: CarArchetype = 'sedan'): CarArchetype {
  if (typeof input === 'string' && VALID_ARCHETYPES.has(input)) {
    return input as CarArchetype;
  }
  return fallback;
}

function normalizeArchetypeAlias(rawArch: string, vehicleName: string): CarArchetype {
  const cleanArch = rawArch.toLowerCase().trim().replace(/[\s-]+/g, '_');
  const combined = `${rawArch} ${vehicleName}`.toLowerCase();

  // Disambiguate water/two-wheeler names that share words with aircraft ("jet ski", "apache rtr")
  if (/\b(jetski|jet\s*ski|waverunner|speedboat|speed\s*boat|yacht|motorboat|ferry|catamaran|submarine|ship|boat)\b/.test(combined)) {
    return 'boat';
  }
  if (/\b(apache\s*rtr|tvs\s*apache)\b/.test(combined)) {
    return 'bike';
  }

  // Always check explicit jet / aircraft / specialty distinctions from name + rawArch first
  if (/\b(fighter\s*jet|private\s*jet|stealth\s*jet|jet\s*plane|jet\s*aircraft|airliner|warplane|supersonic|f-?14|f-?15|f-?16|f-?18|f-?22|f-?35|rafale|sukhoi|su-?\d+|mig-?\d*|eurofighter|typhoon|tejas|concorde|boeing|airbus|gulfstream|learjet|b-?2|sr-?71|harrier|tomcat|raptor|jet)\b/.test(combined) || cleanArch === 'jet' || cleanArch.includes('fighter')) {
    return 'jet';
  }
  if (/\b(helicopter|chopper|heli|apache|black\s*hawk|chinook|bell\s*\d+|quadcopter|drone)\b/.test(combined) || cleanArch.includes('heli')) {
    return 'helicopter';
  }
  if (/\b(propeller|cessna|biplane|glider|seaplane|aeroplane|airplane|aircraft|plane|piper)\b/.test(combined) || cleanArch === 'airplane' || cleanArch === 'aeroplane') {
    return 'plane';
  }

  // If the model already returned a valid enum value (and wasn't a jet/plane mismatch above), use it directly
  if (VALID_ARCHETYPES.has(cleanArch)) {
    return cleanArch as CarArchetype;
  }

  // Map common Gemini synonyms / free-text categories so they never silently fall back to BMW
  if (/\b(motorcycle|motorbike|sportbike|superbike|dirt\s*bike|cruiser|scooter|vespa|activa|ducati|ktm|kawasaki|ninja|yamaha|r15|r1|hayabusa|harley|royal\s*enfield|bullet|honda\s*cbr|pulsar|apache\s*rtr|bike)\b/.test(combined)) {
    return 'bike';
  }
  if (/\b(bicycle|bmx|mountain\s*bike|road\s*bike|mtb|cycle|pedicab)\b/.test(combined)) {
    return 'cycle';
  }
  if (/\b(auto\s*rickshaw|tuk\s*tuk|tuktuk|rickshaw|bajaj\s*re|three\s*wheeler|3\s*wheeler)\b/.test(combined)) {
    return 'autorickshaw';
  }
  if (/\b(ksrtc|coach|school\s*bus|city\s*bus|tourist\s*bus|double\s*decker|bus)\b/.test(combined)) {
    return 'bus';
  }
  if (/\b(locomotive|vande\s*bharat|metro|tram|subway|rail|bullet\s*train|train)\b/.test(combined)) {
    return 'train';
  }
  if (/\b(lorry|pickup|pick\s*up|semi\s*truck|dump\s*truck|container|f-?150|silverado|ram\s*1500|cybertruck|hilux|raptor|tundra|truck)\b/.test(combined)) {
    return 'truck';
  }
  if (/\b(tractor|john\s*deere|mahindra\s*arjun|jcb|excavator|bulldozer|harvester)\b/.test(combined)) {
    return 'tractor';
  }
  if (/\b(army\s*tank|battle\s*tank|abrams|panzer|t-?90|leopard\s*2|tank|armored|apc)\b/.test(combined)) {
    return 'tank';
  }
  if (/\b(yacht|speedboat|speed\s*boat|jetski|jet\s*ski|motorboat|ship|ferry|boat|catamaran|submarine)\b/.test(combined)) {
    return 'boat';
  }
  if (/\b(atv|quad\s*bike|four\s*wheeler|buggy|utv|quad)\b/.test(combined)) {
    return 'quad';
  }
  if (/\b(formula\s*1|formula\s*one|f1|indycar|open\s*wheel|race\s*car|kart|go\s*kart)\b/.test(combined)) {
    return 'f1';
  }
  if (/\b(hypercar|hyper\s*car|bugatti|koenigsegg|pagani|mclaren\s*p1|jesko|chiron|veyron|valkyrie|laferrari|rimac)\b/.test(combined)) {
    return 'hypercar';
  }
  if (/\b(supercar|super\s*car|sports?\s*car|lamborghini|ferrari|mclaren|porsche\s*911|audi\s*r8|huracan|aventador|corvette|aston\s*martin|viper|coupe)\b/.test(combined)) {
    return 'supercar';
  }
  if (/\b(muscle|mustang|camaro|challenger|charger|hellcat|shelby|trans\s*am|chevelle)\b/.test(combined)) {
    return 'muscle';
  }
  if (/\b(jdm|supra|gtr|gt-?r|skyline|rx-?7|rx7|nsx|evo|lancer|impreza|wrx|silvia|s15|350z|370z|miata|civic\s*type)\b/.test(combined)) {
    return 'jdm';
  }
  if (/\b(suv|crossover|4x4|jeep|thar|wrangler|g-?\s*wagon|g63|defender|land\s*rover|range\s*rover|fortuner|pajero|land\s*cruiser|urus|cayenne|x5|x7|innova|scorpio|bolero|creta)\b/.test(combined)) {
    return 'suv';
  }
  if (/\b(minivan|van|camper|rv|caravan|traveller|sprinter|hiace|eeco|omni)\b/.test(combined)) {
    return 'van';
  }
  if (/\b(hatchback|hatch|polo|golf|swift|i20|baleno|mini\s*cooper|fiesta|alto|wagon\s*r|jazz|yaris|compact)\b/.test(combined)) {
    return 'hatchback';
  }
  if (/\b(vintage|classic|retro|antique|ambassador|beetle|contessa|oldtimer|hot\s*rod)\b/.test(combined)) {
    return 'classic';
  }
  if (/\b(bmw|m3|m4|m5|m2|m8)\b/.test(combined)) {
    return 'bmw';
  }

  return 'sedan';
}

function buildTrafficSnapshot(): RemoteVehicleState[] {
  return TRAFFIC_AGENTS.map((agent) => {
    const sample = getRoadSample(agent.s);
    const offset = Math.max(-HALF_ROAD + 2.5, Math.min(HALF_ROAD - 2.5, agent.laneOffset));
    const x = sample.x + sample.nx * offset;
    const z = sample.z + sample.nz * offset;
    const y = sample.y;
    const heading = Math.atan2(sample.tx * agent.direction, sample.tz * agent.direction);

    return {
      id: agent.id,
      name: '',
      x,
      y,
      z,
      heading,
      speed: agent.speedMps,
      steer: 0,
      braking: false,
      color: agent.color,
      finish: 'metallic',
      hasSpoiler: agent.bodyStyle === 'coupe',
      isTraffic: true,
      bodyStyle: agent.bodyStyle,
    };
  });
}

function buildBotSnapshot(nowSec: number): RemoteVehicleState[] {
  return BOT_AGENTS.map((bot) => {
    const sample = getRoadSample(bot.s);
    const wave = Math.sin(nowSec * bot.laneFreq + bot.phase);
    const rawOffset = bot.laneBase + wave * bot.laneAmp * (bot.direction === 1 ? 1 : -1);
    const offset = Math.max(-HALF_ROAD + 2.5, Math.min(HALF_ROAD - 2.5, rawOffset));
    const speedSurge = Math.min(
      BOT_MAX_SPEED_MPS,
      Math.max(30, bot.baseSpeedMps + Math.sin(nowSec * 0.35 + bot.phase * 1.3) * 4.0),
    );
    const x = sample.x + sample.nx * offset;
    const z = sample.z + sample.nz * offset;
    const y = sample.y;
    const steerHint = Math.cos(nowSec * bot.laneFreq + bot.phase) * 0.08;
    const heading = Math.atan2(sample.tx * bot.direction, sample.tz * bot.direction) + steerHint;

    return {
      id: bot.id,
      name: bot.name,
      x,
      y,
      z,
      heading,
      speed: speedSurge,
      steer: Math.max(-1, Math.min(1, steerHint * 6)),
      braking: false,
      color: bot.color,
      finish: bot.finish,
      hasSpoiler: bot.hasSpoiler,
      isTraffic: false,
      isBot: true,
      archetype: bot.archetype,
      bodyStyle: 'hyper',
    };
  });
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, playersOnline: players.size, capacity: INSTANCE_CAPACITY });
  });

  app.get('/api/world-stats', (_req, res) => {
    const rooms: Record<string, number> = {};
    for (const p of players.values()) {
      rooms[p.room] = (rooms[p.room] || 0) + 1;
    }
    res.json({
      playersOnline: players.size,
      botsOnline: BOT_AGENTS.length,
      capacity: INSTANCE_CAPACITY,
      trafficCount: TRAFFIC_AGENTS.length,
      rooms,
    });
  });

  // --- Server-side Gemini Vehicle Photo Identifier ---
  const geminiClient = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
  const photoRateLimit = new Map<string, { count: number; resetAt: number }>();
  const ALLOWED_MIME_TYPES = new Set([
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
  ]);

  app.post('/api/identify-vehicle', express.json({ limit: '8mb' }), async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const bucket = photoRateLimit.get(clientIp);
    if (!bucket || now > bucket.resetAt) {
      photoRateLimit.set(clientIp, { count: 1, resetAt: now + 60_000 });
    } else if (bucket.count >= 15) {
      res.status(429).json({ error: 'Too many photo scans. Please wait a minute and try again.' });
      return;
    } else {
      bucket.count++;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Photo identification is not configured yet. Please check GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const rawMime = typeof body?.mimeType === 'string' ? body.mimeType.toLowerCase().trim() : '';
    const rawB64 = typeof body?.imageBase64 === 'string' ? body.imageBase64.trim() : '';

    if (!ALLOWED_MIME_TYPES.has(rawMime)) {
      res.status(400).json({ error: 'Unsupported image type. Use JPG, PNG, WebP, or GIF.' });
      return;
    }
    if (!rawB64 || rawB64.length > 7_000_000 || !/^[A-Za-z0-9+/=\r\n]+$/.test(rawB64)) {
      res.status(400).json({ error: 'Invalid or oversized image data (max 5 MB).' });
      return;
    }
    const cleanB64 = rawB64.replace(/\s+/g, '');
    const approxBytes = Math.floor((cleanB64.length * 3) / 4);
    if (approxBytes < 100 || approxBytes > 5_242_880) {
      res.status(400).json({ error: 'Image size must be between 100 bytes and 5 MB.' });
      return;
    }

    try {
      const archetypeValues = Array.from(VALID_ARCHETYPES);
      const archetypeList = archetypeValues.join(', ');
      const interaction = await geminiClient.interactions.create({
        model: 'gemini-3.5-flash-lite',
        store: false,
        system_instruction:
          `Identify the exact primary vehicle in the photo for a 3D game. Return concise JSON only. Choose the single closest archetype from: ${archetypeList}. Rules: fighter jets, private jets, airliners, Concorde, Boeing/Airbus -> "jet". Propeller planes/Cessna/biplanes -> "plane". Helicopters -> "helicopter". Motorcycles/scooters -> "bike". Bicycles -> "cycle". Auto-rickshaws/tuk-tuks -> "autorickshaw". Buses -> "bus". Trains -> "train". Boats/yachts -> "boat". Trucks/pickups -> "truck". Army tanks -> "tank". Tractors -> "tractor". ATVs -> "quad". F1 cars -> "f1". Match body paint, rims, and calipers accurately as 7-char hex.`,
        input: [
          {
            type: 'image',
            mime_type: rawMime,
            data: cleanB64,
          },
          {
            type: 'text',
            text: 'Identify the exact vehicle type/model, matching archetype enum, paint/rim/caliper hex, finish, and visible mods.',
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              vehicleName: { type: 'string' },
              archetype: { type: 'string', enum: archetypeValues },
              modPrompt: { type: 'string' },
              paintColor: { type: 'string' },
              finish: { type: 'string', enum: ['metallic', 'matte', 'chrome'] },
              rimColor: { type: 'string' },
              caliperColor: { type: 'string' },
              hasSpoiler: { type: 'boolean' },
              widebody: { type: 'boolean' },
              carbonHood: { type: 'boolean' },
              racingStripes: { type: 'boolean' },
              underglowColor: { type: 'string' },
              confidenceNote: { type: 'string' },
            },
            required: [
              'vehicleName',
              'archetype',
              'modPrompt',
              'paintColor',
              'finish',
              'rimColor',
              'caliperColor',
              'hasSpoiler',
              'widebody',
              'carbonHood',
              'racingStripes',
            ],
          },
        },
        generation_config: {
          thinking_level: 'minimal',
        },
      });

      const jsonText = interaction.output_text?.trim();
      if (!jsonText) {
        res.status(502).json({ error: 'Could not read vehicle details from that photo. Please try a clearer image.' });
        return;
      }

      const parsed = JSON.parse(jsonText) as Record<string, unknown>;
      const rawArch = typeof parsed.archetype === 'string' ? parsed.archetype.toLowerCase().trim() : '';
      const rawName = sanitizeString(parsed.vehicleName, '', 42);
      const archetype = normalizeArchetypeAlias(rawArch, rawName);
      const vehicleName = rawName || archetype.toUpperCase();
      const rawFinish = typeof parsed.finish === 'string' ? parsed.finish.toLowerCase().trim() : '';
      const finish = sanitizeFinish(rawFinish);
      const rawGlow = typeof parsed.underglowColor === 'string' ? parsed.underglowColor.trim() : '';
      const underglowColor = /^#[0-9a-fA-F]{6}$/.test(rawGlow) ? rawGlow : null;

      res.json({
        detection: {
          vehicleName,
          archetype,
          hasBooster: archetype === 'jet',
          modPrompt:
            typeof parsed.modPrompt === 'string'
              ? parsed.modPrompt.replace(/[<>]/g, '').trim().slice(0, 120)
              : '',
          paintColor: sanitizeColor(parsed.paintColor, '#0d1015'),
          finish,
          rimColor: sanitizeColor(parsed.rimColor, '#181b20'),
          caliperColor: sanitizeColor(parsed.caliperColor, '#dc2626'),
          hasSpoiler: Boolean(parsed.hasSpoiler),
          widebody: Boolean(parsed.widebody),
          carbonHood: Boolean(parsed.carbonHood),
          racingStripes: Boolean(parsed.racingStripes),
          underglowColor,
          confidenceNote:
            typeof parsed.confidenceNote === 'string'
              ? parsed.confidenceNote.replace(/[<>]/g, '').trim().slice(0, 90)
              : '',
        },
      });
    } catch (err) {
      const status =
        typeof (err as { status?: number })?.status === 'number'
          ? (err as { status: number }).status
          : 500;
      const msg = err instanceof Error ? err.message : 'Photo scan failed.';
      if (status === 401 || status === 403 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(msg)) {
        res.status(403).json({
          error: 'Please check your GEMINI_API_KEY in Settings > Secrets and try again.',
        });
        return;
      }
      if (status === 429 || /RESOURCE_EXHAUSTED/i.test(msg)) {
        res.status(429).json({
          error: 'Photo scan limit reached right now. Please try again shortly.',
        });
        return;
      }
      res.status(502).json({ error: 'Could not identify this photo right now. Please try again.' });
    }
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws, req) => {
    let initialRoom = 'COAST-1';
    try {
      const parsed = new URL(req.url || '/ws', 'http://localhost');
      initialRoom = sanitizeRoom(parsed.searchParams.get('room'));
    } catch {
      initialRoom = 'COAST-1';
    }

    const roomPeers = getRoomPlayers(initialRoom);
    if (roomPeers.length >= INSTANCE_CAPACITY) {
      ws.send(JSON.stringify({ type: 'server:full' }));
      ws.close();
      return;
    }

    const playerId = `drv-${Math.random().toString(36).slice(2, 9)}`;
    const slot = roomPeers.length;
    const spawnS = (0.045 + (slot % 12) * 0.0022) % 1;
    const laneOffset = slot % 2 === 0 ? 3.1 : 6.9;
    const startSample = getRoadSample(spawnS);
    const initialState: RemoteVehicleState = {
      id: playerId,
      name: `Driver ${slot + 1}`,
      x: startSample.x + startSample.nx * laneOffset,
      y: startSample.y,
      z: startSample.z + startSample.nz * laneOffset,
      heading: Math.atan2(startSample.tx, startSample.tz),
      speed: 0,
      steer: 0,
      braking: false,
      color: '#0d1015',
      finish: 'metallic',
      hasSpoiler: true,
      archetype: 'bmw',
      bodyStyle: 'hyper',
      plateNumber: 'KL 01 NX 1',
    };

    const player: ConnectedPlayer = {
      id: playerId,
      room: initialRoom,
      ws,
      state: initialState,
      lastSeen: Date.now(),
    };
    players.set(playerId, player);

    const peersNow = getRoomPlayers(initialRoom);
    // Send initial authoritative handshake + staggered spawn + full room state
    ws.send(
      JSON.stringify({
        type: 'init',
        id: playerId,
        room: initialRoom,
        spawnS,
        spawn: {
          x: initialState.x,
          y: initialState.y,
          z: initialState.z,
          heading: initialState.heading,
        },
        capacity: INSTANCE_CAPACITY,
        playersOnline: peersNow.length,
        botsOnline: BOT_AGENTS.length,
        players: peersNow.map((p) => p.state),
        bots: buildBotSnapshot(Date.now() / 1000),
        traffic: buildTrafficSnapshot(),
      }),
    );

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }

      player.lastSeen = Date.now();

      if (msg.type === 'player:join') {
        player.state.name = sanitizeString(msg.name, player.state.name, 16);
        player.state.color = sanitizeColor(msg.color, player.state.color);
        player.state.finish = sanitizeFinish(msg.finish);
        player.state.hasSpoiler = Boolean(msg.hasSpoiler);
        if (typeof msg.archetype === 'string') {
          player.state.archetype = sanitizeArchetype(msg.archetype, player.state.archetype || 'bmw');
        }
        if (typeof msg.plateNumber === 'string') {
          player.state.plateNumber = sanitizePlate(msg.plateNumber);
        }
        if (typeof msg.room === 'string') {
          const nextRoom = sanitizeRoom(msg.room);
          if (nextRoom !== player.room) {
            const oldRoom = player.room;
            player.room = nextRoom;
            const oldPeers = getRoomPlayers(oldRoom);
            const leaveMsg = JSON.stringify({
              type: 'player:leave',
              id: playerId,
              playersOnline: oldPeers.length,
            });
            for (const op of oldPeers) {
              if (op.ws.readyState === WebSocket.OPEN) op.ws.send(leaveMsg);
            }
          }
        }
      } else if (msg.type === 'player:update') {
        player.state.x = clampFinite(msg.x, -2500, 2500, player.state.x);
        player.state.y = clampFinite(msg.y, -20, 250, player.state.y);
        player.state.z = clampFinite(msg.z, -2500, 2500, player.state.z);
        player.state.heading = clampFinite(msg.heading, -Math.PI * 4, Math.PI * 4, player.state.heading);
        player.state.speed = clampFinite(msg.speed, -60, 145, player.state.speed);
        player.state.steer = clampFinite(msg.steer, -1, 1, 0);
        player.state.braking = Boolean(msg.braking);
        if (typeof msg.color === 'string') {
          player.state.color = sanitizeColor(msg.color, player.state.color);
        }
        if (typeof msg.finish === 'string') {
          player.state.finish = sanitizeFinish(msg.finish);
        }
        if (typeof msg.hasSpoiler === 'boolean') {
          player.state.hasSpoiler = msg.hasSpoiler;
        }
        if (typeof msg.archetype === 'string') {
          player.state.archetype = sanitizeArchetype(msg.archetype, player.state.archetype || 'bmw');
        }
        if (typeof msg.name === 'string') {
          player.state.name = sanitizeString(msg.name, player.state.name, 16);
        }
        if (typeof msg.plateNumber === 'string') {
          player.state.plateNumber = sanitizePlate(msg.plateNumber);
        }
      } else if (msg.type === 'race:join') {
        const room = player.room;
        let race = roomRaces.get(room);
        if (!race || race.phase === 'finished') {
          const roadS = findClosestRoad(player.state.x, player.state.z).s;
          race = {
            room,
            phase: 'lobby',
            hostId: playerId,
            startS: roadS,
            raceDistanceM: RACE_DISTANCE_M,
            countdownEndsAt: 0,
            startedAt: 0,
            firstFinishAt: null,
            participants: new Map(),
          };
          roomRaces.set(room, race);
        }
        if (race.phase === 'lobby' && !race.participants.has(playerId)) {
          race.participants.set(playerId, {
            id: playerId,
            name: player.state.name,
            color: player.state.color,
            gridSlot: race.participants.size,
            prevS: race.startS,
            distanceM: 0,
            speedKmh: 0,
            finished: false,
            finishTimeSec: null,
          });
        }
      } else if (msg.type === 'race:start') {
        const race = roomRaces.get(player.room);
        if (race && race.phase === 'lobby' && race.participants.size > 0) {
          // Ensure starter is on the grid too
          if (!race.participants.has(playerId)) {
            race.participants.set(playerId, {
              id: playerId,
              name: player.state.name,
              color: player.state.color,
              gridSlot: race.participants.size,
              prevS: race.startS,
              distanceM: 0,
              speedKmh: 0,
              finished: false,
              finishTimeSec: null,
            });
          }
          const now = Date.now();
          race.phase = 'countdown';
          race.countdownEndsAt = now + 3400;
          race.startedAt = race.countdownEndsAt;
          race.firstFinishAt = null;
          let slot = 0;
          for (const part of race.participants.values()) {
            const pConn = players.get(part.id);
            const grid = getGridPose(race.startS, slot);
            part.gridSlot = slot;
            part.prevS = grid.s;
            part.distanceM = 0;
            part.speedKmh = 0;
            part.finished = false;
            part.finishTimeSec = null;
            if (pConn) {
              part.name = pConn.state.name;
              part.color = pConn.state.color;
              pConn.state.x = grid.x;
              pConn.state.y = grid.y;
              pConn.state.z = grid.z;
              pConn.state.heading = grid.heading;
              pConn.state.speed = 0;
              if (pConn.ws.readyState === WebSocket.OPEN) {
                pConn.ws.send(JSON.stringify({ type: 'race:grid', pose: grid }));
              }
            }
            slot++;
          }
        }
      } else if (msg.type === 'race:win') {
        const race = roomRaces.get(player.room);
        if (
          race &&
          (race.phase === 'countdown' || race.phase === 'racing') &&
          race.participants.has(playerId)
        ) {
          const now = Date.now();
          const mePart = race.participants.get(playerId)!;
          let earliestTime = Math.max(0.1, Number(((now - race.startedAt) / 1000).toFixed(2)));
          for (const other of race.participants.values()) {
            if (other.id !== playerId && other.finished && other.finishTimeSec !== null) {
              earliestTime = Math.min(earliestTime, Math.max(0.01, Number((other.finishTimeSec - 0.01).toFixed(2))));
            }
          }
          mePart.distanceM = race.raceDistanceM;
          mePart.finished = true;
          mePart.finishTimeSec = earliestTime;
          race.phase = 'finished';
          if (race.firstFinishAt === null) race.firstFinishAt = now;
        }
      } else if (msg.type === 'race:google-power') {
        const race = roomRaces.get(player.room);
        if (
          race &&
          race.phase === 'racing' &&
          race.participants.has(playerId)
        ) {
          const mePart = race.participants.get(playerId)!;
          if (!mePart.finished) {
            let minOtherDist = mePart.distanceM;
            let foundOther = false;
            for (const other of race.participants.values()) {
              if (other.id !== playerId) {
                if (!foundOther || other.distanceM < minOtherDist) {
                  minOtherDist = other.distanceM;
                  foundOther = true;
                }
              }
            }
            const baseDist = foundOther ? minOtherDist : 0;
            const targetDist = Math.min(
              race.raceDistanceM,
              Math.max(mePart.distanceM, baseDist + 1000),
            );
            if (targetDist > mePart.distanceM) {
              const targetS = ((race.startS + targetDist / TOTAL_ROAD_LENGTH) % 1 + 1) % 1;
              const sample = getRoadSample(targetS);
              const lane = mePart.gridSlot % 2 === 0 ? 3.1 : -3.1;
              const pose = {
                s: targetS,
                x: sample.x + sample.nx * lane,
                y: sample.y,
                z: sample.z + sample.nz * lane,
                heading: Math.atan2(sample.tx, sample.tz),
              };
              mePart.prevS = targetS;
              mePart.distanceM = targetDist;
              player.state.x = pose.x;
              player.state.y = pose.y;
              player.state.z = pose.z;
              player.state.heading = pose.heading;
              player.state.speed = Math.max(player.state.speed, 95);
              if (player.ws.readyState === WebSocket.OPEN) {
                player.ws.send(JSON.stringify({ type: 'race:grid', pose, keepSpeed: true }));
              }
              if (mePart.distanceM >= race.raceDistanceM) {
                const now = Date.now();
                mePart.distanceM = race.raceDistanceM;
                mePart.finished = true;
                mePart.finishTimeSec = Number(((now - race.startedAt) / 1000).toFixed(2));
                if (race.firstFinishAt === null) race.firstFinishAt = now;
              }
            }
          }
        }
      } else if (msg.type === 'race:leave') {
        const race = roomRaces.get(player.room);
        if (race) {
          race.participants.delete(playerId);
          if (race.participants.size === 0) {
            roomRaces.delete(player.room);
          } else if (race.hostId === playerId) {
            race.hostId = Array.from(race.participants.keys())[0];
          }
        }
      }
    });

    ws.on('close', () => {
      const oldRoom = player.room;
      players.delete(playerId);
      const race = roomRaces.get(oldRoom);
      if (race) {
        race.participants.delete(playerId);
        if (race.participants.size === 0) {
          roomRaces.delete(oldRoom);
        } else if (race.hostId === playerId) {
          race.hostId = Array.from(race.participants.keys())[0];
        }
      }
      const roomRemaining = getRoomPlayers(oldRoom);
      const leaveMsg = JSON.stringify({
        type: 'player:leave',
        id: playerId,
        playersOnline: roomRemaining.length,
      });
      for (const p of roomRemaining) {
        if (p.ws.readyState === WebSocket.OPEN) {
          p.ws.send(leaveMsg);
        }
      }
    });
  });

  // Authoritative world tick (15 Hz): advances ambient traffic & broadcasts synchronized room snapshot
  let lastTick = Date.now();
  setInterval(() => {
    const now = Date.now();
    const dt = Math.min(0.15, (now - lastTick) / 1000);
    lastTick = now;

    // Advance AI traffic deterministically across the coastal loop
    for (const agent of TRAFFIC_AGENTS) {
      const ds = (agent.speedMps * dt) / APPROX_LOOP_METERS;
      agent.s = (((agent.s + ds * agent.direction) % 1) + 1) % 1;
    }

    // Advance AI racing robots with dynamic speed variations
    const nowSec = now / 1000;
    for (const bot of BOT_AGENTS) {
      const curSpeed = Math.min(
        BOT_MAX_SPEED_MPS,
        Math.max(30, bot.baseSpeedMps + Math.sin(nowSec * 0.35 + bot.phase * 1.3) * 4.0),
      );
      const ds = (curSpeed * dt) / APPROX_LOOP_METERS;
      bot.s = (((bot.s + ds * bot.direction) % 1) + 1) % 1;
    }

    // Prune stale connections (> 25s)
    for (const [id, p] of players) {
      if (now - p.lastSeen > 25000 || p.ws.readyState === WebSocket.CLOSED) {
        players.delete(id);
      }
    }

    if (players.size === 0) return;

    const traffic = buildTrafficSnapshot();
    const bots = buildBotSnapshot(nowSec);
    const byRoom = new Map<string, ConnectedPlayer[]>();
    for (const p of players.values()) {
      const arr = byRoom.get(p.room) || [];
      arr.push(p);
      byRoom.set(p.room, arr);
    }

    for (const [room, roomPlayers] of byRoom) {
      const race = roomRaces.get(room);
      if (race) {
        if (race.phase === 'countdown' && now >= race.countdownEndsAt) {
          race.phase = 'racing';
          race.startedAt = now;
        }
        if (race.phase === 'racing') {
          let allDone = true;
          for (const part of race.participants.values()) {
            const pConn = players.get(part.id);
            if (!pConn) continue;
            part.name = pConn.state.name;
            part.color = pConn.state.color;
            part.speedKmh = Math.abs(pConn.state.speed) * 3.6;
            if (!part.finished) {
              const curS = findClosestRoad(pConn.state.x, pConn.state.z, part.prevS).s;
              let ds = curS - part.prevS;
              if (ds < -0.5) ds += 1;
              if (ds > 0.5) ds -= 1;
              part.prevS = curS;
              part.distanceM = Math.max(0, part.distanceM + ds * TOTAL_ROAD_LENGTH);
              if (part.distanceM >= race.raceDistanceM) {
                part.distanceM = race.raceDistanceM;
                part.finished = true;
                part.finishTimeSec = Number(((now - race.startedAt) / 1000).toFixed(2));
                if (race.firstFinishAt === null) race.firstFinishAt = now;
              } else {
                allDone = false;
              }
            }
          }
          if (allDone || (race.firstFinishAt !== null && now - race.firstFinishAt > 30000)) {
            race.phase = 'finished';
          }
        } else if (race.phase === 'lobby') {
          for (const part of race.participants.values()) {
            const pConn = players.get(part.id);
            if (pConn) {
              part.name = pConn.state.name;
              part.color = pConn.state.color;
            }
          }
        }
      }

      const payload = JSON.stringify({
        type: 'world:snapshot',
        t: now,
        room,
        playersOnline: roomPlayers.length,
        botsOnline: bots.length,
        capacity: INSTANCE_CAPACITY,
        players: roomPlayers.map((p) => p.state),
        bots,
        traffic,
        race: buildRoomRaceState(race, now),
      });
      for (const p of roomPlayers) {
        if (p.ws.readyState === WebSocket.OPEN) {
          p.ws.send(payload);
        }
      }
    }
  }, 66);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`NEXUS DRIVE authoritative server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
