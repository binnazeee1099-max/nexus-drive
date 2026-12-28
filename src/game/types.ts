export type GraphicsPreset = 'low' | 'medium' | 'high' | 'ultra' | 'cinematic';
export type PerformanceProfile = 'pc' | 'mobile';
export type TargetResolution = '1080p' | '1440p' | '4k' | '8k';

export type WeatherMode = 'clear' | 'overcast' | 'rain' | 'storm';
export type SeasonMode = 'spring' | 'summer' | 'autumn' | 'winter';
export type CameraMode = 'chase' | 'cockpit' | 'hood' | 'orbit';
export type PaintFinish = 'metallic' | 'matte' | 'chrome';
export type RaceMode = 'robots' | 'players';
export type RacePhase = 'idle' | 'lobby' | 'countdown' | 'racing' | 'finished';

export interface RaceRacer {
  id: string;
  name: string;
  color: string;
  isBot: boolean;
  isMe?: boolean;
  progress: number; // 0..1 of race distance
  distanceM: number;
  speedKmh: number;
  position: number; // 1..N
  finished: boolean;
  finishTimeSec: number | null;
}

export interface RaceState {
  mode: RaceMode | null;
  phase: RacePhase;
  raceDistanceM: number;
  countdownSec: number;
  elapsedSec: number;
  myPosition: number;
  totalRacers: number;
  racers: RaceRacer[];
  winnerName: string | null;
  hostId: string | null;
  joined: boolean;
}

export type BiomeName =
  | 'City District'
  | 'Ocean Coast'
  | 'Alpine Pass'
  | 'Harbor Tunnel'
  | 'Countryside';

export type CarArchetype =
  | 'bmw'
  | 'supercar'
  | 'hypercar'
  | 'muscle'
  | 'jdm'
  | 'suv'
  | 'truck'
  | 'sedan'
  | 'hatchback'
  | 'f1'
  | 'van'
  | 'classic'
  | 'bike'
  | 'cycle'
  | 'helicopter'
  | 'plane'
  | 'jet'
  | 'train'
  | 'bus'
  | 'autorickshaw'
  | 'tractor'
  | 'tank'
  | 'boat'
  | 'quad';

export type SpoilerStyle = 'none' | 'ducktail' | 'street' | 'gt_wing';
export type ExhaustStyle = 'dual' | 'quad' | 'center' | 'side';
export type HoodStyle = 'clean' | 'power_dome' | 'scoop' | 'blower' | 'vents';

export interface VehicleConfig {
  carName: string;
  modPrompt: string;
  archetype: CarArchetype;
  paintColor: string;
  finish: PaintFinish;
  rimColor: string;
  caliperColor: string;
  hasSpoiler: boolean;
  spoilerStyle: SpoilerStyle;
  hasBooster: boolean;
  tintLevel: number;
  widebody: boolean;
  carbonHood: boolean;
  carbonRoof: boolean;
  frontSplitter: boolean;
  canards: boolean;
  sideSkirts: boolean;
  rearDiffuser: boolean;
  exhaustStyle: ExhaustStyle;
  hoodStyle: HoodStyle;
  roofScoop: boolean;
  racingStripes: boolean;
  stripeColor: string;
  underglowColor: string | null;
  headlightColor: string;
  rideHeightOffset: number;
  wheelScale: number;
  plateNumber: string;
}

export interface GraphicsSettings {
  preset: GraphicsPreset;
  profile: PerformanceProfile;
  targetResolution: TargetResolution;
}

export interface EnvironmentSettings {
  weather: WeatherMode;
  season: SeasonMode;
  timeOfDay: number; // 0..24 hours
  autoTime: boolean;
}

export type MissionType = 'checkpoints' | 'speed_trap' | 'tunnel_blitz' | 'drift' | 'clean_climb';
export type MissionPhase = 'idle' | 'active' | 'completed' | 'failed';

