import {
  DEFAULT_VEHICLE_CONFIG,
  type CarArchetype,
  type ExhaustStyle,
  type HoodStyle,
  type PaintFinish,
  type SpoilerStyle,
  type VehicleConfig,
} from './types';

interface ColorToken {
  keywords: string[];
  hex: string;
  label: string;
}

const COLOR_TOKENS: ColorToken[] = [
  { keywords: ['midnight blue', 'navy', 'dark blue'], hex: '#0f2547', label: 'Midnight Blue' },
  { keywords: ['baby blue', 'sky blue', 'light blue', 'ice blue'], hex: '#38bdf8', label: 'Sky Blue' },
  { keywords: ['electric blue', 'portimao', 'racing blue', 'cobalt', 'sapphire blue'], hex: '#1652c4', label: 'Electric Blue' },
  { keywords: ['neon green', 'lime green', 'lime', 'acid green'], hex: '#4ade17', label: 'Lime Green' },
  { keywords: ['emerald', 'dark green', 'british racing', 'isle of man', 'army green', 'olive'], hex: '#0d5742', label: 'Emerald Green' },
  { keywords: ['crimson', 'burgundy', 'maroon', 'wine', 'dark red', 'blood red', 'ruby'], hex: '#8f1524', label: 'Crimson' },
  { keywords: ['ferrari red', 'rosso', 'bright red', 'red', 'chuvappu', 'chuvapp', 'chuvanna', 'scarlet'], hex: '#c81d2c', label: 'Red' },
  { keywords: ['blue', 'neela', 'nilam'], hex: '#1d4ed8', label: 'Blue' },
  { keywords: ['green', 'pacha'], hex: '#15803d', label: 'Green' },
  { keywords: ['gold', 'golden', 'champagne', 'swarnam'], hex: '#d4a63f', label: 'Gold' },
  { keywords: ['bronze', 'copper', 'brown'], hex: '#8c5a32', label: 'Bronze' },
  { keywords: ['yellow', 'manja', 'amber', 'mustard'], hex: '#e8b915', label: 'Yellow' },
  { keywords: ['orange', 'tangerine', 'mango', 'papaya'], hex: '#ea580c', label: 'Orange' },
  { keywords: ['purple', 'violet', 'lavender', 'grape'], hex: '#7e22ce', label: 'Purple' },
  { keywords: ['pink', 'magenta', 'rose', 'hot pink'], hex: '#db2777', label: 'Pink' },
  { keywords: ['cyan', 'aqua', 'turquoise', 'teal', 'mint'], hex: '#06b6d4', label: 'Cyan' },
  { keywords: ['pearl', 'glacier', 'white', 'velupp', 'vellapp', 'velutha', 'snow', 'cream'], hex: '#eef2f6', label: 'Pearl White' },
  { keywords: ['nardo', 'grey', 'gray', 'gunmetal', 'titanium', 'slate', 'ash'], hex: '#64748b', label: 'Gunmetal Grey' },
  { keywords: ['silver', 'chrome silver', 'platinum'], hex: '#c8d1dc', label: 'Silver' },
  { keywords: ['black', 'karuppu', 'karupp', 'karutha', 'dark', 'obsidian', 'stealth', 'shadow', 'murdered'], hex: '#0d1015', label: 'Black' },
];

const ARCHETYPE_DEFAULTS: Record<
  CarArchetype,
  {
    label: string;
    paintColor: string;
    finish: PaintFinish;
    rimColor: string;
    caliperColor: string;
    spoilerStyle: SpoilerStyle;
    widebody: boolean;
    carbonRoof: boolean;
    exhaustStyle: ExhaustStyle;
    hoodStyle: HoodStyle;
    rideHeightOffset: number;
    wheelScale: number;
  }