export interface MissionDef {
  id: string;
  title: string;
  subtitle: string;
  type: MissionType;
  biome: BiomeName;
  startS: number;
  checkpointsS: number[]; // road progress s positions 0..1
  targetSpeedKmh?: number;
  targetDriftScore?: number;
  maxDamagePct?: number;
  timeLimitSec: number;
  rewardCredits: number;
}

export interface ActiveMissionState {
  phase: MissionPhase;
  missionId: string | null;
  title: string;
  subtitle: string;
  type: MissionType | null;
  checkpointIndex: number;
  totalCheckpoints: number;
  nextCheckpointS: number | null;
  nextCheckpointX: number | null;
  nextCheckpointZ: number | null;
  nextCheckpointDistM: number;
  elapsedSec: number;
  timeRemainingSec: number;
  timeLimitSec: number;
  progressPct: number; // 0..100
  targetSpeedKmh: number;
  peakSpeedKmh: number;
  driftScore: number;
  targetDriftScore: number;
  damageTaken: number;
  maxDamagePct: number;
  rewardCredits: number;
  completedIds: string[];
  bestTimes: Record<string, number>;
  failReason: string | null;
}

export interface TelemetryData {
  speedKmh: number;
  rpm: number;
  gear: string; // 'R', 'N', '1'..'6'
  nitro: number; // 0..100
  hasBooster: boolean;
  boosterActive: boolean;
  googlePowerActive: boolean;
  damage: number; // 0..100
  heading: number; // radians
  x: number;
  z: number;
  y: number;
  altitudeM: number;
  driftScore: number;
  driftCombo: number;
  isDrifting: boolean;
  credits: number;
  biome: BiomeName;
  inTunnel: boolean;
  roadProgress: number; // 0..1
  lap: number;
  bestLapSec: number | null;
  currentLapSec: number;
  fps: number;
  playersOnline: number;
  botsOnline: number;
  instanceCapacity: number;
  wsConnected: boolean;
  roomCode: string;
  cameraMode: CameraMode;
  paused: boolean;
  race: RaceState;
  mission: ActiveMissionState;
  remotePlayers: Array<{
    id: string;
    name: string;
    x: number;
    z: number;
    heading: number;
    color: string;
    isTraffic?: boolean;
    isBot?: boolean;
    distanceM?: number;
    screenX?: number;
    screenY?: number;
    visible?: boolean;
  }>;
}

export interface RemoteVehicleState {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
  steer: number;
  braking: boolean;
  color: string;
  finish: PaintFinish;
  hasSpoiler: boolean;
  isTraffic?: boolean;
  isBot?: boolean;
  archetype?: CarArchetype;
  bodyStyle?: 'hyper' | 'sedan' | 'suv' | 'coupe';
  plateNumber?: string;
}

export const PAINT_PRESETS = [
  { name: 'Black Sapphire', hex: '#0d1015' },
  { name: 'Obsidian Carbon', hex: '#1b2029' },
  { name: 'Liquid Titanium', hex: '#c8d1dc' },
  { name: 'Monaco Crimson', hex: '#b81d2c' },
  { name: 'Isle of Man Green', hex: '#0d5742' },
  { name: 'Portimao Blue', hex: '#164285' },
  { name: 'Solar Yellow', hex: '#e8b915' },
  { name: 'Papaya Orange', hex: '#ea580c' },
  { name: 'Pearl Glacier', hex: '#eef2f6' },
] as const;

export const RIM_PRESETS = [
  { name: 'Satin Black', hex: '#16191e' },
  { name: 'Gunmetal', hex: '#4b5563' },
  { name: 'Champagne Gold', hex: '#c9a45c' },
  { name: 'Forged Silver', hex: '#d4dae2' },
  { name: 'Bronze', hex: '#8c5a32' },
] as const;