> = {
  bmw: {
    label: 'BMW M-Coupe',
    paintColor: '#0d1015',
    finish: 'metallic',
    rimColor: '#181b20',
    caliperColor: '#dc2626',
    spoilerStyle: 'gt_wing',
    widebody: true,
    carbonRoof: true,
    exhaustStyle: 'quad',
    hoodStyle: 'power_dome',
    rideHeightOffset: -0.02,
    wheelScale: 1.0,
  },
  supercar: {
    label: 'Supercar Wedge',
    paintColor: '#c81d2c',
    finish: 'metallic',
    rimColor: '#181b20',
    caliperColor: '#eab308',
    spoilerStyle: 'gt_wing',
    widebody: true,
    carbonRoof: true,
    exhaustStyle: 'center',
    hoodStyle: 'vents',
    rideHeightOffset: -0.05,
    wheelScale: 1.02,
  },
  hypercar: {
    label: 'Hypercar Aero',
    paintColor: '#1652c4',
    finish: 'metallic',
    rimColor: '#c8d1dc',
    caliperColor: '#f59e0b',
    spoilerStyle: 'gt_wing',
    widebody: true,
    carbonRoof: true,
    exhaustStyle: 'center',
    hoodStyle: 'vents',
    rideHeightOffset: -0.06,
    wheelScale: 1.02,
  },
  muscle: {
    label: 'Muscle Coupe',
    paintColor: '#1b2029',
    finish: 'metallic',
    rimColor: '#4b5563',
    caliperColor: '#dc2626',
    spoilerStyle: 'ducktail',
    widebody: false,
    carbonRoof: false,
    exhaustStyle: 'dual',
    hoodStyle: 'scoop',
    rideHeightOffset: 0.0,
    wheelScale: 1.04,
  },
  jdm: {
    label: 'JDM Tuner',
    paintColor: '#ea580c',
    finish: 'metallic',
    rimColor: '#c9a45c',
    caliperColor: '#dc2626',
    spoilerStyle: 'gt_wing',
    widebody: true,
    carbonRoof: false,
    exhaustStyle: 'dual',
    hoodStyle: 'vents',
    rideHeightOffset: -0.04,
    wheelScale: 0.99,
  },
  suv: {
    label: 'Luxury Off-Road SUV',
    paintColor: '#0d1015',
    finish: 'metallic',
    rimColor: '#181b20',
    caliperColor: '#dc2626',
    spoilerStyle: 'none',
    widebody: true,
    carbonRoof: false,
    exhaustStyle: 'side',
    hoodStyle: 'clean',
    rideHeightOffset: 0.14,
    wheelScale: 1.18,
  },
  truck: {
    label: 'Performance Pickup',
    paintColor: '#1f2937',
    finish: 'metallic',
    rimColor: '#181b20',
    caliperColor: '#f59e0b',
    spoilerStyle: 'none',
    widebody: true,
    carbonRoof: false,
    exhaustStyle: 'dual',
    hoodStyle: 'scoop',
    rideHeightOffset: 0.16,
    wheelScale: 1.2,
  },
  sedan: {
    label: 'Sport Sedan',
    paintColor: '#334155',
    finish: 'metallic',
    rimColor: '#4b5563',
    caliperColor: '#dc2626',
    spoilerStyle: 'ducktail',
    widebody: false,
    carbonRoof: false,
    exhaustStyle: 'quad',
    hoodStyle: 'clean',
    rideHeightOffset: 0.0,
    wheelScale: 0.99,
  },
  hatchback: {
    label: 'Hot Hatchback',
    paintColor: '#c81d2c',
    finish: 'metallic',
    rimColor: '#181b20',
    caliperColor: '#dc2626',
    spoilerStyle: 'street',
    widebody: false,
    carbonRoof: false,
    exhaustStyle: 'dual',
    hoodStyle: 'clean',
    rideHeightOffset: -0.01,
    wheelScale: 0.95,
  },
  f1: {
    label: 'Formula Race Car',
    paintColor: '#c81d2c',
    finish: 'metallic',
    rimColor: '#181b20',
    caliperColor: '#eab308',
    spoilerStyle: 'gt_wing',
    widebody: false,
    carbonRoof: false,
    exhaustStyle: 'center',
    hoodStyle: 'clean',
    rideHeightOffset: -0.1,
    wheelScale: 0.96,
  },
  van: {
    label: 'Street Van',
    paintColor: '#eef2f6',
    finish: 'metallic',
    rimColor: '#4b5563',
    caliperColor: '#dc2626',
    spoilerStyle: 'none',
    widebody: false,
    carbonRoof: false,
    exhaustStyle: 'dual',
    hoodStyle: 'clean',
    rideHeightOffset: 0.06,
    wheelScale: 1.0,
  },
  classic: {
    label: 'Vintage Classic',
    paintColor: '#0d5742',
    finish: 'metallic',
    rimColor: '#d4dae2',
    caliperColor: '#4b5563',
    spoilerStyle: 'none',
    widebody: false,
    carbonRoof: false,
    exhaustStyle: 'dual',
    hoodStyle: 'clean',
    rideHeightOffset: 0.02,
    wheelScale: 0.98,
  },
  bike: {
    label: 'Superbike / Motorcycle',
    paintColor: '#c81d2c',
    finish: 'metallic',
    rimColor: '#181b20',
    caliperColor: '#eab308',
    spoilerStyle: 'none',
    widebody: false,
    carbonRoof: false,
    exhaustStyle: 'dual',
    hoodStyle: 'clean',
    rideHeightOffset: 0.0,
    wheelScale: 1.0,
  },
  cycle: {
    label: 'Bicycle',
    paintColor: '#1652c4',
    finish: 'metallic',
    rimColor: '#c8d1dc',
    caliperColor: '#4b5563',
    spoilerStyle: 'none',
    widebody: false,
    carbonRoof: false,
    exhaustStyle: 'dual',
    hoodStyle: 'clean',
    rideHeightOffset: 0.0,
    wheelScale: 1.0,
  },
  helicopter: {
    label: 'Helicopter',
    paintColor: '#0f2547',
    finish: 'metallic',
    rimColor: '#181b20',
    caliperColor: '#dc2626',
    spoilerStyle: 'none',
    widebody: false,
    carbonRoof: false,
    exhaustStyle: 'dual',
    hoodStyle: 'clean',
    rideHeightOffset: 0.0,
    wheelScale: 1.0,
  },
  plane: {
    label: 'Propeller Plane',
    paintColor: '#eef2f6',
    finish: 'metallic',
    rimColor: '#181b20',
    caliperColor: '#dc2626',
    spoilerStyle: 'none',
    widebody: false,
    carbonRoof: false,
    exhaustStyle: 'center',
    hoodStyle: 'clean',
    rideHeightOffset: 0.0,
    wheelScale: 1.0,
  },
  jet: {
    label: 'Fighter Jet',
    paintColor: '#64748b',
    finish: 'matte',
    rimColor: '#1e293b',
    caliperColor: '#f59e0b',
    spoilerStyle: 'none',
    widebody: false,
    carbonRoof: false,
    exhaustStyle: 'dual',
    hoodStyle: 'clean',
    rideHeightOffset: 0.0,
    wheelScale: 1.0,
  },
  train: {
    label: 'Express Train',
    paintColor: '#1652c4',
    finish: 'metallic',
    rimColor: '#181b20',
    caliperColor: '#dc2626',
    spoilerStyle: 'none',
    widebody: false,
    carbonRoof: false,
    exhaustStyle: 'dual',
    hoodStyle: 'clean',
    rideHeightOffset: 0.0,
    wheelScale: 1.0,
  },
  bus: {
    label: 'Express Bus',
    paintColor: '#c81d2c',
    finish: 'metallic',
    rimColor: '#4b5563',
    caliperColor: '#181b20',
    spoilerStyle: 'none',
    widebody: false,
    carbonRoof: false,
    exhaustStyle: 'dual',
    hoodStyle: 'clean',
    rideHeightOffset: 0.0,
    wheelScale: 1.0,
  },
  autorickshaw: {
    label: 'Auto Rickshaw',
    paintColor: '#e8b915',
    finish: 'metallic',
    rimColor: '#181b20',
    caliperColor: '#181b20',
    spoilerStyle: 'none',
    widebody: false,
    carbonRoof: false,
    exhaustStyle: 'dual',
    hoodStyle: 'clean',
    rideHeightOffset: 0.0,
    wheelScale: 1.0,
  },
  tractor: {
    label: 'Heavy Tractor / JCB',
    paintColor: '#15803d',
    finish: 'metallic',
    rimColor: '#e8b915',
    caliperColor: '#181b20',
    spoilerStyle: 'none',
    widebody: false,
    carbonRoof: false,
    exhaustStyle: 'dual',
    hoodStyle: 'clean',
    rideHeightOffset: 0.0,
    wheelScale: 1.0,
  },
  tank: {
    label: 'Armored Battle Tank',
    paintColor: '#3f5236',
    finish: 'matte',
    rimColor: '#181b20',
    caliperColor: '#181b20',
    spoilerStyle: 'none',
    widebody: false,
    carbonRoof: false,
    exhaustStyle: 'dual',
    hoodStyle: 'clean',
    rideHeightOffset: 0.0,
    wheelScale: 1.0,
  },
  boat: {
    label: 'Speedboat / Yacht',
    paintColor: '#eef2f6',
    finish: 'metallic',
    rimColor: '#1652c4',
    caliperColor: '#1652c4',
    spoilerStyle: 'none',
    widebody: false,
    carbonRoof: false,
    exhaustStyle: 'dual',
    hoodStyle: 'clean',
    rideHeightOffset: 0.0,
    wheelScale: 1.0,
  },
  quad: {
    label: 'ATV / Buggy',
    paintColor: '#ea580c',
    finish: 'metallic',
    rimColor: '#181b20',
    caliperColor: '#dc2626',
    spoilerStyle: 'none',
    widebody: false,
    carbonRoof: false,
    exhaustStyle: 'dual',
    hoodStyle: 'clean',
    rideHeightOffset: 0.0,
    wheelScale: 1.0,
  },
};