export const CALIPER_PRESETS = [
  { name: 'Brembo Red', hex: '#dc2626' },
  { name: 'Track Yellow', hex: '#eab308' },
  { name: 'Apex Cyan', hex: '#06b6d4' },
  { name: 'Acid Lime', hex: '#4ade17' },
  { name: 'Stealth Black', hex: '#1e293b' },
] as const;

export const UNDERGLOW_PRESETS = [
  { name: 'Off', hex: null },
  { name: 'Cyan', hex: '#06b6d4' },
  { name: 'Amber', hex: '#f59e0b' },
  { name: 'Crimson', hex: '#ef4444' },
  { name: 'Lime', hex: '#4ade80' },
  { name: 'Violet', hex: '#a855f7' },
] as const;

export interface VehicleShowroomPreset {
  id: string;
  label: string;
  category: 'Car' | 'Special' | 'Air/Sea';
  carName: string;
  modPrompt: string;
  badge: string;
}

export const SHOWROOM_PRESETS: VehicleShowroomPreset[] = [
  { id: 'bmw-m4', label: 'BMW M4', category: 'Car', carName: 'BMW M4', modPrompt: 'modified black widebody gt wing red calipers', badge: 'Coupe' },
  { id: 'lambo', label: 'Lamborghini', category: 'Car', carName: 'Lamborghini Aventador', modPrompt: 'yellow widebody gt wing neon cyan', badge: 'Supercar' },
  { id: 'bugatti', label: 'Bugatti Chiron', category: 'Car', carName: 'Bugatti Chiron', modPrompt: 'electric blue carbon hood gt wing booster', badge: 'Hypercar' },
  { id: 'porsche', label: 'Porsche 911 GT3', category: 'Car', carName: 'Porsche 911 GT3', modPrompt: 'pearl white gt wing red calipers', badge: 'Track' },
  { id: 'gtr', label: 'Nissan GT-R', category: 'Car', carName: 'Nissan GTR R35', modPrompt: 'orange widebody gt wing gold rims', badge: 'JDM' },
  { id: 'mustang', label: 'Mustang GT500', category: 'Car', carName: 'Ford Mustang Shelby', modPrompt: 'crimson stripes blower lowered', badge: 'Muscle' },
  { id: 'gwagon', label: 'G-Wagon G63', category: 'Car', carName: 'Mercedes G63 AMG', modPrompt: 'matte black widebody lifted side exhaust', badge: 'SUV' },
  { id: 'f1', label: 'Formula 1', category: 'Car', carName: 'Formula 1', modPrompt: 'red gt wing booster', badge: 'F1' },
  { id: 'bike', label: 'Superbike', category: 'Special', carName: 'Kawasaki Ninja', modPrompt: 'lime green', badge: 'Bike' },
  { id: 'bus', label: 'Express Bus', category: 'Special', carName: 'Volvo Bus', modPrompt: 'red metallic', badge: 'Bus' },
  { id: 'train', label: 'Bullet Train', category: 'Special', carName: 'Vande Bharat Train', modPrompt: 'white blue', badge: 'Rail' },
  { id: 'auto', label: 'Auto Rickshaw', category: 'Special', carName: 'Auto Rickshaw', modPrompt: 'yellow green', badge: '3W' },
  { id: 'tank', label: 'Battle Tank', category: 'Special', carName: 'Army Tank', modPrompt: 'olive matte', badge: 'Armor' },
  { id: 'heli', label: 'Helicopter', category: 'Air/Sea', carName: 'Helicopter', modPrompt: 'navy blue metallic', badge: 'Heli' },
  { id: 'jet', label: 'Fighter Jet', category: 'Air/Sea', carName: 'Fighter Jet F22', modPrompt: 'gunmetal matte booster', badge: 'Jet' },
  { id: 'boat', label: 'Speedboat', category: 'Air/Sea', carName: 'Speedboat', modPrompt: 'white blue metallic', badge: 'Boat' },
];