function findColorInText(text: string): ColorToken | null {
  const hexMatch = text.match(/#[0-9a-f]{6}\b/i);
  if (hexMatch) {
    return { keywords: [], hex: hexMatch[0], label: hexMatch[0].toUpperCase() };
  }
  for (const tok of COLOR_TOKENS) {
    for (const kw of tok.keywords) {
      const re = new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      if (re.test(text)) return tok;
    }
  }
  return null;
}

function findColorSpanNear(
  text: string,
  targets: string[],
  preferAfter = false,
): { token: ColorToken; span: string } | null {
  for (const target of targets) {
    const escaped = target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    const tryAfter = () => {
      const m2 = text.match(new RegExp(`\\b(${escaped}\\s+(?:in\\s+|color\\s+)?([a-z]+\\s+[a-z]+))`, 'i'));
      if (m2) {
        const tok = findColorInText(m2[2]);
        if (tok && tok.keywords.some((kw) => kw.includes(' ') && m2[2].toLowerCase() === kw)) {
          return { token: tok, span: m2[1] };
        }
      }
      const m1 = text.match(new RegExp(`\\b(${escaped}\\s+(?:in\\s+|color\\s+)?(#[0-9a-f]{6}|[a-z]+))\\b`, 'i'));
      if (m1) {
        const tok = findColorInText(m1[2]);
        if (tok) return { token: tok, span: m1[1] };
      }
      return null;
    };

    const tryBefore = () => {
      const m2 = text.match(new RegExp(`\\b(([a-z]+\\s+[a-z]+)\\s+${escaped})\\b`, 'i'));
      if (m2) {
        const tok = findColorInText(m2[2]);
        if (tok && tok.keywords.some((kw) => kw.includes(' ') && m2[2].toLowerCase() === kw)) {
          return { token: tok, span: m2[1] };
        }
      }
      const m1 = text.match(new RegExp(`\\b((#[0-9a-f]{6}|[a-z]+)\\s+${escaped})\\b`, 'i'));
      if (m1) {
        const tok = findColorInText(m1[2]);
        if (tok) return { token: tok, span: m1[1] };
      }
      return null;
    };

    const hit = preferAfter ? tryAfter() || tryBefore() : tryBefore() || tryAfter();
    if (hit) return hit;
  }
  return null;
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 2) return 99;
  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      dp[j] = a[i - 1] === b[j - 1] ? prev : 1 + Math.min(prev, dp[j], dp[j - 1]);
      prev = temp;
    }
  }
  return dp[n];
}

const FUZZY_ARCHETYPE_KEYWORDS: Array<{ archetype: CarArchetype; words: string[] }> = [
  {
    archetype: 'helicopter',
    words: ['helicopter', 'helicoptor', 'helikoptar', 'heli', 'chopper', 'quadcopter', 'drone', 'huey', 'chinook'],
  },
  {
    archetype: 'jet',
    words: ['jet', 'fighterjet', 'privatejet', 'f16', 'f22', 'f35', 'f18', 'rafale', 'sukhoi', 'su30', 'mig', 'concorde', 'boeing', 'airbus', 'stealthjet', 'warplane', 'supersonic'],
  },
  {
    archetype: 'plane',
    words: ['airplane', 'aeroplane', 'plane', 'aircraft', 'cessna', 'rocket', 'spaceship', 'glider', 'biplane', 'blimp'],
  },
  {
    archetype: 'train',
    words: ['train', 'metro', 'locomotive', 'railway', 'rail', 'shinkansen', 'vandebharat', 'tram', 'subway', 'rajdhani', 'steamengine', 'bullettrain', 'monorail'],
  },
  {
    archetype: 'autorickshaw',
    words: ['autorickshaw', 'rickshaw', 'ricksha', 'tuktuk', 'auto', 'threewheeler', 'ape'],
  },
  {
    archetype: 'cycle',
    words: ['cycle', 'bicycle', 'bycycle', 'bicyle', 'bmx', 'mtb', 'ebike', 'tricycle', 'pedal'],
  },
  {
    archetype: 'bike',
    words: ['bike', 'motorcycle', 'motorbike', 'superbike', 'bullet', 'enfield', 'royalenfield', 'ktm', 'duke', 'rc390', 'ninja', 'kawasaki', 'hayabusa', 'yamaha', 'r15', 'mt15', 'harley', 'ducati', 'pulsar', 'apache', 'dominar', 'splendor', 'rx100', 'scooter', 'activa', 'vespa', 'jupiter', 'dio', 'ather', 'moped', 'bajaj', 'dirtbike', 'triumph', 'aprilia', 'suzuki', 'access'],
  },
  {
    archetype: 'tank',
    words: ['tank', 'armytank', 'battletank', 'panzer', 'abrams', 'armored', 'armoured', 't90', 'cannon'],
  },
  {
    archetype: 'tractor',
    words: ['tractor', 'jcb', 'bulldozer', 'excavator', 'dozer', 'crane', 'forklift', 'johndeere', 'swaraj', 'harvester', 'roadroller'],
  },
  {
    archetype: 'boat',
    words: ['boat', 'speedboat', 'yacht', 'ship', 'ferry', 'jetski', 'kayak', 'submarine', 'hovercraft', 'cruise', 'catamaran'],
  },
  {
    archetype: 'bus',
    words: ['bus', 'ksrtc', 'volvo', 'coach', 'schoolbus', 'touristbus', 'doubledecker', 'komban', 'lorry', 'sleeper'],
  },
  {
    archetype: 'quad',
    words: ['atv', 'quad', 'quadbike', 'buggy', 'dunebuggy', 'monstertruck', 'utv', 'polaris'],
  },
  {
    archetype: 'f1',
    words: ['formula', 'indycar', 'openwheel', 'gokart', 'kart', 'monoposto', 'grandprix'],
  },
  {
    archetype: 'van',
    words: ['omni', 'traveller', 'traveler', 'sprinter', 'hiace', 'minibus', 'ambulance', 'camper', 'eeco', 'caravan', 'express'],
  },
  {
    archetype: 'hatchback',
    words: ['hatchback', 'hatch', 'swift', 'polo', 'golf', 'gti', 'mini', 'cooper', 'alto', 'baleno', 'wagonr', 'i20', 'i10', 'tiago', 'altroz', 'kwid', 'glanza', 'celerio', 'santro', 'nano', 'yaris', 'fiesta', 'focus', 'veloster', 'abarth', 'fabia'],
  },
  {
    archetype: 'classic',
    words: ['classic', 'vintage', 'retro', 'ambassador', 'beetle', 'impala', 'belair', 'lowrider', 'cadillac', 'eldorado', 'coronet', 'padmini', 'contessa', 'hindustan', 'morgan'],
  },
  {
    archetype: 'truck',
    words: ['truck', 'pickup', 'raptor', 'silverado', 'tundra', 'hilux', 'tacoma', 'cybertruck', 'ranger', 'sierra', 'gladiator', 'amarok', 'navara', 'dmax', 'titan', 'colorado', 'ridgeline'],
  },
  {
    archetype: 'suv',
    words: ['suv', 'gwagon', 'brabus', 'defender', 'landrover', 'rangerover', 'jeep', 'wrangler', 'rubicon', 'urus', 'cayenne', 'escalade', 'fortuner', 'innova', 'thar', 'pajero', 'landcruiser', 'bronco', 'hummer', 'bolero', 'compass', 'creta', 'harrier', 'safari', 'scorpio', 'xuv', 'xuv700', 'xuv500', 'endeavour', 'endeavor', 'gypsy', 'jimny', 'brezza', 'nexon', 'hector', 'seltos', 'kodiaq', 'tiguan', 'tahoe', 'suburban', 'yukon', 'cullinan', 'bentayga', 'purosangue', 'macan', 'q8', 'q7', 'g63', 'g55', 'g500', 'duster', 'kushaq', 'taigun', 'hycross', 'ertiga', 'alcazar', 'sumo', 'gurkha', 'armada', 'offroad'],
  },
  {
    archetype: 'hypercar',
    words: ['hypercar', 'bugatti', 'chiron', 'veyron', 'tourbillon', 'koenigsegg', 'jesko', 'agera', 'regera', 'gemera', 'pagani', 'huayra', 'zonda', 'utopia', 'valkyrie', 'senna', 'laferrari', 'speedtail', 'rimac', 'nevera', 'pininfarina', 'zenvo', 'hennessey', 'venom', 'apollo', 'bolide', 'divo', 'mistral', 'tuatara', 'valour', 'solus'],
  },
  {
    archetype: 'supercar',
    words: ['supercar', 'lamborghini', 'lambo', 'aventador', 'huracan', 'revuelto', 'gallardo', 'murcielago', 'countach', 'diablo', 'sesto', 'terzo', 'ferrari', 'roma', 'enzo', 'sf90', 'f40', 'f50', 'testarossa', 'portofino', 'monza', 'mclaren', 'artura', 'porsche', 'carrera', 'taycan', 'spyder', 'boxster', 'cayman', 'corvette', 'stingray', 'aston', 'vantage', 'valhalla', 'maserati', 'mc20', 'lotus', 'emira', 'evija', 'elise', 'exige', 'nsx', 'lykan', 'fenyr', 'detomaso', 'pantera', 'r8'],
  },
  {
    archetype: 'muscle',
    words: ['muscle', 'mustang', 'shelby', 'gt500', 'gt350', 'camaro', 'dodge', 'challenger', 'charger', 'hellcat', 'demon', 'redeye', 'viper', 'chevelle', 'pontiac', 'firebird', 'plymouth', 'barracuda', 'cuda', 'transam', 'chevy', 'chevrolet', 'coronet', 'mach1', 'darkhorse', 'driftcar'],
  },
  {
    archetype: 'jdm',
    words: ['jdm', 'tuner', 'supra', 'skyline', 'nissan', 'gtr', 'fairlady', 'silvia', 'mazda', 'miata', 'mx5', 'evo', 'evolution', 'lancer', 'mitsubishi', 'eclipse', 'subaru', 'wrx', 'sti', 'impreza', 'brz', 'gr86', 'gt86', 'ae86', 'trueno', 'honda', 'civic', 's2000', 'integra', 'prelude', 'accord', 'toyota', 'chaser', 'soarer', 'celica', 'mr2', 'lexus', 'lfa', 'datsun', 'rx7', 'rx8', '350z', '370z', '400z', '240sx', '180sx', 'r32', 'r33', 'r34', 'r35'],
  },
  {
    archetype: 'bmw',
    words: ['bmw', 'bimmer', 'beemer', 'bavaria', 'm2', 'm3', 'm4', 'm5', 'm6', 'm8', 'e30', 'e36', 'e46', 'e92', 'f80', 'f82', 'g80', 'g82', 'g87', 'z4', 'i8', '340i', '330i', 'x5m', 'x6m'],
  },
  {
    archetype: 'sedan',
    words: ['sedan', 'mercedes', 'benz', 'merc', 'amg', 'c63', 'e63', 's63', 'gt63', 'cla', 'audi', 'rs3', 'rs4', 'rs5', 'rs6', 'rs7', 's4', 's6', 'virtus', 'slavia', 'octavia', 'superb', 'verna', 'city', 'dzire', 'amaze', 'tesla', 'model3', 'models', 'alfa', 'giulia', 'jaguar', 'fpace', 'ftype', 'is300', 'is500', 'rcf', 'gsf', 'bentley', 'continental', 'rolls', 'rollsroyce', 'phantom', 'ghost', 'wraith', 'maybach', 'panamera', 'elantra', 'camry', 'corolla', 'sonata', 'lucid', 'polestar', 'maserati', 'quattroporte', 'ghibli', 'charger', 'skoda', 'hyundai', 'volkswagen', 'volvo', 'genesis'],
  },
];