export const DEFAULT_VEHICLE_CONFIG: VehicleConfig = {
  carName: 'BMW M4',
  modPrompt: 'modified black widebody gt wing red calipers',
  archetype: 'bmw',
  paintColor: '#0d1015',
  finish: 'metallic',
  rimColor: '#181b20',
  caliperColor: '#dc2626',
  hasSpoiler: true,
  spoilerStyle: 'gt_wing',
  hasBooster: false,
  tintLevel: 0.86,
  widebody: true,
  carbonHood: false,
  carbonRoof: true,
  frontSplitter: true,
  canards: true,
  sideSkirts: true,
  rearDiffuser: true,
  exhaustStyle: 'quad',
  hoodStyle: 'power_dome',
  roofScoop: false,
  racingStripes: false,
  stripeColor: '#dc2626',
  underglowColor: null,
  headlightColor: '#eaf4ff',
  rideHeightOffset: -0.02,
  wheelScale: 1.0,
  plateNumber: 'KL 01 NX 1',
};

export interface PresetRenderParams {
  pixelRatioCap: number;
  shadowMapSize: number;
  enableShadows: boolean;
  enableBloom: boolean;
  bloomStrength: number;
  envIntensity: number;
  rainCount: number;
  fogDensityScale: number;
  drawDistance: number;
  exposure: number;
}

export function getPresetParams(
  preset: GraphicsPreset,
  profile: PerformanceProfile,
  targetResolution: TargetResolution,
): PresetRenderParams {
  const resBoost =
    profile === 'mobile'
      ? 0.85
      : targetResolution === '8k'
        ? 2.0
        : targetResolution === '4k'
          ? 1.75
          : targetResolution === '1440p'
            ? 1.35
            : 1.0;

  const base: Record<GraphicsPreset, PresetRenderParams> = {
    low: {
      pixelRatioCap: 0.85,
      shadowMapSize: 512,
      enableShadows: false,
      enableBloom: false,
      bloomStrength: 0,
      envIntensity: 0.85,
      rainCount: 250,
      fogDensityScale: 1.35,
      drawDistance: 900,
      exposure: 1.05,
    },
    medium: {
      pixelRatioCap: 1.0,
      shadowMapSize: 1024,
      enableShadows: true,
      enableBloom: false,
      bloomStrength: 0,
      envIntensity: 1.0,
      rainCount: 550,
      fogDensityScale: 1.15,
      drawDistance: 1200,
      exposure: 1.08,
    },
    high: {
      pixelRatioCap: 1.5,
      shadowMapSize: 2048,
      enableShadows: true,
      enableBloom: true,
      bloomStrength: 0.22,
      envIntensity: 1.18,
      rainCount: 950,
      fogDensityScale: 1.0,
      drawDistance: 1550,
      exposure: 1.12,
    },
    ultra: {
      pixelRatioCap: 1.85,
      shadowMapSize: 2048,
      enableShadows: true,
      enableBloom: true,
      bloomStrength: 0.28,
      envIntensity: 1.32,
      rainCount: 1400,
      fogDensityScale: 0.9,
      drawDistance: 1850,
      exposure: 1.14,
    },
    cinematic: {
      pixelRatioCap: 2.0,
      shadowMapSize: 4096,
      enableShadows: true,
      enableBloom: true,
      bloomStrength: 0.34,
      envIntensity: 1.45,
      rainCount: 1900,
      fogDensityScale: 0.82,
      drawDistance: 2150,
      exposure: 1.16,
    },
  };

  const chosen = { ...base[preset] };
  chosen.pixelRatioCap = Math.min(2.0, Math.max(0.75, chosen.pixelRatioCap * (profile === 'mobile' ? 0.85 : Math.min(1.15, resBoost * 0.72))));
  if (profile === 'mobile') {
    chosen.shadowMapSize = Math.min(chosen.shadowMapSize, 1024);
    chosen.rainCount = Math.floor(chosen.rainCount * 0.55);
  }
  return chosen;
}