function detectBrandColorHint(text: string): string | null {
  const t = text.toLowerCase();
  if (/\b(lamborghini|lambo|aventador|huracan|revuelto|gallardo)\b/.test(t)) return '#e8b915'; // Iconic Yellow
  if (/\b(ferrari|laferrari|enzo|sf90|458|488|f8|f40|f1|formula\s*1)\b/.test(t)) return '#c81d2c'; // Rosso Red
  if (/\b(mclaren|720s|765lt|p1|senna|artura)\b/.test(t)) return '#ea580c'; // Papaya Orange
  if (/\b(bugatti|chiron|veyron|divo|bolide|mistral)\b/.test(t)) return '#1652c4'; // French Racing Blue
  if (/\b(porsche|911|gt3|gt2|gt4|carrera|taycan)\b/.test(t)) return '#eef2f6'; // Carrera White
  if (/\b(rolls\s?royce|phantom|ghost|cullinan|maybach)\b/.test(t)) return '#eef2f6'; // Pearl White
  if (/\b(aston\s?martin|vantage|db11|db12|valkyrie)\b/.test(t)) return '#0d5742'; // British Racing Green
  if (/\b(supra|mk4|mk5)\b/.test(t)) return '#ea580c'; // Iconic Orange
  if (/\b(gtr|gt-r|skyline|r34|r35)\b/.test(t)) return '#1652c4'; // Bayside Blue
  if (/\b(thar|swift|omni|ksrtc|fire\s*truck|bus)\b/.test(t)) return '#c81d2c'; // Classic Red
  if (/\b(ktm|duke|rc\s*390)\b/.test(t)) return '#ea580c'; // KTM Orange
  if (/\b(kawasaki|ninja|john\s*deere|tractor)\b/.test(t)) return '#15803d'; // Racing Green
  if (/\b(jcb|school\s*bus|auto|autorickshaw|tuk\s*tuk|bulldozer)\b/.test(t)) return '#e8b915'; // Iconic Yellow
  if (/\b(bullet|royal\s*enfield|harley|g-?\s?wagon|gwagon|g63|brabus|defender|batman|batmobile)\b/.test(t)) return '#0d1015'; // Stealth Black
  if (/\b(vande\s*bharat|plane|airplane|aeroplane|boeing|airbus|yacht|boat)\b/.test(t)) return '#eef2f6'; // Crisp White
  if (/\b(tank|army)\b/.test(t)) return '#3f5236'; // Olive Drab
  return null;
}

function matchArchetypeFromText(raw: string): CarArchetype | null {
  const t = raw.toLowerCase();

  // Exact fast-path checks (non-car & specialized vehicles FIRST so they never get mistaken for cars!)
  if (/\b(helicopter|helicoptor|helikoptar|heli|chopper|quad\s*copter|drone|apache\s+heli|huey|chinook)\b/.test(t)) return 'helicopter';
  if (/\b(fighter\s*jet|private\s*jet|stealth\s*jet|jet|f-?16|f-?18|f-?22|f-?35|rafale|sukhoi|su-?30|mig-?\d*|concorde|boeing|airbus|war\s*plane|supersonic)\b/.test(t)) return 'jet';
  if (/\b(air\s*plane|aero\s*plane|plane|air\s*craft|cessna|rocket|space\s*ship|ufo|glider|biplane)\b/.test(t)) return 'plane';
  if (/\b(bullet\s*train|vande\s*bharat|steam\s*engine|train|metro|rail\s*way|rail|locomotive|shinkansen|tram|subway|rajdhani|mono\s*rail)\b/.test(t)) return 'train';
  if (/\b(auto\s*rickshaw|rickshaw|ricksha|tuk\s*-?\s*tuk|three\s*wheeler|3\s*wheeler|auto)\b/.test(t)) return 'autorickshaw';
  if (/\b(by\s*cycle|bi\s*cycle|cycle|bmx|mtb|e-?\s*bike|mountain\s*bike|road\s*bike|tri\s*cycle|pedal\s*bike|hero\s*cycle|atlas)\b/.test(t)) return 'cycle';
  if (/\b(quad\s*bike|atv|dune\s*buggy|buggy|monster\s*truck|quad|utv|polaris)\b/.test(t)) return 'quad';
  if (/\b(motor\s*cycle|motor\s*bike|super\s*bike|dirt\s*bike|bike|bullet|royal\s*enfield|enfield|ktm|duke|rc\s*\d+|ninja|kawasaki|hayabusa|yamaha|r15|r1|mt-?15|harley|ducati|pulsar|apache|dominar|splendor|rx\s*100|scooter|activa|vespa|jupiter|dio|ather|ola\s*s1|moped|triumph|aprilia|access)\b/.test(t)) return 'bike';
  if (/\b(army\s*tank|battle\s*tank|tank|panzer|abrams|t-?90|armou?red\s*vehicle)\b/.test(t)) return 'tank';
  if (/\b(tractor|jcb|bull\s*dozer|excavator|dozer|crane|fork\s*lift|road\s*roller|john\s*deere|swaraj|harvester)\b/.test(t)) return 'tractor';
  if (/\b(speed\s*boat|jet\s*ski|boat|yacht|ship|ferry|kayak|submarine|hover\s*craft|cruise|catamaran)\b/.test(t)) return 'boat';
  if (/\b(ksrtc|school\s*bus|tourist\s*bus|double\s*decker|mini\s*bus|komban|volvo\s*bus|lorry|coach\s*bus|bus)\b/.test(t)) return 'bus';
  if (/\b(f-?1|formula\s*1|formula\s*one|indy\s*car|go-?\s?kart|race\s*car|open\s*wheel)\b/.test(t)) return 'f1';
  if (/\b(van|omni|travell?er|sprinter|hiace|mini\s*bus|ambulance|camper|eeco|caravan)\b/.test(t)) return 'van';
  if (/\b(truck|pickup|raptor|f-?150|silverado|ram|tundra|hilux|tacoma|cybertruck|ranger|sierra|d-?max)\b/.test(t)) return 'truck';
  if (/\b(hatch\s*back|hatch|swift|polo|golf|gti|mini\s*cooper|alto|baleno|wagon\s*r|i20|i10|tiago|altroz|kwid|glanza|nano|fiesta|focus|veloster)\b/.test(t)) return 'hatchback';
  if (/\b(classic|vintage|retro|ambassador|beetle|impala|lowrider|bel\s*air|padmini|contessa|batmobile)\b/.test(t)) return 'classic';
  if (/\b(suv|g-?\s?wagon|gwagon|g63|g55|g500|g\s?class|brabus|defender|land\s?rover|range\s?rover|jeep|wrangler|rubicon|urus|cayenne|escalade|fortuner|innova|thar|pajero|land\s?cruiser|bronco|hummer|4x4|offroad|off-road|bolero|compass|creta|harrier|safari|scorpio|xuv\s*\d*|endeavou?r|gypsy|jimny|brezza|nexon|hector|seltos|cullinan|bentayga|purosangue|duster|ertiga|gurkha)\b/.test(t)) return 'suv';
  if (/\b(hypercar|bugatti|chiron|veyron|tourbillon|koenigsegg|jesko|agera|regera|gemera|pagani|huayra|zonda|utopia|valkyrie|senna|p1|laferrari|speedtail|rimac|nevera|pininfarina|zenvo|hennessey|venom|apollo|bolide|divo)\b/.test(t)) return 'hypercar';
  if (/\b(bmw|bimmer|beemer|m2|m3|m4|m5|m6|m8|e30|e36|e46|e92|f80|f82|g80|g82|g87|z4|i8|340i|330i|x5m|x6m)\b/.test(t)) return 'bmw';
  if (/\b(supercar|lambo|lamborghini|aventador|huracan|revuelto|gallardo|murcielago|countach|diablo|ferrari|458|488|f8|sf90|296|roma|f40|f50|enzo|812|mclaren|720s|765lt|570s|650s|artura|porsche|911|gt3|gt2|gt4|turbo\s?s|taycan|audi\s?r8|r8|corvette|c8|c7|z06|ford\s?gt|nsx|aston\s?martin|vantage|db11|db12|maserati|mc20|lotus|emira|evija)\b/.test(t)) return 'supercar';
  if (/\b(muscle|mustang|shelby|gt500|gt350|camaro|zl1|ss|dodge|challenger|charger|hellcat|demon|redeye|viper|coronet|chevelle|nova|pontiac|firebird|gto|plymouth|barracuda|cuda|trans\s?am|chevy|chevrolet)\b/.test(t)) return 'muscle';
  if (/\b(jdm|tuner|supra|mk4|mk5|a80|a90|gtr|gt-r|skyline|r32|r33|r34|r35|nissan|350z|370z|400z|fairlady|silvia|s13|s14|s15|240sx|180sx|rx-?7|rx-?8|miata|mx-?5|mazda|evo|evolution|lancer|mitsubishi|eclipse|subaru|wrx|sti|impreza|brz|gr86|86|ae86|trueno|honda|civic|type\s?r|s2000|integra|prelude|toyota|chaser|soarer|lfa|celica|mr2|datsun)\b/.test(t)) return 'jdm';
  if (/\b(sedan|mercedes|benz|merc|amg|c63|e63|s63|gt63|cla|audi|rs3|rs4|rs5|rs6|rs7|s4|s6|virtus|slavia|octavia|superb|verna|city|dzire|tesla|model\s?s|model\s?3|alfa|giulia|jaguar|lexus|is300|is500|rcf|gsf|bentley|rolls\s?royce|rolls|phantom|ghost|wraith|maybach|panamera|elantra|camry|corolla|skoda|hyundai|volkswagen|volvo|lucid|polestar)\b/.test(t)) return 'sedan';

  // Typo-tolerant fuzzy match on individual words (e.g. "lamborgini", "ferari", "porshe", "bugati", "fortner")
  const tokens = t.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length >= 3);
  let bestMatch: { archetype: CarArchetype; dist: number } | null = null;
  for (const tok of tokens) {
    for (const group of FUZZY_ARCHETYPE_KEYWORDS) {
      for (const kw of group.words) {
        if (kw.length < 4 && tok !== kw) continue;
        const maxAllowed = kw.length >= 7 ? 2 : 1;
        const d = levenshtein(tok, kw);
        if (d <= maxAllowed && (!bestMatch || d < bestMatch.dist)) {
          bestMatch = { archetype: group.archetype, dist: d };
          if (d === 0) return group.archetype;
        }
      }
    }
  }
  return bestMatch ? bestMatch.archetype : null;
}

function detectArchetype(carText: string, modText = ''): CarArchetype {
  // Check carName first, then fallback to modText if carName didn't identify a body type.
  // Never default unknown car names to BMW!
  return matchArchetypeFromText(carText) ?? matchArchetypeFromText(modText) ?? 'sedan';
}

export interface ParsedCarBuild {
  config: VehicleConfig;
  archetypeLabel: string;
  appliedTags: string[];
}

export function parseCarAndMods(carNameRaw: string, modPromptRaw: string): ParsedCarBuild {
  const carName = carNameRaw.trim() || 'Sport Sedan';
  const modPrompt = modPromptRaw.trim();
  const combined = `${carName} ${modPrompt}`.toLowerCase();
  const modText = modPrompt.toLowerCase();

  const archetype = detectArchetype(carName, modText);
  const base = ARCHETYPE_DEFAULTS[archetype];
  const tags: string[] = [];

  // Extract part-specific colors FIRST and mask their exact spans so they never hijack body paint
  let bodyColorScanText = modText;
  const maskSpan = (span?: string) => {
    if (span) bodyColorScanText = bodyColorScanText.replace(span.toLowerCase(), ' ');
  };

  const rimHit = findColorSpanNear(modText, ['rim', 'rims', 'wheel', 'wheels', 'alloy', 'alloys']);
  maskSpan(rimHit?.span);

  const calHit = findColorSpanNear(modText, ['caliper', 'calipers', 'brake', 'brakes']);
  maskSpan(calHit?.span);

  const hasNeon = /\b(neon|underglow|underlight|under\s+light|under\s+led|glow|rgb|cyberpunk)\b/.test(combined);
  const glowHit = hasNeon
    ? findColorSpanNear(modText, ['neon', 'underglow', 'underlight', 'glow', 'led'], true)
    : null;
  maskSpan(glowHit?.span);

  const hlHit = findColorSpanNear(modText, ['headlight', 'headlights', 'light', 'lights', 'drl', 'angel', 'eyes']);
  maskSpan(hlHit?.span);

  const racingStripes = /\b(stripes?|racing\s+stripes?|livery|twin\s+lines?|double\s+stripe)\b/.test(combined);
  const stripeHit = racingStripes ? findColorSpanNear(modText, ['stripe', 'stripes', 'livery']) : null;
  maskSpan(stripeHit?.span);

  // Also ignore "carbon hood" / "black hood" / "carbon roof" / "dark tint" when scanning body paint
  bodyColorScanText = bodyColorScanText.replace(/\b(?:black|carbon)\s+(?:roof|hood|bonnet|wing|spoiler|mirrors?)\b/gi, ' ');
  bodyColorScanText = bodyColorScanText.replace(/\b(?:dark|heavy|light|black)\s+(?:tint|tinted|glass|windows?)\b/gi, ' ');

  // 1. Base paint color (prioritize modPrompt, then color in carName, then iconic brand color, then archetype default)
  const modPaint = findColorInText(bodyColorScanText);
  const namePaint = !modPaint ? findColorInText(carName.toLowerCase()) : null;
  const paintToken = modPaint || namePaint;
  const brandColor = !paintToken ? detectBrandColorHint(carName) || detectBrandColorHint(modText) : null;
  const paintColor = paintToken ? paintToken.hex : brandColor || base.paintColor;
  if (paintToken) tags.push(paintToken.label);

  // 2. Finish
  let finish: PaintFinish = base.finish;
  if (/\b(matte|matt|satin|flat|frozen|stealth)\b/.test(combined)) {
    finish = 'matte';
    tags.push('Matte');
  } else if (/\b(chrome|mirror|liquid metal)\b/.test(combined)) {
    finish = 'chrome';
    tags.push('Chrome');
  } else if (/\b(metallic|gloss|pearl|shiny)\b/.test(combined)) {
    finish = 'metallic';
  }

  // 3. Spoiler / Wing
  let spoilerStyle: SpoilerStyle = base.spoilerStyle;
  if (/\b(no\s+(?:spoiler|wing)|without\s+(?:spoiler|wing)|spoilerless|spoiler\s+illa|wing\s+illa|delete\s+wing|clean\s+rear)\b/.test(combined)) {
    spoilerStyle = 'none';
    tags.push('No Wing');
  } else if (/\b(ducktail|lip\s+spoiler|trunk\s+lip|small\s+spoiler)\b/.test(combined)) {
    spoilerStyle = 'ducktail';
    tags.push('Ducktail');
  } else if (/\b(street\s+wing|mid\s+wing|medium\s+wing)\b/.test(combined)) {
    spoilerStyle = 'street';
    tags.push('Street Wing');
  } else if (/\b(gt\s*wing|big\s+wing|huge\s+wing|tall\s+wing|rear\s+wing|carbon\s+wing|valiya\s+wing|wing|spoiler|aero\s+wing|swan\s*neck)\b/.test(combined)) {
    spoilerStyle = 'gt_wing';
    tags.push('GT Wing');
  }

  // 4. Widebody / Aero body kit
  let widebody = base.widebody;
  if (/\b(no\s+widebody|stock\s+body|narrow|slim)\b/.test(combined)) {
    widebody = false;
  } else if (/\b(wide\s?body|wide|flared?|overfender|liberty\s?walk|lbwk|rocket\s?bunny|pandem|body\s?kit|kit|modified|mod|tuned|aggressive|beast|monster|brabus|mansory)\b/.test(combined)) {
    widebody = true;
    tags.push('Widebody');
  }

  const wantsFullAero = /\b(modified|mod|tuned|race|racing|track|gt3|gt2|wide\s?body|body\s?kit|kit|aggressive|aero|street|drift|time\s?attack|brabus|mansory)\b/.test(combined);
  const frontSplitter = !/\bno\s+splitter\b/.test(combined) && (wantsFullAero || /\b(splitter|front\s+lip|chin)\b/.test(combined) || archetype !== 'suv');
  const canards = !/\bno\s+canards?\b/.test(combined) && (/\b(canards?|dive\s*planes?|winglets?|aero|track|gt3|time\s?attack)\b/.test(combined) || (archetype === 'bmw' && wantsFullAero));
  const sideSkirts = !/\bno\s+skirts?\b/.test(combined) && (wantsFullAero || /\b(skirts?|side\s+skirts?)\b/.test(combined) || widebody);
  const rearDiffuser = !/\bno\s+diffuser\b/.test(combined) && (archetype !== 'truck' || /\bdiffuser\b/.test(combined));

  // 5. Carbon Hood / Roof / Hood Style / Roof Scoop
  const carbonHood = /\b(carbon\s+(?:hood|bonnet)|black\s+(?:hood|bonnet)|exposed\s+carbon)\b/.test(combined);
  if (carbonHood) tags.push('Carbon Hood');

  let carbonRoof = base.carbonRoof;
  if (/\b(carbon\s+roof|black\s+roof|panoramic)\b/.test(combined)) {
    carbonRoof = true;
    tags.push('Carbon Roof');
  } else if (/\bpainted\s+roof\b/.test(combined)) {
    carbonRoof = false;
  }

  let hoodStyle: HoodStyle = base.hoodStyle;
  if (/\b(blower|supercharger|exposed\s+engine|bug\s?catcher|drag)\b/.test(combined)) {
    hoodStyle = 'blower';
    tags.push('Blower');
  } else if (/\b(hood\s+scoop|scoop|ram\s?air|intake\s+hood)\b/.test(combined)) {
    hoodStyle = 'scoop';
    tags.push('Hood Scoop');
  } else if (/\b(vents?|vented|louvers?|extractor|heat\s+extractor)\b/.test(combined)) {
    hoodStyle = 'vents';
    tags.push('Vented Hood');
  } else if (/\b(power\s*dome|dome\s+hood|bulge)\b/.test(combined)) {
    hoodStyle = 'power_dome';
  }

  const roofScoop = /\b(roof\s+scoop|top\s+scoop|roof\s+intake|snorkel)\b/.test(combined);
  if (roofScoop) tags.push('Roof Scoop');

  // 6. Exhaust style
  let exhaustStyle: ExhaustStyle = base.exhaustStyle;
  if (/\b(quad|4\s+exhaust|four\s+exhaust|m\s+exhaust)\b/.test(combined)) {
    exhaustStyle = 'quad';
  } else if (/\b(center\s+exhaust|centre\s+exhaust|middle\s+exhaust)\b/.test(combined)) {
    exhaustStyle = 'center';
  } else if (/\b(side\s+exhaust|side\s+pipe|g63|brabus)\b/.test(combined)) {
    exhaustStyle = 'side';
  } else if (/\b(dual|twin\s+exhaust|double\s+exhaust)\b/.test(combined)) {
    exhaustStyle = 'dual';
  }

  // 7. Rim & Caliper colors
  const rimTok = rimHit?.token ?? null;
  const rimColor = rimTok ? rimTok.hex : base.rimColor;
  if (rimTok) tags.push(`${rimTok.label} Rims`);

  const calTok = calHit?.token ?? null;
  const caliperColor = calTok ? calTok.hex : base.caliperColor;
  if (calTok) tags.push(`${calTok.label} Calipers`);

  // 8. Racing stripes
  let stripeColor = paintColor === '#eef2f6' ? '#dc2626' : '#f8fafc';
  if (racingStripes) {
    if (stripeHit?.token) stripeColor = stripeHit.token.hex;
    else if (paintColor === '#0d1015') stripeColor = '#dc2626';
    tags.push('Stripes');
  }

  // 9. Neon / Underglow
  let underglowColor: string | null = null;
  if (hasNeon) {
    underglowColor = glowHit?.token ? glowHit.token.hex : '#06b6d4';
    tags.push(glowHit?.token ? `${glowHit.token.label} Neon` : 'Neon Glow');
  }

  // 10. Headlight / DRL tint color
  let headlightColor = '#eaf4ff';
  const hlTok = hlHit?.token ?? null;
  if (hlTok) {
    headlightColor = hlTok.hex;
    tags.push(`${hlTok.label} DRL`);
  } else if (/\b(yellow\s+drl|csl\s+light|gt\s+yellow)\b/.test(combined)) {
    headlightColor = '#facc15';
    tags.push('Yellow DRL');
  }

  // 11. Window tint
  let tintLevel = 0.86;
  if (/\b(no\s+tint|clear\s+glass|light\s+tint)\b/.test(combined)) {
    tintLevel = 0.36;
  } else if (/\b(limo|blacked\s?out|blackout|dark\s+tint|heavy\s+tint|tinted|murdered|privacy)\b/.test(combined)) {
    tintLevel = 0.94;
  }

  // 12. Ride height / Stance & Wheel size
  let rideHeightOffset = base.rideHeightOffset;
  if (/\b(slammed|lowered|dropped|stanced?|stance|low\s+rider|low|thazhthi|flush|bagged)\b/.test(combined)) {
    rideHeightOffset = Math.min(-0.08, base.rideHeightOffset - 0.06);
    tags.push('Lowered');
  } else if (/\b(lifted|raised|high|offroad|off-road|monster|4x4|rally|uyarthi|tall)\b/.test(combined)) {
    rideHeightOffset = Math.max(0.16, base.rideHeightOffset + 0.08);
    tags.push('Lifted');
  }

  let wheelScale = base.wheelScale;
  if (/\b(monster|huge\s+wheels?|big\s+wheels?|big\s+tires?|offroad|off-road|lifted)\b/.test(combined)) {
    wheelScale = Math.max(1.18, base.wheelScale);
  } else if (/\b(small\s+wheels?|drift\s+wheels?)\b/.test(combined)) {
    wheelScale = 0.92;
  }

  // 13. Opt-in Booster (always active on supersonic fighter jets, or when requested)
  const hasBooster =
    !/\b(no\s+booster|remove\s+booster|without\s+booster|booster\s+illa|no\s+nitro|no\s+nos)\b/.test(modText) &&
    (archetype === 'jet' || /\b(add\s+booster|booster|nitro|nos|jet\s+boost|turbo\s+boost)\b/.test(modText));
  if (hasBooster) tags.push('Booster');

  return {
    config: {
      ...DEFAULT_VEHICLE_CONFIG,
      carName,
      modPrompt,
      archetype,
      paintColor,
      finish,
      rimColor,
      caliperColor,
      hasSpoiler: spoilerStyle !== 'none',
      spoilerStyle,
      hasBooster,
      tintLevel,
      widebody,
      carbonHood,
      carbonRoof,
      frontSplitter,
      canards,
      sideSkirts,
      rearDiffuser,
      exhaustStyle,
      hoodStyle,
      roofScoop,
      racingStripes,
      stripeColor,
      underglowColor,
      headlightColor,
      rideHeightOffset,
      wheelScale,
    },
    archetypeLabel: base.label,
    appliedTags: tags.slice(0, 6),
  };
}
