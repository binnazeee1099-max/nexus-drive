import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import {
  DEFAULT_VEHICLE_CONFIG,
  getPresetParams,
  type ActiveMissionState,
  type CameraMode,
  type EnvironmentSettings,
  type GraphicsSettings,
  type MissionDef,
  type RaceRacer,
  type RaceState,
  type RemoteVehicleState,
  type TelemetryData,
  type VehicleConfig,
} from './types';
import {
  createBrakeRotorTexture,
  createCarbonTexture,
  createContactShadowTexture,
} from './textures';
import {
  HALF_ROAD,
  TOTAL_ROAD_LENGTH,
  TUNNEL_HEIGHT,
  findClosestRoad,
  getRoadSample,
} from './worldMath';
import { buildHypercar, buildTrafficCar, type VehicleRig } from './vehicleBuilder';
import { buildOpenWorld, type WorldHandles } from './worldBuilder';
import { NexusAudioEngine } from './audioEngine';
import {
  getHandlingProfile,
  stepVehicleKinematics,
} from './vehiclePhysics';
import {
  createActiveMissionState,
  createIdleMissionState,
  getMissionById,
  loadSavedProgress,
  saveProgress,
  stepMissionState,
  type SavedProgress,
} from './missions';

export interface MobileInputState {
  throttle: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  handbrake: boolean;
  boost: boolean;
  googlePower: boolean;
  flyUp: boolean;
  flyDown: boolean;
}

const _camDesired = new THREE.Vector3();
const _lookDesired = new THREE.Vector3();
const _lookCurrent = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _sunDir = new THREE.Vector3();
const _zenithCol = new THREE.Color();
const _horizonCol = new THREE.Color();
const _sunCol = new THREE.Color();
const _fogCol = new THREE.Color();

const GEAR_RATIOS = [0, 3.4, 2.35, 1.72, 1.32, 1.05, 0.86];
const GEAR_MAX_SPEED = [0, 75, 130, 195, 275, 380, 500]; // km/h
const BOT_MAX_SPEED_MPS = 180 / 3.6; // 50 m/s (180 km/h)
const RACE_DISTANCE_M = 1800;

interface LocalTrafficAgent {
  id: string;
  s: number;
  speedMps: number;
  laneOffset: number;
  direction: 1 | -1;
  color: string;
  bodyStyle: 'sedan' | 'suv' | 'coupe';
}

const LOCAL_TRAFFIC_COLORS = [
  '#2c3440', '#d7dce2', '#1f3a5f', '#7c2429', '#3e4d41', '#8c7b65', '#1a1e24', '#b4b9c2',
];

function createLocalTrafficAgents(): LocalTrafficAgent[] {
  return Array.from({ length: 12 }, (_, i) => {
    const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
    const laneOffset = dir === 1 ? (i % 4 < 2 ? 3.1 : 6.9) : (i % 4 < 2 ? -3.1 : -6.9);
    return {
      id: `local-traffic-${i + 1}`,
      s: ((i / 12) + 0.08) % 1,
      speedMps: 16 + (i % 4) * 3.5,
      laneOffset,
      direction: dir,
      color: LOCAL_TRAFFIC_COLORS[i % LOCAL_TRAFFIC_COLORS.length],
      bodyStyle: i % 3 === 0 ? 'suv' : i % 3 === 1 ? 'sedan' : 'coupe',
    };
  });
}

const IDLE_RACE_STATE: RaceState = {
  mode: null,
  phase: 'idle',
  raceDistanceM: RACE_DISTANCE_M,
  countdownSec: 0,
  elapsedSec: 0,
  myPosition: 1,
  totalRacers: 0,
  racers: [],
  winnerName: null,
  hostId: null,
  joined: false,
};

interface LocalRobotRacer {
  id: string;
  name: string;
  color: string;
  archetype: VehicleConfig['archetype'];
  laneOffset: number;
  startS: number;
  distanceM: number;
  speedMps: number;
  targetSpeedMps: number;
  phase: number;
  finished: boolean;
  finishTimeSec: number | null;
}

function isSoftwareRenderer(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export interface SafeRendererResult {
  renderer: THREE.WebGLRenderer;
  isSoftwareGl: boolean;
}

function createSafeRenderer(): SafeRendererResult {
  const canvas = document.createElement('canvas');
  let creationErrorReason = '';
  const onCreationError = (ev: Event) => {
    ev.preventDefault();
    const msg = (ev as WebGLContextEvent).statusMessage;
    if (msg) creationErrorReason = msg;
  };
  canvas.addEventListener('webglcontextcreationerror', onCreationError, false);

  const attempts: Array<{ antialias: boolean; powerPreference: WebGLPowerPreference }> = [
    { antialias: true, powerPreference: 'high-performance' },
    { antialias: false, powerPreference: 'default' },
  ];

  let gl: WebGL2RenderingContext | null = null;
  let chosen: { antialias: boolean; powerPreference: WebGLPowerPreference } = attempts[0];

  for (const opts of attempts) {
    try {
      const ctx = canvas.getContext('webgl2', {
        alpha: false,
        depth: true,
        stencil: false,
        antialias: opts.antialias,
        premultipliedAlpha: true,
        preserveDrawingBuffer: false,
        powerPreference: opts.powerPreference,
        failIfMajorPerformanceCaveat: false,
      });
      if (ctx && !ctx.isContextLost()) {
        gl = ctx;
        chosen = opts;
        break;
      }
    } catch {
      // try fallback attributes
    }
  }

  canvas.removeEventListener('webglcontextcreationerror', onCreationError, false);

  if (!gl) {
    const err = new Error(
      creationErrorReason || 'WebGL2 is currently unavailable or blocked by the browser.',
    );
    err.name = 'WebGLUnavailableError';
    throw err;
  }

  const renderer = new THREE.WebGLRenderer({
    canvas,
    context: gl,
    antialias: chosen.antialias,
    powerPreference: chosen.powerPreference,
  });

  return {
    renderer,
    isSoftwareGl: isSoftwareRenderer(gl),
  };
}

export class NexusEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private isSoftwareGl: boolean;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private world: WorldHandles;
  private playerCar: VehicleRig;
  private audio = new NexusAudioEngine();

  private contactShadowTex: THREE.CanvasTexture;
  private carbonTex: THREE.CanvasTexture;
  private rotorTex: THREE.CanvasTexture;
  private envTarget: THREE.WebGLRenderTarget | null = null;

  private remoteCars = new Map<
    string,
    {
      rig: THREE.Group;
      state: RemoteVehicleState;
      target: RemoteVehicleState;
      colorKey: string;
      updateAnimation?: (dt: number) => void;
      updatePlate?: (text: string) => void;
    }
  >();

  private keys = new Set<string>();
  private mobileInput: MobileInputState = {
    throttle: false,
    brake: false,
    left: false,
    right: false,
    handbrake: false,
    boost: false,
    googlePower: false,
    flyUp: false,
    flyDown: false,
  };

  // Physics & vehicle state
  private pos = new THREE.Vector3();
  private heading = 0;
  private speed = 0; // m/s (forward)
  private lateralSpeed = 0; // m/s (drift slip)
  private steerAngle = 0;
  private roadProgress = 0.045;
  private wheelSpin = 0;
  private suspPitch = 0;
  private suspRoll = 0;
  private airY = 0;
  private climbVel = 0;
  private gear = 1;
  private rpm = 1000;
  private nitro = 100;
  private boosterActive = false;
  private googlePowerEnabled = false;
  private googlePowerActive = false;
  private lastGooglePowerSend = 0;
  private wallScraping = false;
  private impactCooldown = 0;
  private damage = 0;
  private lastDamage = 0;
  private driftScore = 0;
  private driftCombo = 1;
  private driftActiveTimer = 0;
  private isDrifting = false;
  private camTrauma = 0;
  private lap = 1;
  private lapStartMs = 0;
  private bestLapSec: number | null = null;
  private lastProgress = 0.045;

  // Offline / immediate ambient traffic fallback
  private localTraffic: LocalTrafficAgent[] = createLocalTrafficAgents();
  private hasServerTraffic = false;

  // Pooled zero-GC drift smoke / spark particles
  private fxMax = 72;
  private fxCursor = 0;
  private fxPositions: Float32Array;
  private fxVel: Float32Array;
  private fxLife: Float32Array;
  private fxPoints: THREE.Points;
  private fxGeo: THREE.BufferGeometry;

  // Missions & persistent progress
  private progress: SavedProgress = loadSavedProgress();
  private activeMission: MissionDef | null = null;
  private missionState: ActiveMissionState;

  // Game & camera modes
  private playing = false;
  private paused = false;
  private cameraMode: CameraMode = 'chase';
  private orbitAngle = 0.72;
  private env: EnvironmentSettings = {
    weather: 'clear',
    season: 'summer',
    timeOfDay: 16.4, // golden coastal afternoon!
    autoTime: false,
  };
  private graphics: GraphicsSettings = {
    preset: 'high',
    profile: 'pc',
    targetResolution: '4k',
  };
  private vehicleConfig: VehicleConfig = { ...DEFAULT_VEHICLE_CONFIG };
  private playerName = 'Pilot';
  private muted = false;

  // Networking (Real Authoritative WebSocket Server)
  private ws: WebSocket | null = null;
  private myId: string | null = null;
  private wsConnected = false;
  private roomCode = (() => {
    try {
      const r = new URLSearchParams(window.location.search).get('room') || '';
      const clean = r.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 14);
      return clean || 'COAST-1';
    } catch {
      return 'COAST-1';
    }
  })();
  private playersOnline = 1;
  private botsOnline = 0;
  private instanceCapacity = 120;
  private lastNetSend = 0;
  private reconnectTimer: number | null = null;
  private hasAppliedSpawn = false;

  // Racing state (Robot Race local + Player Race server-synced)
  private raceState: RaceState = { ...IDLE_RACE_STATE };
  private robotRace: {
    phase: 'countdown' | 'racing' | 'finished';
    startS: number;
    countdownEndsAt: number;
    startedAt: number;
    playerPrevS: number;
    playerDistanceM: number;
    playerFinished: boolean;
    playerFinishTimeSec: number | null;
    bots: LocalRobotRacer[];
  } | null = null;
  private serverRace: RaceState | null = null;

  // Runtime loop & telemetry
  private frameId = 0;
  private lastFrameMs = 0;
  private clockStart = performance.now();
  private fpsAccum = 0;
  private fpsFrames = 0;
  private fpsCurrent = 60;
  private lastHudPush = 0;
  private lightning = 0;
  private nextThunderAt = 8;
  private destroyed = false;
  private contextLost = false;
  private onTelemetry: (data: TelemetryData) => void;
  private onContextLost?: () => void;
  private onContextRestored?: () => void;
  private onExitToLobby?: () => void;
  private onGooglePowerDenied?: () => void;
  private onCameraModeChange?: (mode: CameraMode) => void;
  private onPauseChange?: (paused: boolean) => void;

  // Pointer orbit state
  private isDraggingOrbit = false;
  private lastPointerX = 0;

  constructor(
    container: HTMLElement,
    onTelemetry: (data: TelemetryData) => void,
    onContextLost?: () => void,
    onContextRestored?: () => void,
    onExitToLobby?: () => void,
    onGooglePowerDenied?: () => void,
    onCameraModeChange?: (mode: CameraMode) => void,
    onPauseChange?: (paused: boolean) => void,
  ) {
    this.container = container;
    this.onTelemetry = onTelemetry;
    this.onContextLost = onContextLost;
    this.onContextRestored = onContextRestored;
    this.onExitToLobby = onExitToLobby;
    this.onGooglePowerDenied = onGooglePowerDenied;
    this.onCameraModeChange = onCameraModeChange;
    this.onPauseChange = onPauseChange;
    this.missionState = createIdleMissionState(this.progress);

    // Acquire a single WebGL2 context before constructing WebGLRenderer so we
    // never lose a throwaway context or emit duplicate renderer errors.
    const { renderer, isSoftwareGl } = createSafeRenderer();
    this.renderer = renderer;
    this.isSoftwareGl = isSoftwareGl;

    const initW = Math.max(1, container.clientWidth);
    const initH = Math.max(1, container.clientHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.8));
    this.renderer.setSize(initW, initH);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    // Scene & horizon-matched fog/background
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#a8bfd6');
    this.scene.fog = new THREE.FogExp2('#a8bfd6', 0.00058);

    // Zero-dependency PBR Studio Environment Map
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envTarget = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    // Camera
    this.camera = new THREE.PerspectiveCamera(62, initW / initH, 0.2, 2600);

    // Warm Sun Key + Cool Sky/Ground Hemisphere Fill
    this.hemiLight = new THREE.HemisphereLight('#a9cef2', '#4c463c', 0.9);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#ffefd1', 2.4);
    this.sunLight.position.set(160, 120, 140);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    const d = 82;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 480;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Shared procedural textures
    this.carbonTex = createCarbonTexture(maxAniso);
    this.contactShadowTex = createContactShadowTexture();
    this.rotorTex = createBrakeRotorTexture(maxAniso);

    // Build massive multi-biome open world
    const params = getPresetParams(this.graphics.preset, this.graphics.profile, this.graphics.targetResolution);
    this.world = buildOpenWorld(this.scene, maxAniso, params.rainCount);

    // Build player GT hypercar
    this.playerCar = buildHypercar(
      this.vehicleConfig,
      {
        carbonTex: this.carbonTex,
        contactShadowTex: this.contactShadowTex,
        rotorTex: this.rotorTex,
        maxAniso,
      },
      true,
      this.isSoftwareGl,
    );
    this.scene.add(this.playerCar.root);

    // Pooled drift tire smoke / spark particle system (zero GC in loop)
    this.fxPositions = new Float32Array(this.fxMax * 3);
    this.fxVel = new Float32Array(this.fxMax * 3);
    this.fxLife = new Float32Array(this.fxMax);
    this.fxGeo = new THREE.BufferGeometry();
    this.fxGeo.setAttribute('position', new THREE.BufferAttribute(this.fxPositions, 3));
    const fxMat = new THREE.PointsMaterial({
      color: 0xdce3ec,
      size: 0.72,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    this.fxPoints = new THREE.Points(this.fxGeo, fxMat);
    this.fxPoints.frustumCulled = false;
    this.scene.add(this.fxPoints);

    // Spawn immediate local ambient traffic so road is alive on frame 1
    this.syncLocalTrafficFallback(0);

    // Spawn facing down the gleaming City-to-Coast waterfront boulevard
    const spawn = getRoadSample(this.roadProgress);
    this.pos.set(spawn.x + spawn.nx * 3.1, spawn.y, spawn.z + spawn.nz * 3.1);
    this.heading = Math.atan2(spawn.tx, spawn.tz);
    this.orbitAngle = Math.PI * 0.78;
    this.playerCar.root.position.copy(this.pos);
    this.playerCar.root.rotation.y = this.heading;
    this.camera.position.set(
      this.pos.x + Math.sin(this.heading + this.orbitAngle) * 6.8,
      this.pos.y + 2.05,
      this.pos.z + Math.cos(this.heading + this.orbitAngle) * 6.8,
    );
    _lookCurrent.set(this.pos.x, this.pos.y + 0.95, this.pos.z);
    this.camera.lookAt(_lookCurrent);

    // Optional post-processing bloom on capable GPUs
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(initW, initH),
        params.bloomStrength,
        0.35,
        0.9,
      );
      this.bloomPass.enabled = params.enableBloom;
      this.composer.addPass(this.bloomPass);
    }

    // Apply initial graphics (let shaders compile naturally on first draw to avoid GPU watchdog stalls)
    this.applyGraphics(this.graphics);

    // Input & resize listeners
    this.bindEvents();

    // Connect real authoritative multiplayer server
    this.connectWebSocket();

    // Start loop
    this.lastFrameMs = performance.now();
    this.lapStartMs = performance.now();
    this.tick();
  }

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private handleVisibilityChange = () => {
    if (document.hidden) {
      this.handleWindowBlur();
    }
  };

  private handleWindowBlur = () => {
    this.keys.clear();
    this.mobileInput.throttle = false;
    this.mobileInput.brake = false;
    this.mobileInput.left = false;
    this.mobileInput.right = false;
    this.mobileInput.handbrake = false;
    this.mobileInput.boost = false;
    this.mobileInput.googlePower = false;
    this.mobileInput.flyUp = false;
    this.mobileInput.flyDown = false;
    this.boosterActive = false;
    this.googlePowerActive = false;
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.onContextLost?.();
  };

  private handleContextRestored = () => {
    if (this.destroyed) return;
    this.contextLost = false;
    this.applyGraphics(this.graphics);
    this.onContextRestored?.();
    this.lastFrameMs = performance.now();
    this.tick();
  };

  private handleResize = () => {
    if (this.destroyed || this.contextLost) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer?.setSize(w, h);
    this.bloomPass?.resolution.set(w, h);
  };

  private resolveKey(e: KeyboardEvent): string {
    if (e.code === 'KeyB') return 'b';
    if (e.code === 'KeyP') return 'p';
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') return 'shift';
    if (e.code === 'ControlLeft' || e.code === 'ControlRight') return 'control';
    return e.key.toLowerCase();
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLTextAreaElement ||
      e.target instanceof HTMLSelectElement
    ) {
      return;
    }
    const k = this.resolveKey(e);
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
      e.preventDefault();
    }
    this.keys.add(k);
    if (k === 'escape' && this.playing) {
      e.preventDefault();
      this.togglePause();
    } else if (k === 'b' && this.playing && this.vehicleConfig.hasBooster) {
      e.preventDefault();
    } else if (k === 'p' && this.playing) {
      const inRace = this.isActiveRacing();
      if (inRace) {
        e.preventDefault();
        if (!this.googlePowerEnabled && !e.repeat) {
          this.onGooglePowerDenied?.();
        }
      }
    } else if (k === 'r' && this.playing && !this.paused) {
      this.resetCarOnRoad();
    } else if (k === 'g' && this.playing && !this.paused && !e.repeat) {
      this.audio.playHorn();
    } else if (k === 'c' && this.playing && !e.repeat) {
      const order: CameraMode[] = ['chase', 'cockpit', 'hood', 'orbit'];
      const next = order[(order.indexOf(this.cameraMode) + 1) % order.length];
      this.cameraMode = next;
      this.onCameraModeChange?.(next);
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(this.resolveKey(e));
    this.keys.delete(e.key.toLowerCase());
  };

  private handlePointerDown = (e: PointerEvent) => {
    this.isDraggingOrbit = true;
    this.lastPointerX = e.clientX;
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.isDraggingOrbit) return;
    const dx = e.clientX - this.lastPointerX;
    this.lastPointerX = e.clientX;
    this.orbitAngle -= dx * 0.008;
  };

  private handlePointerUp = () => {
    this.isDraggingOrbit = false;
  };

  private connectWebSocket() {
    if (this.destroyed) return;
    try {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws?room=${encodeURIComponent(this.roomCode)}`;
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        this.wsConnected = true;
        ws.send(
          JSON.stringify({
            type: 'player:join',
            room: this.roomCode,
            name: this.playerName,
            color: this.vehicleConfig.paintColor,
            finish: this.vehicleConfig.finish,
            hasSpoiler: this.vehicleConfig.hasSpoiler,
            archetype: this.vehicleConfig.archetype,
            plateNumber: this.vehicleConfig.plateNumber,
          }),
        );
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data));
          if (msg.type === 'init') {
            this.myId = msg.id;
            if (typeof msg.room === 'string') this.roomCode = msg.room;
            this.playersOnline = msg.playersOnline || 1;
            this.botsOnline = typeof msg.botsOnline === 'number' ? msg.botsOnline : (msg.bots?.length || 0);
            this.instanceCapacity = msg.capacity || 120;
            // Apply staggered spawn slot so friends never overlap on join
            if (!this.hasAppliedSpawn && !this.playing && msg.spawn) {
              this.hasAppliedSpawn = true;
              this.pos.set(msg.spawn.x, msg.spawn.y, msg.spawn.z);
              this.heading = msg.spawn.heading;
              if (typeof msg.spawnS === 'number') {
                this.roadProgress = msg.spawnS;
                this.lastProgress = msg.spawnS;
              }
              this.playerCar.root.position.copy(this.pos);
              this.playerCar.root.rotation.y = this.heading;
            }
            this.syncRemoteEntities([
              ...(msg.players || []),
              ...(msg.bots || []),
              ...(msg.traffic || []),
            ]);
          } else if (msg.type === 'world:snapshot') {
            if (typeof msg.room === 'string') this.roomCode = msg.room;
            this.playersOnline = msg.playersOnline || 1;
            this.botsOnline = typeof msg.botsOnline === 'number' ? msg.botsOnline : (msg.bots?.length || 0);
            this.instanceCapacity = msg.capacity || 120;
            this.serverRace = msg.race || null;
            if (Array.isArray(msg.traffic) && msg.traffic.length > 0) {
              this.hasServerTraffic = true;
            }
            this.syncRemoteEntities([
              ...(msg.players || []),
              ...(msg.bots || []),
              ...(msg.traffic || []),
            ]);
          } else if (msg.type === 'race:grid' && msg.pose) {
            this.pos.set(msg.pose.x, msg.pose.y, msg.pose.z);
            this.heading = msg.pose.heading;
            if (!msg.keepSpeed) {
              this.speed = 0;
              this.steerAngle = 0;
              this.suspPitch = 0;
              this.suspRoll = 0;
            } else {
              this.speed = Math.max(this.speed, 95);
            }
            this.roadProgress = typeof msg.pose.s === 'number' ? msg.pose.s : findClosestRoad(this.pos.x, this.pos.z).s;
            this.lastProgress = this.roadProgress;
            this.playerCar.root.position.copy(this.pos);
            this.playerCar.root.rotation.set(0, this.heading, 0);
          } else if (msg.type === 'player:leave') {
            this.playersOnline = msg.playersOnline || 1;
            const entry = this.remoteCars.get(msg.id);
            if (entry) {
              this.scene.remove(entry.rig);
              this.remoteCars.delete(msg.id);
            }
          }
        } catch {
          // ignore malformed packet
        }
      };

      ws.onclose = () => {
        this.wsConnected = false;
        this.hasServerTraffic = false;
        if (!this.destroyed) {
          this.reconnectTimer = window.setTimeout(() => this.connectWebSocket(), 2500);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    } catch {
      this.wsConnected = false;
      this.hasServerTraffic = false;
    }
  }

  private disposeRemoteRig(rig: THREE.Group) {
    const sharedTex = new Set<THREE.Texture>([
      this.carbonTex,
      this.contactShadowTex,
      this.rotorTex,
    ]);
    rig.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of mats) {
          if (!mat) continue;
          const std = mat as THREE.MeshStandardMaterial;
          if (std.map && !sharedTex.has(std.map)) std.map.dispose();
          mat.dispose();
        }
      }
    });
  }

  private syncLocalTrafficFallback(dt: number) {
    if (this.hasServerTraffic) return;
    const states: RemoteVehicleState[] = [];
    for (const agent of this.localTraffic) {
      agent.s = (((agent.s + (agent.speedMps * dt * agent.direction) / TOTAL_ROAD_LENGTH) % 1) + 1) % 1;
      const sample = getRoadSample(agent.s);
      states.push({
        id: agent.id,
        name: '',
        x: sample.x + sample.nx * agent.laneOffset,
        y: sample.y,
        z: sample.z + sample.nz * agent.laneOffset,
        heading: Math.atan2(sample.tx * agent.direction, sample.tz * agent.direction),
        speed: agent.speedMps,
        steer: 0,
        braking: false,
        color: agent.color,
        finish: 'metallic',
        hasSpoiler: agent.bodyStyle === 'coupe',
        isTraffic: true,
        bodyStyle: agent.bodyStyle,
      });
    }
    this.syncRemoteEntities(states);
  }

  private syncRemoteEntities(list: RemoteVehicleState[]) {
    const activeIds = new Set<string>();
    for (const s of list) {
      if (s.id === this.myId) continue;
      activeIds.add(s.id);
      const existing = this.remoteCars.get(s.id);
      const colorKey = `${s.color}:${s.finish}:${s.hasSpoiler}`;
      if (existing) {
        existing.target = s;
        if (s.plateNumber) existing.updatePlate?.(s.plateNumber);
        if (existing.colorKey !== colorKey && !s.isTraffic) {
          existing.colorKey = colorKey;
          existing.rig.traverse((obj) => {
            const m = obj as THREE.Mesh;
            if (m.isMesh && m.material instanceof THREE.MeshPhysicalMaterial && m.material.clearcoat > 0.5) {
              m.material.color.set(s.color);
            }
          });
        }
      } else {
        let rig: THREE.Group;
        let updateAnimation: ((dt: number) => void) | undefined;
        let updatePlate: ((text: string) => void) | undefined;
        if (s.isTraffic) {
          const trafficStyle =
            s.bodyStyle === 'suv' || s.bodyStyle === 'coupe' ? s.bodyStyle : 'sedan';
          rig = buildTrafficCar(s.color, trafficStyle, this.contactShadowTex);
        } else {
          const built = buildHypercar(
            {
              ...DEFAULT_VEHICLE_CONFIG,
              archetype: s.archetype || 'bmw',
              paintColor: s.color,
              finish: s.finish,
              rimColor: s.isBot ? '#181b20' : '#4b5563',
              caliperColor: s.isBot ? '#dc2626' : '#f59e0b',
              hasSpoiler: s.hasSpoiler,
              spoilerStyle: s.hasSpoiler ? 'gt_wing' : 'none',
              tintLevel: 0.82,
              plateNumber: s.plateNumber || (s.isBot ? 'BOT 180' : 'KL 01 NX 1'),
            },
            {
              carbonTex: this.carbonTex,
              contactShadowTex: this.contactShadowTex,
              rotorTex: this.rotorTex,
              maxAniso: 4,
            },
            false,
            this.isSoftwareGl,
          );
          rig = built.root;
          updateAnimation = built.updateAnimation;
          updatePlate = (txt: string) => built.plateCanvas?.setText(txt);
        }
        rig.position.set(s.x, s.y, s.z);
        rig.rotation.y = s.heading;
        this.scene.add(rig);
        this.remoteCars.set(s.id, {
          rig,
          state: { ...s },
          target: { ...s },
          colorKey,
          updateAnimation,
          updatePlate,
        });
      }
    }

    for (const [id, entry] of this.remoteCars) {
      if (!activeIds.has(id)) {
        this.scene.remove(entry.rig);
        this.disposeRemoteRig(entry.rig);
        this.remoteCars.delete(id);
      }
    }
  }

  // --- Public API called by React UI ---

  setPlaying(active: boolean, callsign?: string) {
    this.playing = active;
    if (!active) {
      this.paused = false;
      this.onPauseChange?.(false);
    }
    if (callsign) {
      this.playerName = callsign.trim().slice(0, 16) || 'Pilot';
    }
    if (active) {
      this.audio.start();
      this.audio.setMuted(this.muted);
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(
          JSON.stringify({
            type: 'player:join',
            room: this.roomCode,
            name: this.playerName,
            color: this.vehicleConfig.paintColor,
            finish: this.vehicleConfig.finish,
            hasSpoiler: this.vehicleConfig.hasSpoiler,
            archetype: this.vehicleConfig.archetype,
            plateNumber: this.vehicleConfig.plateNumber,
          }),
        );
      }
    }
  }

  setPaused(paused: boolean) {
    if (!this.playing) return;
    this.paused = paused;
    if (paused) {
      this.handleWindowBlur();
      this.audio.setMuted(true);
    } else {
      this.audio.setMuted(this.muted);
      this.lastFrameMs = performance.now();
    }
    this.onPauseChange?.(paused);
  }

  togglePause() {
    this.setPaused(!this.paused);
  }

  exitToLobby() {
    this.handleWindowBlur();
    this.paused = false;
    this.onPauseChange?.(false);
    this.leaveRace();
    this.abortMission();
    this.setPlaying(false);
    this.audio.setMuted(this.muted);
    this.onExitToLobby?.();
  }

  startMission(missionId: string) {
    const mission = getMissionById(missionId);
    if (!mission) return;
    this.leaveRace();
    this.paused = false;
    this.onPauseChange?.(false);
    this.activeMission = mission;
    this.missionState = createActiveMissionState(mission, this.progress);

    // Position player smoothly at mission start line facing down the highway
    const startSample = getRoadSample(mission.startS);
    this.pos.set(startSample.x + startSample.nx * 3.1, startSample.y, startSample.z + startSample.nz * 3.1);
    this.heading = Math.atan2(startSample.tx, startSample.tz);
    this.speed = 0;
    this.lateralSpeed = 0;
    this.steerAngle = 0;
    this.airY = 0;
    this.climbVel = 0;
    this.lastDamage = this.damage;
    this.roadProgress = mission.startS;
    this.lastProgress = mission.startS;
    this.playerCar.root.position.copy(this.pos);
    this.playerCar.root.rotation.set(0, this.heading, 0);
    this.cameraMode = 'chase';
    this.onCameraModeChange?.('chase');
    this.syncMissionGate();
    this.audio.playCheckpointChime();
  }

  abortMission() {
    this.activeMission = null;
    this.missionState = createIdleMissionState(this.progress);
    this.world.setCheckpointGate(0, 0, 0, 0, false);
  }

  private syncMissionGate() {
    if (
      !this.activeMission ||
      this.missionState.phase !== 'active' ||
      this.missionState.nextCheckpointS === null
    ) {
      this.world.setCheckpointGate(0, 0, 0, 0, false);
      return;
    }
    const sample = getRoadSample(this.missionState.nextCheckpointS);
    this.world.setCheckpointGate(sample.x, sample.y, sample.z, Math.atan2(sample.tx, sample.tz), true);
  }

  playHorn() {
    this.audio.playHorn();
  }

  joinRoom(code: string) {
    const clean = code.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 14) || 'COAST-1';
    this.roomCode = clean;
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('room', clean);
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore history errors inside sandboxed iframes
    }
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: 'player:join',
          room: clean,
          name: this.playerName,
          color: this.vehicleConfig.paintColor,
          finish: this.vehicleConfig.finish,
          hasSpoiler: this.vehicleConfig.hasSpoiler,
          archetype: this.vehicleConfig.archetype,
          plateNumber: this.vehicleConfig.plateNumber,
        }),
      );
    } else {
      if (this.reconnectTimer !== null) clearTimeout(this.reconnectTimer);
      this.connectWebSocket();
    }
  }

  teleportToPlayer(id: string) {
    const entry = this.remoteCars.get(id);
    if (!entry) return;
    const h = entry.state.heading;
    this.pos.set(
      entry.rig.position.x - Math.sin(h) * 8.5,
      entry.rig.position.y,
      entry.rig.position.z - Math.cos(h) * 8.5,
    );
    this.heading = h;
    this.speed = 0;
    this.roadProgress = findClosestRoad(this.pos.x, this.pos.z).s;
  }

  getRoomCode() {
    return this.roomCode;
  }

  setCameraMode(mode: CameraMode) {
    this.cameraMode = mode;
    this.onCameraModeChange?.(mode);
  }

  focusPreview() {
    this.orbitAngle = 0.68;
  }

  startRobotRace() {
    // Leave any online player race first so modes never conflict
    if (this.serverRace && this.serverRace.racers.some((r) => r.id === this.myId)) {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'race:leave' }));
      }
    }
    const startS = this.roadProgress;
    const gridSample = getRoadSample(startS);
    // Put player on pole center-right lane facing straight down the highway
    this.pos.set(gridSample.x + gridSample.nx * 2.2, gridSample.y, gridSample.z + gridSample.nz * 2.2);
    this.heading = Math.atan2(gridSample.tx, gridSample.tz);
    this.speed = 0;
    this.steerAngle = 0;
    this.suspPitch = 0;
    this.suspRoll = 0;
    this.roadProgress = startS;
    this.lastProgress = startS;
    this.playerCar.root.position.copy(this.pos);
    this.playerCar.root.rotation.set(0, this.heading, 0);

    const botSpecs: Array<{
      id: string;
      name: string;
      color: string;
      archetype: VehicleConfig['archetype'];
      laneOffset: number;
      targetSpeedMps: number;
      phase: number;
    }> = [
      { id: 'bot-viper', name: 'BOT Viper', color: '#c81d2c', archetype: 'supercar', laneOffset: -2.2, targetSpeedMps: 45, phase: 0.3 },
      { id: 'bot-ghost', name: 'BOT Ghost', color: '#0d1015', archetype: 'bmw', laneOffset: 6.4, targetSpeedMps: 47, phase: 1.5 },
      { id: 'bot-drift', name: 'BOT Drift', color: '#ea580c', archetype: 'jdm', laneOffset: -6.4, targetSpeedMps: 43, phase: 2.4 },
      { id: 'bot-nova', name: 'BOT Nova', color: '#1652c4', archetype: 'hypercar', laneOffset: -2.2, targetSpeedMps: 49, phase: 3.6 },
    ];

    const bots: LocalRobotRacer[] = botSpecs.map((b, i) => ({
      id: b.id,
      name: b.name,
      color: b.color,
      archetype: b.archetype,
      laneOffset: b.laneOffset,
      startS: i === 3 ? ((startS - 9 / TOTAL_ROAD_LENGTH) % 1 + 1) % 1 : startS,
      distanceM: i === 3 ? -9 : 0,
      speedMps: 0,
      targetSpeedMps: b.targetSpeedMps,
      phase: b.phase,
      finished: false,
      finishTimeSec: null,
    }));

    const now = performance.now();
    this.robotRace = {
      phase: 'countdown',
      startS,
      countdownEndsAt: now + 3400,
      startedAt: now + 3400,
      playerPrevS: startS,
      playerDistanceM: 0,
      playerFinished: false,
      playerFinishTimeSec: null,
      bots,
    };
    this.cameraMode = 'chase';
  }

  joinPlayerRace() {
    this.robotRace = null;
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'race:join' }));
    }
  }

  startPlayerRace() {
    this.robotRace = null;
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'race:start' }));
    }
  }

  leaveRace() {
    this.robotRace = null;
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'race:leave' }));
    }
    this.raceState = { ...IDLE_RACE_STATE };
  }

  winRace(): boolean {
    if (this.robotRace && (this.robotRace.phase === 'countdown' || this.robotRace.phase === 'racing')) {
      const rr = this.robotRace;
      const now = performance.now();
      let winTime =
        rr.phase === 'racing' ? Math.max(0.1, Number(((now - rr.startedAt) / 1000).toFixed(2))) : 0.1;
      for (const b of rr.bots) {
        if (b.finished && b.finishTimeSec !== null) {
          winTime = Math.min(winTime, Math.max(0.01, Number((b.finishTimeSec - 0.01).toFixed(2))));
        }
      }
      rr.playerDistanceM = RACE_DISTANCE_M;
      rr.playerFinished = true;
      rr.playerFinishTimeSec = winTime;
      rr.phase = 'finished';

      // Move player car visually to the finish line on the coastal loop
      const finishS = ((rr.startS + RACE_DISTANCE_M / TOTAL_ROAD_LENGTH) % 1 + 1) % 1;
      const finishSample = getRoadSample(finishS);
      this.pos.set(finishSample.x + finishSample.nx * 2.2, finishSample.y, finishSample.z + finishSample.nz * 2.2);
      this.heading = Math.atan2(finishSample.tx, finishSample.tz);
      this.roadProgress = finishS;
      this.lastProgress = finishS;
      this.playerCar.root.position.copy(this.pos);
      this.playerCar.root.rotation.set(0, this.heading, 0);

      this.stepRobotRace(0.016, (now - this.clockStart) / 1000);
      return true;
    }

    if (
      !this.robotRace &&
      this.serverRace &&
      (this.serverRace.phase === 'countdown' || this.serverRace.phase === 'racing') &&
      this.serverRace.racers.some((r) => r.id === this.myId)
    ) {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'race:win' }));
      }
      return true;
    }

    return false;
  }

  setGooglePowerEnabled(enabled: boolean) {
    this.googlePowerEnabled = enabled;
    if (!enabled) this.googlePowerActive = false;
  }

  private isActiveRacing(): boolean {
    if (this.robotRace && this.robotRace.phase === 'racing') return true;
    if (
      !this.robotRace &&
      this.serverRace &&
      this.serverRace.phase === 'racing' &&
      this.serverRace.racers.some((r) => r.id === this.myId)
    ) {
      return true;
    }
    return false;
  }

  private isCountdownLocked(): boolean {
    if (this.robotRace && this.robotRace.phase === 'countdown') return true;
    if (
      !this.robotRace &&
      this.serverRace &&
      this.serverRace.phase === 'countdown' &&
      this.serverRace.racers.some((r) => r.id === this.myId)
    ) {
      return true;
    }
    return false;
  }

  private stepRobotRace(dt: number, elapsedSecNow: number) {
    const rr = this.robotRace;
    if (!rr) return;
    const now = performance.now();

    if (rr.phase === 'countdown') {
      if (now >= rr.countdownEndsAt) {
        rr.phase = 'racing';
        rr.startedAt = now;
      }
    } else if (rr.phase === 'racing') {
      if (!rr.playerFinished) {
        let ds = this.roadProgress - rr.playerPrevS;
        if (ds < -0.5) ds += 1;
        if (ds > 0.5) ds -= 1;
        rr.playerPrevS = this.roadProgress;
        rr.playerDistanceM = Math.max(0, rr.playerDistanceM + ds * TOTAL_ROAD_LENGTH);

        // Google account exclusive power: Hold P to surge 1000m ahead of last place!
        if (this.googlePowerActive && rr.bots.length > 0) {
          const lastPlaceM = Math.max(0, Math.min(...rr.bots.map((b) => b.distanceM)));
          const targetDist = Math.min(RACE_DISTANCE_M, Math.max(rr.playerDistanceM, lastPlaceM + 1000));
          if (targetDist > rr.playerDistanceM + 1) {
            rr.playerDistanceM = targetDist;
            const targetS = ((rr.startS + targetDist / TOTAL_ROAD_LENGTH) % 1 + 1) % 1;
            const sample = getRoadSample(targetS);
            this.pos.set(sample.x + sample.nx * 2.2, sample.y, sample.z + sample.nz * 2.2);
            this.heading = Math.atan2(sample.tx, sample.tz);
            this.speed = Math.max(this.speed, 95);
            this.roadProgress = targetS;
            this.lastProgress = targetS;
            rr.playerPrevS = targetS;
            this.playerCar.root.position.copy(this.pos);
            this.playerCar.root.rotation.set(0, this.heading, 0);
          }
        }

        if (rr.playerDistanceM >= RACE_DISTANCE_M) {
          rr.playerDistanceM = RACE_DISTANCE_M;
          rr.playerFinished = true;
          rr.playerFinishTimeSec = Number(((now - rr.startedAt) / 1000).toFixed(2));
        }
      }

      for (const bot of rr.bots) {
        if (!bot.finished) {
          const gap = rr.playerDistanceM - bot.distanceM;
          const rubberBand = Math.max(-4, Math.min(4, gap * 0.02));
          const wave = Math.sin(elapsedSecNow * 1.1 + bot.phase) * 2.5;
          const desired = Math.max(36, Math.min(BOT_MAX_SPEED_MPS, bot.targetSpeedMps + wave + rubberBand));
          bot.speedMps = THREE.MathUtils.damp(bot.speedMps, desired, 1.8, dt);
          bot.distanceM += bot.speedMps * dt;
          if (bot.distanceM >= RACE_DISTANCE_M) {
            bot.distanceM = RACE_DISTANCE_M;
            bot.finished = true;
            bot.finishTimeSec = Number(((now - rr.startedAt) / 1000).toFixed(2));
          }
        } else {
          bot.speedMps = THREE.MathUtils.damp(bot.speedMps, 22, 1.5, dt);
        }
      }

      if (rr.playerFinished) {
        rr.phase = 'finished';
      }
    }

    // Position the 3D bot car rigs directly along the race track
    for (const bot of rr.bots) {
      const entry = this.remoteCars.get(bot.id);
      if (!entry) continue;
      const sPos = ((rr.startS + Math.max(-12, bot.distanceM) / TOTAL_ROAD_LENGTH) % 1 + 1) % 1;
      const sample = getRoadSample(sPos);
      const weave = rr.phase === 'racing' ? Math.sin(elapsedSecNow * 0.8 + bot.phase) * 0.85 : 0;
      const offset = Math.max(-HALF_ROAD + 2.5, Math.min(HALF_ROAD - 2.5, bot.laneOffset + weave));
      const tx = sample.x + sample.nx * offset;
      const tz = sample.z + sample.nz * offset;
      const h = Math.atan2(sample.tx, sample.tz);
      entry.target = { ...entry.target, x: tx, y: sample.y, z: tz, heading: h, speed: bot.speedMps };
      entry.state = { ...entry.target };
      entry.rig.position.set(tx, sample.y, tz);
      entry.rig.rotation.y = h;
    }

    // Build sorted leaderboard
    const raw: Array<{
      id: string;
      name: string;
      color: string;
      isBot: boolean;
      isMe?: boolean;
      distanceM: number;
      speedKmh: number;
      finished: boolean;
      finishTimeSec: number | null;
    }> = [
      {
        id: this.myId || 'me',
        name: this.playerName,
        color: this.vehicleConfig.paintColor,
        isBot: false,
        isMe: true,
        distanceM: Math.max(0, rr.playerDistanceM),
        speedKmh: Math.round(Math.abs(this.speed) * 3.6),
        finished: rr.playerFinished,
        finishTimeSec: rr.playerFinishTimeSec,
      },
      ...rr.bots.map((b) => ({
        id: b.id,
        name: b.name,
        color: b.color,
        isBot: true,
        distanceM: Math.max(0, b.distanceM),
        speedKmh: Math.round(b.speedMps * 3.6),
        finished: b.finished,
        finishTimeSec: b.finishTimeSec,
      })),
    ];

    raw.sort((a, b) => {
      if (a.finished && b.finished) return (a.finishTimeSec ?? 9999) - (b.finishTimeSec ?? 9999);
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.distanceM - a.distanceM;
    });

    const racers: RaceRacer[] = raw.map((r, i) => ({
      ...r,
      progress: Math.max(0, Math.min(1, r.distanceM / RACE_DISTANCE_M)),
      distanceM: Math.round(r.distanceM),
      position: i + 1,
    }));
    const me = racers.find((r) => r.isMe);
    const winner = racers.find((r) => r.finished);

    this.raceState = {
      mode: 'robots',
      phase: rr.phase,
      raceDistanceM: RACE_DISTANCE_M,
      countdownSec:
        rr.phase === 'countdown' ? Math.max(0, Number(((rr.countdownEndsAt - now) / 1000).toFixed(1))) : 0,
      elapsedSec:
        rr.phase === 'racing' || rr.phase === 'finished'
          ? Math.max(0, Number(((now - rr.startedAt) / 1000).toFixed(1)))
          : 0,
      myPosition: me?.position ?? 1,
      totalRacers: racers.length,
      racers,
      winnerName: winner?.name ?? null,
      hostId: null,
      joined: true,
    };
  }

  private getCurrentRaceState(): RaceState {
    if (this.robotRace) return this.raceState;
    if (this.serverRace) {
      const joined = this.serverRace.racers.some((r) => r.id === this.myId);
      const racers = this.serverRace.racers.map((r) => ({
        ...r,
        isMe: r.id === this.myId,
      }));
      const me = racers.find((r) => r.isMe);
      return {
        ...this.serverRace,
        racers,
        myPosition: me?.position ?? 1,
        joined,
      };
    }
    return { ...IDLE_RACE_STATE };
  }

  setEnvironment(env: EnvironmentSettings) {
    const seasonChanged = env.season !== this.env.season;
    this.env = { ...env };
    if (seasonChanged) {
      this.world.updateSeason(env.season);
    }
  }

  setVehicleConfig(cfg: VehicleConfig) {
    const prev = this.vehicleConfig;
    const needsRebuild =
      prev.archetype !== cfg.archetype ||
      prev.spoilerStyle !== cfg.spoilerStyle ||
      prev.widebody !== cfg.widebody ||
      prev.carbonHood !== cfg.carbonHood ||
      prev.carbonRoof !== cfg.carbonRoof ||
      prev.frontSplitter !== cfg.frontSplitter ||
      prev.canards !== cfg.canards ||
      prev.sideSkirts !== cfg.sideSkirts ||
      prev.rearDiffuser !== cfg.rearDiffuser ||
      prev.exhaustStyle !== cfg.exhaustStyle ||
      prev.hoodStyle !== cfg.hoodStyle ||
      prev.roofScoop !== cfg.roofScoop ||
      prev.racingStripes !== cfg.racingStripes ||
      prev.stripeColor !== cfg.stripeColor ||
      prev.underglowColor !== cfg.underglowColor ||
      prev.headlightColor !== cfg.headlightColor ||
      prev.rideHeightOffset !== cfg.rideHeightOffset ||
      prev.wheelScale !== cfg.wheelScale ||
      prev.tintLevel !== cfg.tintLevel ||
      prev.hasBooster !== cfg.hasBooster;

    this.vehicleConfig = { ...cfg };
    if (!cfg.hasBooster) {
      this.boosterActive = false;
    }

    if (needsRebuild && !this.destroyed && !this.contextLost) {
      const oldCar = this.playerCar;
      this.scene.remove(oldCar.root);
      oldCar.dispose();

      const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
      this.playerCar = buildHypercar(
        this.vehicleConfig,
        {
          carbonTex: this.carbonTex,
          contactShadowTex: this.contactShadowTex,
          rotorTex: this.rotorTex,
          maxAniso,
        },
        true,
        this.isSoftwareGl,
      );
      this.playerCar.root.position.copy(this.pos);
      this.playerCar.root.rotation.set(0, this.heading, 0);
      this.playerCar.setDamage(this.damage);
      this.scene.add(this.playerCar.root);
    } else {
      this.playerCar.applyConfig(cfg);
      this.playerCar.setDamage(this.damage);
    }
    this.syncPaintEnvIntensity();
  }

  private syncPaintEnvIntensity() {
    const p = getPresetParams(this.graphics.preset, this.graphics.profile, this.graphics.targetResolution);
    if (this.vehicleConfig.finish === 'matte') {
      this.playerCar.paintMaterial.envMapIntensity = Math.min(0.85, p.envIntensity * 0.72);
    } else if (this.vehicleConfig.finish === 'chrome') {
      this.playerCar.paintMaterial.envMapIntensity = Math.max(1.45, p.envIntensity * 1.15);
    } else {
      this.playerCar.paintMaterial.envMapIntensity = p.envIntensity;
    }
  }

  repairVehicle() {
    this.damage = 0;
    this.playerCar.setDamage(0);
  }

  resetCarOnRoad() {
    const sample = getRoadSample(this.roadProgress);
    this.pos.set(sample.x + sample.nx * 3.1, sample.y, sample.z + sample.nz * 3.1);
    this.heading = Math.atan2(sample.tx, sample.tz);
    this.speed = 0;
    this.lateralSpeed = 0;
    this.steerAngle = 0;
    this.suspPitch = 0;
    this.suspRoll = 0;
    this.airY = 0;
    this.climbVel = 0;
    this.wallScraping = false;
    this.impactCooldown = 0;
  }

  applyGraphics(settings: GraphicsSettings) {
    this.graphics = { ...settings };
    if (this.destroyed || this.contextLost) return;
    const p = getPresetParams(settings.preset, settings.profile, settings.targetResolution);

    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, p.pixelRatioCap));
    this.renderer.toneMappingExposure = p.exposure;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && p.enableShadows;
    this.sunLight.castShadow = !this.isSoftwareGl && p.enableShadows;
    this.world.setRainCount(p.rainCount);

    if (!this.isSoftwareGl && p.enableShadows && this.sunLight.shadow.mapSize.x !== p.shadowMapSize) {
      this.sunLight.shadow.mapSize.set(p.shadowMapSize, p.shadowMapSize);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }

    if (this.bloomPass) {
      this.bloomPass.enabled = p.enableBloom;
      this.bloomPass.strength = p.bloomStrength;
    }

    // Keep far plane safely beyond the sky dome on Low/Medium/High presets too
    this.camera.far = Math.max(2800, p.drawDistance + 600);
    this.camera.updateProjectionMatrix();
    this.syncPaintEnvIntensity();
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    this.audio.setMuted(muted);
  }

  setMobileInput(partial: Partial<MobileInputState>) {
    Object.assign(this.mobileInput, partial);
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || gl.isContextLost() || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    gl.flush();
    const poll = () => {
      if (this.destroyed || this.contextLost || gl.isContextLost()) return;
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.destroyed || this.contextLost) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameMs) / 1000));
    this.lastFrameMs = now;
    const elapsed = (now - this.clockStart) / 1000;

    // FPS tracking
    this.fpsAccum += dt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.4) {
      this.fpsCurrent = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    // Step auto day/night progression
    if (!this.paused && this.env.autoTime) {
      this.env.timeOfDay = (this.env.timeOfDay + dt * 0.25) % 24;
    }

    // Advance offline fallback traffic whenever server traffic hasn't arrived
    if (!this.paused && !this.hasServerTraffic) {
      this.syncLocalTrafficFallback(dt);
    }

    // Update vehicle physics (freeze simulation cleanly while paused)
    const phys = this.paused
      ? {
          throttle: 0,
          braking: false,
          slip: 0,
          biome: getRoadSample(this.roadProgress).biome,
          inTunnel: getRoadSample(this.roadProgress).inTunnel,
          driftPointsDelta: 0,
        }
      : this.stepPhysics(dt, elapsed);

    if (!this.paused) {
      // Animate player vehicle special parts (helicopter rotors, plane propeller)
      this.playerCar.updateAnimation?.(dt);

      // Step local Robot Race (overrides those 4 bots during active race)
      this.stepRobotRace(dt, elapsed);

      // Step open-world missions
      if (this.activeMission && this.missionState.phase === 'active') {
        const damageDelta = Math.max(0, this.damage - this.lastDamage);
        this.lastDamage = this.damage;
        const mRes = stepMissionState(this.missionState, this.activeMission, {
          dt,
          playerX: this.pos.x,
          playerZ: this.pos.z,
          roadProgress: this.roadProgress,
          speedKmh: Math.abs(this.speed) * 3.6,
          driftPointsDelta: phys.driftPointsDelta,
          damageDelta,
        });
        this.missionState = mRes.state;
        if (mRes.checkpointCleared) {
          this.audio.playCheckpointChime();
          this.syncMissionGate();
        }
        if (mRes.completedNow) {
          this.progress = {
            credits: this.progress.credits + mRes.earnedCredits,
            completedIds: mRes.state.completedIds,
            bestTimes: mRes.state.bestTimes,
          };
          saveProgress(this.progress);
          this.audio.playMissionFanfare();
          this.syncMissionGate();
        } else if (mRes.failedNow) {
          this.syncMissionGate();
        }
      }

      // Update interpolated remote multiplayer players + traffic
      this.stepRemoteVehicles(dt);

      // Update pooled drift smoke & spark particles
      this.stepParticles(dt);

      // Decay impact camera trauma
      this.camTrauma = Math.max(0, this.camTrauma - dt * 1.9);
    }

    // Dynamic lighting, weather, seasons, lightning & tunnel ambience
    this.stepAtmosphere(dt, elapsed, phys.inTunnel);

    // Camera choreography
    this.stepCamera(dt, elapsed);

    // Update Web Audio synthesis
    const rainIntensity = this.env.weather === 'storm' ? 1.0 : this.env.weather === 'rain' ? 0.72 : 0;
    this.audio.update({
      rpm: this.rpm,
      throttle: phys.throttle,
      speedKmh: Math.abs(this.speed) * 3.6,
      slip: phys.slip,
      rainIntensity,
      inTunnel: phys.inTunnel,
      active: this.playing && !this.paused,
    });

    // Send local player update to authoritative multiplayer server (15 Hz)
    if (this.wsConnected && this.ws?.readyState === WebSocket.OPEN && now - this.lastNetSend > 66) {
      this.lastNetSend = now;
      this.ws.send(
        JSON.stringify({
          type: 'player:update',
          x: Number(this.pos.x.toFixed(2)),
          y: Number(this.pos.y.toFixed(2)),
          z: Number(this.pos.z.toFixed(2)),
          heading: Number(this.heading.toFixed(3)),
          speed: Number(this.speed.toFixed(2)),
          steer: Number(this.steerAngle.toFixed(2)),
          braking: phys.braking,
          name: this.playerName,
          color: this.vehicleConfig.paintColor,
          finish: this.vehicleConfig.finish,
          hasSpoiler: this.vehicleConfig.hasSpoiler,
          archetype: this.vehicleConfig.archetype,
          plateNumber: this.vehicleConfig.plateNumber,
        }),
      );
    }

    // Trigger server-synced Google Power (+1000m ahead of last place) while holding P
    if (
      this.googlePowerActive &&
      !this.robotRace &&
      this.serverRace?.phase === 'racing' &&
      this.wsConnected &&
      this.ws?.readyState === WebSocket.OPEN &&
      now - this.lastGooglePowerSend > 180
    ) {
      this.lastGooglePowerSend = now;
      this.ws.send(JSON.stringify({ type: 'race:google-power' }));
    }

    // Render frame
    if (this.composer && !this.isSoftwareGl && this.bloomPass?.enabled) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    // Push telemetry snapshot to React HUD at ~15 Hz
    if (now - this.lastHudPush > 66) {
      this.lastHudPush = now;
      this.emitTelemetry(phys.biome, phys.inTunnel, now);
    }

    if (this.isSoftwareGl) this.afterDraw(this.tick);
    else this.frameId = requestAnimationFrame(this.tick);
  };

  private spawnFxParticle(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number) {
    const idx = this.fxCursor;
    this.fxCursor = (this.fxCursor + 1) % this.fxMax;
    this.fxPositions[idx * 3] = x;
    this.fxPositions[idx * 3 + 1] = y;
    this.fxPositions[idx * 3 + 2] = z;
    this.fxVel[idx * 3] = vx;
    this.fxVel[idx * 3 + 1] = vy;
    this.fxVel[idx * 3 + 2] = vz;
    this.fxLife[idx] = life;
  }

  private stepParticles(dt: number) {
    let any = false;
    for (let i = 0; i < this.fxMax; i++) {
      if (this.fxLife[i] <= 0) {
        this.fxPositions[i * 3 + 1] = -999;
        continue;
      }
      any = true;
      this.fxLife[i] -= dt;
      this.fxPositions[i * 3] += this.fxVel[i * 3] * dt;
      this.fxPositions[i * 3 + 1] += this.fxVel[i * 3 + 1] * dt;
      this.fxPositions[i * 3 + 2] += this.fxVel[i * 3 + 2] * dt;
      this.fxVel[i * 3 + 1] += 1.2 * dt; // smoke gently rises
    }
    if (any) {
      this.fxGeo.attributes.position.needsUpdate = true;
    }
  }

  private stepPhysics(dt: number, elapsed: number) {
    const throttleKey =
      this.playing && (this.keys.has('w') || this.keys.has('arrowup') || this.mobileInput.throttle);
    const brakeKey =
      this.playing && (this.keys.has('s') || this.keys.has('arrowdown') || this.mobileInput.brake);
    const leftKey =
      this.playing && (this.keys.has('a') || this.keys.has('arrowleft') || this.mobileInput.left);
    const rightKey =
      this.playing && (this.keys.has('d') || this.keys.has('arrowright') || this.mobileInput.right);
    const handbrake = this.playing && (this.keys.has(' ') || this.mobileInput.handbrake);
    const boostKey =
      this.playing &&
      this.vehicleConfig.hasBooster &&
      (this.keys.has('b') || this.mobileInput.boost);
    this.boosterActive = boostKey;

    const powerHeld =
      this.playing &&
      this.googlePowerEnabled &&
      this.isActiveRacing() &&
      (this.keys.has('p') || this.mobileInput.googlePower);
    this.googlePowerActive = powerHeld;

    // Unlimited booster (always 100%, activates strictly while holding B / Boost)
    this.nitro = 100;

    if (this.impactCooldown > 0) {
      this.impactCooldown = Math.max(0, this.impactCooldown - dt);
    }

    const arch = this.vehicleConfig.archetype;
    const profile = getHandlingProfile(arch);

    // Pure decoupled vehicle kinematics (archetype profiles + lateral drift slip)
    const kin = stepVehicleKinematics({
      dt,
      archetype: arch,
      weather: this.env.weather,
      season: this.env.season,
      speed: this.speed,
      lateralSpeed: this.lateralSpeed,
      heading: this.heading,
      steerAngle: this.steerAngle,
      throttleKey,
      brakeKey,
      leftKey,
      rightKey,
      handbrake,
      boostKey,
      controlsActive: this.playing,
      countdownLocked: this.isCountdownLocked(),
    });

    this.speed = kin.speed;
    this.lateralSpeed = kin.lateralSpeed;
    this.heading = kin.heading;
    this.steerAngle = kin.steerAngle;
    this.isDrifting = kin.isDrifting;

    // Drift combo scoring & tire smoke puffs
    if (kin.isDrifting && this.airY < 1.2) {
      this.driftActiveTimer = 1.6;
      this.driftCombo = Math.min(5, 1 + Math.floor(this.driftScore / 400));
      this.driftScore = Math.round(this.driftScore + kin.driftPointsDelta);
      const backX = this.pos.x - Math.sin(this.heading) * 1.9;
      const backZ = this.pos.z - Math.cos(this.heading) * 1.9;
      this.spawnFxParticle(
        backX + (Math.random() - 0.5) * 1.4,
        this.pos.y + 0.28,
        backZ + (Math.random() - 0.5) * 1.4,
        (Math.random() - 0.5) * 2.2,
        1.1 + Math.random() * 1.2,
        (Math.random() - 0.5) * 2.2,
        0.48,
      );
    } else if (this.driftActiveTimer > 0) {
      this.driftActiveTimer = Math.max(0, this.driftActiveTimer - dt);
      if (this.driftActiveTimer === 0) {
        this.driftCombo = 1;
        this.driftScore = 0;
      }
    }

    this.playerCar.setBooster(boostKey, elapsed);

    // Integrate horizontal motion (forward + lateral drift slip)
    this.pos.x += kin.worldDx;
    this.pos.z += kin.worldDz;

    // Project onto continuous coastal highway loop & enforce guardrail bounds
    const closest = findClosestRoad(this.pos.x, this.pos.z, this.roadProgress);
    const prevS = this.lastProgress;
    this.roadProgress = closest.s;
    this.lastProgress = closest.s;

    // Lap counter crossing start/finish gantry (s = 0)
    if (this.playing && prevS > 0.88 && closest.s < 0.12) {
      const lapSec = (performance.now() - this.lapStartMs) / 1000;
      if (lapSec > 18) {
        if (this.bestLapSec === null || lapSec < this.bestLapSec) {
          this.bestLapSec = lapSec;
        }
        this.lap++;
        this.lapStartMs = performance.now();
      }
    }

    // Universal flight controls for ALL vehicles: Shift to rise, Ctrl to descend
    const maxAirY = closest.sample.inTunnel ? Math.max(2.0, TUNNEL_HEIGHT - 2.6) : 120;
    if (this.playing && !this.isCountdownLocked()) {
      const ascendKey = this.keys.has('shift') || this.mobileInput.flyUp;
      const descendKey = this.keys.has('control') || this.mobileInput.flyDown;
      let targetClimb = 0;
      if (ascendKey) targetClimb = profile.climbRate;
      else if (descendKey) targetClimb = -profile.climbRate;
      else if (profile.autoTakeoffSpeedMps > 0 && this.speed > profile.autoTakeoffSpeedMps && this.airY < 14) {
        targetClimb = arch === 'jet' ? 10.0 : 7.5;
      }
      this.climbVel = THREE.MathUtils.damp(this.climbVel, targetClimb, 5.5, dt);
      this.airY = Math.max(0, Math.min(maxAirY, this.airY + this.climbVel * dt));
    } else if (!this.playing) {
      this.airY = 0;
      this.climbVel = 0;
    }

    // Guardrail collision & smooth glide (bypassed when flying above 4m!)
    const maxOffset = HALF_ROAD - Math.max(1.2, profile.collisionRadius * 0.6);
    if (this.airY <= 4 && Math.abs(closest.signedOffset) > maxOffset) {
      const sign = Math.sign(closest.signedOffset);
      this.pos.x = closest.sample.x + closest.sample.nx * sign * (maxOffset - 0.1);
      this.pos.z = closest.sample.z + closest.sample.nz * sign * (maxOffset - 0.1);
      this.lateralSpeed *= 0.2;

      const roadYaw = Math.atan2(closest.sample.tx, closest.sample.tz);
      let diff = roadYaw - this.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;

      const impactSpeed = Math.abs(this.speed);
      const hitAngleSin = Math.abs(Math.sin(diff));
      if (!this.wallScraping) {
        this.wallScraping = true;
        if (impactSpeed > 14 && this.impactCooldown <= 0) {
          const severity = boostKey ? Math.min(0.14, hitAngleSin * 0.22) : Math.min(0.28, hitAngleSin * 0.4);
          this.damage = Math.min(100, this.damage + impactSpeed * (0.04 + severity * 0.35));
          this.playerCar.setDamage(this.damage);
          const strength = Math.min(1, (impactSpeed / 55) * (0.4 + hitAngleSin * 0.6));
          this.audio.playImpact(strength);
          this.camTrauma = Math.min(1, this.camTrauma + strength * 0.65);
          this.speed *= 1 - severity;
          this.impactCooldown = 0.25;
        }
      } else {
        this.speed *= Math.pow(boostKey ? 0.92 : 0.78, dt);
      }

      if (Math.abs(diff) < Math.PI * 0.75) {
        this.heading += diff * Math.min(1, dt * (boostKey ? 10 : 7));
      }
    } else {
      this.wallScraping = false;
    }

    // Vehicle-to-vehicle bump collision against traffic/players (scaled by archetype radius)
    if (this.playing && this.airY <= 4) {
      const hitDist = profile.collisionRadius + 1.2;
      const hitDistSq = hitDist * hitDist;
      for (const entry of this.remoteCars.values()) {
        if (Math.abs(this.pos.y - entry.rig.position.y) > 3.2) continue;
        const dx = this.pos.x - entry.rig.position.x;
        const dz = this.pos.z - entry.rig.position.z;
        const distSq = dx * dx + dz * dz;
        if (distSq < hitDistSq && distSq > 0.01) {
          const dist = Math.sqrt(distSq);
          const push = (hitDist - dist) * 0.72;
          this.pos.x += (dx / dist) * push;
          this.pos.z += (dz / dist) * push;
          const relSpeed = Math.abs(this.speed - entry.state.speed);
          if (relSpeed > 6 && this.impactCooldown <= 0) {
            this.damage = Math.min(100, this.damage + relSpeed * (boostKey ? 0.12 : 0.26));
            this.playerCar.setDamage(this.damage);
            const strength = Math.min(1, relSpeed / 40);
            this.audio.playImpact(strength);
            this.camTrauma = Math.min(1, this.camTrauma + strength * 0.72);
            this.speed *= boostKey ? 0.92 : 0.8;
            this.impactCooldown = 0.28;
          }
        }
      }
    }

    // Snap elevation flush to road surface (plus flight altitude for ANY vehicle)
    const targetGroundY = this.airY > 4 ? Math.max(0, closest.sample.y) : closest.sample.y;
    this.pos.y = THREE.MathUtils.damp(this.pos.y, targetGroundY + this.airY, 14, dt);

    // 6-speed automatic transmission & RPM calculation
    const speedKmh = Math.abs(this.speed) * 3.6;
    if (this.speed < -0.5) {
      this.gear = -1;
      this.rpm = 1400 + (speedKmh / 65) * 6500;
    } else if (speedKmh < 2) {
      this.gear = 0;
      this.rpm = 920 + Math.sin(elapsed * 11) * 35;
    } else {
      let g = 1;
      while (g < 6 && speedKmh > GEAR_MAX_SPEED[g] * 0.92) g++;
      this.gear = g;
      const gMin = g === 1 ? 0 : GEAR_MAX_SPEED[g - 1] * 0.56;
      const gMax = GEAR_MAX_SPEED[g];
      const frac = Math.max(0, Math.min(1, (speedKmh - gMin) / Math.max(10, gMax - gMin)));
      this.rpm = THREE.MathUtils.damp(
        this.rpm,
        2200 + frac * 6000 * (throttleKey ? 1 : 0.82),
        12,
        dt,
      );
    }

    // Suspension pitch/roll weight transfer + motorcycle lean + universal flight bank
    let targetPitch = -kin.accel * 0.0022 - (this.airY > 2 ? 0 : closest.sample.ty * 0.9);
    let targetRoll = -this.steerAngle * Math.min(1, Math.abs(this.speed) / 28) * 0.065;
    if (this.airY > 1) {
      targetPitch = -this.climbVel * 0.015 + (arch === 'helicopter' ? this.speed * 0.003 : 0);
      targetRoll = -this.steerAngle * Math.min(1, Math.max(0.35, Math.abs(this.speed) / 24)) * (profile.isAircraft ? 0.38 : 0.24);
    } else if (profile.isTwoWheeler) {
      targetRoll = -this.steerAngle * Math.min(1, Math.abs(this.speed) / 14) * 0.36;
    }
    this.suspPitch = THREE.MathUtils.damp(this.suspPitch, targetPitch, 8, dt);
    this.suspRoll = THREE.MathUtils.damp(this.suspRoll, targetRoll, 9, dt);

    // Apply transforms to hero vehicle & articulating wheels
    this.playerCar.root.position.copy(this.pos);
    this.playerCar.root.rotation.set(0, this.heading, 0);
    this.playerCar.bodyGroup.rotation.set(this.suspPitch, 0, this.suspRoll);
    this.playerCar.bodyGroup.position.y =
      this.playerCar.baseBodyY + Math.sin(elapsed * 18) * Math.min(0.012, speedKmh * 0.00005);

    this.wheelSpin += (this.speed / 0.37) * dt;
    const wheelCount = this.playerCar.wheels.length;
    this.playerCar.wheels.forEach((w, idx) => {
      const isFrontSteer =
        arch !== 'train' &&
        arch !== 'tank' &&
        (wheelCount === 4 ? idx < 2 : wheelCount >= 2 && wheelCount <= 3 ? idx === 0 : false);
      if (isFrontSteer) {
        w.pivot.rotation.y = this.steerAngle * 0.44;
      }
      w.spin.rotation.x = this.wheelSpin;
      w.pivot.position.y = w.baseY + Math.sin(elapsed * 22 + idx * 1.4) * Math.min(0.015, speedKmh * 0.00006);
    });

    if (this.playerCar.steeringWheel) {
      this.playerCar.steeringWheel.rotation.z = this.steerAngle * 1.45;
    }

    const gearStr = this.gear === -1 ? 'R' : this.gear === 0 ? 'N' : String(this.gear);
    this.playerCar.dashCanvas?.update(speedKmh, this.rpm, gearStr, this.nitro, this.damage);
    this.playerCar.setBraking(kin.braking);

    return {
      throttle: kin.throttle,
      braking: kin.braking,
      slip: kin.slip,
      biome: closest.sample.biome,
      inTunnel: closest.sample.inTunnel,
      driftPointsDelta: kin.driftPointsDelta,
    };
  }

  private stepRemoteVehicles(dt: number) {
    const t = Math.min(1, dt * 11);
    const activeBotIds =
      this.robotRace ? new Set(this.robotRace.bots.map((b) => b.id)) : null;
    for (const [id, entry] of this.remoteCars) {
      if (activeBotIds?.has(id)) continue;
      const cur = entry.state;
      const tgt = entry.target;
      cur.x = THREE.MathUtils.lerp(cur.x, tgt.x, t);
      cur.y = THREE.MathUtils.lerp(cur.y, tgt.y, t);
      cur.z = THREE.MathUtils.lerp(cur.z, tgt.z, t);

      let diff = tgt.heading - cur.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      cur.heading += diff * t;
      cur.speed = tgt.speed;

      entry.rig.position.set(cur.x, cur.y, cur.z);
      entry.rig.rotation.y = cur.heading;
      entry.updateAnimation?.(dt);
    }
  }

  private stepAtmosphere(dt: number, elapsed: number, inTunnel: boolean) {
    const tod = this.env.timeOfDay; // 0..24
    const sunAngle = ((tod - 6) / 24) * Math.PI * 2; // 0 at 6am, PI/2 at noon, PI at 6pm
    const elev = Math.sin(sunAngle);
    const horiz = Math.cos(sunAngle);
    _sunDir.set(horiz * 0.85, Math.max(-0.4, elev), 0.42).normalize();

    const dayFactor = Math.max(0, Math.min(1, (elev + 0.14) / 0.55));
    const sunsetFactor = Math.exp(-Math.pow(elev / 0.24, 2));
    const nightFactor = 1 - dayFactor;

    const overcast =
      this.env.weather === 'storm'
        ? 0.92
        : this.env.weather === 'rain'
          ? 0.72
          : this.env.weather === 'overcast'
            ? 0.52
            : 0;
    const rainIntensity =
      this.env.weather === 'storm' ? 1.0 : this.env.weather === 'rain' ? 0.68 : 0;

    // Thunderstorm lightning flashes
    if (this.env.weather === 'storm') {
      if (elapsed > this.nextThunderAt) {
        this.lightning = 1.0;
        this.nextThunderAt = elapsed + 6 + Math.random() * 9;
        this.audio.playThunder();
      }
      this.lightning = Math.max(0, this.lightning - dt * 3.8);
    } else {
      this.lightning = 0;
    }

    // Dynamic sky palette interpolation (Golden hour / crisp noon / starry coastal night)
    _zenithCol.set('#1f5698').lerp(new THREE.Color('#060c18'), nightFactor);
    _zenithCol.lerp(new THREE.Color('#354050'), overcast * 0.65);

    _horizonCol.set('#c4daee').lerp(new THREE.Color('#e88b55'), sunsetFactor * 0.68 * (1 - overcast));
    _horizonCol.lerp(new THREE.Color('#0c1424'), nightFactor);
    _horizonCol.lerp(new THREE.Color('#4f5b69'), overcast * 0.72);

    _sunCol.set('#fff3db').lerp(new THREE.Color('#ff9d5c'), sunsetFactor * 0.75);

    // Move key light smoothly around player for tight high-res shadow frustum
    this.sunLight.position.set(
      this.pos.x + _sunDir.x * 160,
      this.pos.y + Math.max(25, _sunDir.y * 160),
      this.pos.z + _sunDir.z * 160,
    );
    this.sunLight.target.position.copy(this.pos);
    this.sunLight.color.copy(_sunCol);
    const sunMult = inTunnel ? 0.14 : (1 - overcast * 0.58) * (0.25 + dayFactor * 2.3);
    this.sunLight.intensity = sunMult + this.lightning * 3.2;

    this.hemiLight.color.copy(_horizonCol).lerp(new THREE.Color('#b6d4f4'), dayFactor * 0.45);
    this.hemiLight.groundColor.set(inTunnel ? '#25282e' : '#3a3934');
    this.hemiLight.intensity = inTunnel ? 0.45 : 0.42 + dayFactor * 0.62 + this.lightning * 0.9;

    // Headlights auto-activate at dusk, night, storm, or inside the Harbor Tunnel
    const headLightPower = Math.max(nightFactor, rainIntensity * 0.65, inTunnel ? 1.0 : 0);
    this.playerCar.setHeadlights(headLightPower);

    // Fog & background match horizon seamlessly (denser inside rain/storm/tunnel)
    _fogCol.copy(_horizonCol);
    if (inTunnel) _fogCol.set('#14171d');
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(_fogCol);
    }
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(_fogCol);
      const baseDens = inTunnel ? 0.0022 : 0.00052 + overcast * 0.00072 + rainIntensity * 0.00055;
      this.scene.fog.density =
        baseDens * getPresetParams(this.graphics.preset, this.graphics.profile, this.graphics.targetResolution).fogDensityScale;
    }

    this.world.updateAtmosphere({
      time: elapsed,
      timeOfDay: tod,
      rainIntensity,
      overcast,
      lightning: this.lightning,
      sunDir: _sunDir,
      skyZenith: _zenithCol,
      skyHorizon: _horizonCol,
      sunColor: _sunCol,
      camPos: this.camera.position,
      nightFactor,
    });
  }

  private stepCamera(dt: number, elapsed: number) {
    const speedKmh = Math.abs(this.speed) * 3.6;

    // Dynamic FOV widening for visceral speed sensation
    const targetFov = this.cameraMode === 'cockpit' ? 72 : 60 + Math.min(18, speedKmh * 0.055);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
    this.camera.updateProjectionMatrix();

    // Camera distances scaled to match huge (train/bus/plane) or compact (bike/cycle) vehicles
    const arch = this.vehicleConfig.archetype;
    const camOrbitDist =
      arch === 'train' ? 16.5 :
      arch === 'jet' ? 13.5 :
      arch === 'bus' ? 10.6 :
      arch === 'plane' || arch === 'helicopter' ? 10.8 :
      arch === 'boat' ? 8.6 :
      arch === 'tractor' || arch === 'tank' ? 7.8 :
      arch === 'bike' || arch === 'cycle' ? 4.6 :
      this.playing ? 7.8 : 6.4;
    const camOrbitH =
      arch === 'train' ? 5.2 :
      arch === 'jet' ? 4.2 :
      arch === 'bus' ? 3.8 :
      arch === 'plane' || arch === 'helicopter' ? 3.6 :
      arch === 'boat' ? 2.8 :
      arch === 'tractor' || arch === 'tank' ? 2.7 :
      arch === 'bike' || arch === 'cycle' ? 1.65 :
      this.playing ? 2.5 : 1.95;
    const camLookY =
      arch === 'train' ? 2.0 :
      arch === 'jet' ? 1.55 :
      arch === 'bus' ? 1.8 :
      arch === 'plane' || arch === 'helicopter' ? 1.4 :
      arch === 'bike' || arch === 'cycle' ? 0.95 :
      1.18;

    if (!this.playing || this.cameraMode === 'orbit') {
      if (!this.isDraggingOrbit) {
        this.orbitAngle += dt * (this.playing ? 0.22 : 0.14);
      }
      const dist = this.playing ? camOrbitDist : camOrbitDist * 1.1;
      const height = this.playing ? camOrbitH : camOrbitH * 1.08;
      const ang = this.heading + this.orbitAngle;
      _camDesired.set(
        this.pos.x + Math.sin(ang) * dist,
        this.pos.y + height + Math.sin(elapsed * 0.6) * 0.08,
        this.pos.z + Math.cos(ang) * dist,
      );
      if (!this.playing) {
        // Frame the hero vehicle slightly upper-right so it sits cleanly above the lobby search form
        const rx = Math.cos(ang);
        const rz = -Math.sin(ang);
        _lookDesired.set(
          this.pos.x - rx * 1.35,
          this.pos.y + camLookY * 0.42,
          this.pos.z - rz * 1.35,
        );
      } else {
        _lookDesired.set(this.pos.x, this.pos.y + camLookY * 0.85, this.pos.z);
      }
    } else if (this.cameraMode === 'cockpit') {
      // Exact driver eye position inside the sculpted cabin behind steering wheel
      const sinH = Math.sin(this.heading);
      const cosH = Math.cos(this.heading);
      const rightX = cosH;
      const rightZ = -sinH;
      const eyeH = arch === 'bus' ? 2.15 : arch === 'train' ? 2.3 : arch === 'tractor' ? 2.0 : 1.07;
      _camDesired.set(
        this.pos.x - rightX * (arch === 'bike' || arch === 'cycle' ? 0 : 0.36) - sinH * 0.28,
        this.pos.y + eyeH + this.playerCar.bodyGroup.position.y,
        this.pos.z - rightZ * (arch === 'bike' || arch === 'cycle' ? 0 : 0.36) - cosH * 0.28,
      );
      _lookDesired.set(
        this.pos.x + sinH * 36 - rightX * 0.36,
        this.pos.y + eyeH - 0.12 - this.suspPitch * 12,
        this.pos.z + cosH * 36 - rightZ * 0.36,
      );
      this.camera.position.copy(_camDesired);
      this.camera.lookAt(_lookDesired);
      return;
    } else if (this.cameraMode === 'hood') {
      const sinH = Math.sin(this.heading);
      const cosH = Math.cos(this.heading);
      const hoodH = arch === 'bus' ? 2.3 : arch === 'train' ? 2.5 : arch === 'jet' ? 1.9 : arch === 'plane' || arch === 'helicopter' ? 1.8 : 1.24;
      _camDesired.set(this.pos.x + sinH * 0.65, this.pos.y + hoodH, this.pos.z + cosH * 0.65);
      _lookDesired.set(this.pos.x + sinH * 38, this.pos.y + hoodH - 0.28, this.pos.z + cosH * 38);
      this.camera.position.copy(_camDesired);
      this.camera.lookAt(_lookDesired);
      return;
    } else {
      // Dynamic Chase Camera scaled per vehicle type with velocity sway
      const baseDist =
        arch === 'train' ? 17.0 :
        arch === 'jet' ? 13.6 :
        arch === 'bus' ? 11.4 :
        arch === 'plane' || arch === 'helicopter' ? 11.6 :
        arch === 'boat' ? 9.0 :
        arch === 'tractor' || arch === 'tank' ? 8.2 :
        arch === 'bike' || arch === 'cycle' ? 4.8 :
        6.9;
      const baseHeight =
        arch === 'train' ? 5.8 :
        arch === 'jet' ? 4.4 :
        arch === 'bus' ? 4.2 :
        arch === 'plane' || arch === 'helicopter' ? 4.0 :
        arch === 'boat' ? 3.0 :
        arch === 'tractor' || arch === 'tank' ? 3.1 :
        arch === 'bike' || arch === 'cycle' ? 1.75 :
        2.45;
      const dist = baseDist + Math.min(2.1, speedKmh * 0.008);
      const height = baseHeight + Math.min(0.45, speedKmh * 0.002);
      const sinH = Math.sin(this.heading - this.steerAngle * 0.14);
      const cosH = Math.cos(this.heading - this.steerAngle * 0.14);
      _camDesired.set(this.pos.x - sinH * dist, this.pos.y + height, this.pos.z - cosH * dist);
      _lookDesired.set(
        this.pos.x + Math.sin(this.heading) * 6.5,
        this.pos.y + camLookY,
        this.pos.z + Math.cos(this.heading) * 6.5,
      );
    }

    const shakeAmt = this.camTrauma * this.camTrauma * 0.45;
    const shakeX = shakeAmt > 0.001 ? Math.sin(elapsed * 47) * shakeAmt : 0;
    const shakeY = shakeAmt > 0.001 ? Math.cos(elapsed * 53) * shakeAmt * 0.7 : 0;

    const dampAmt = this.playing ? 8.5 : 4.2;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camDesired.x, dampAmt, dt) + shakeX;
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camDesired.y, dampAmt, dt) + shakeY;
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camDesired.z, dampAmt, dt);

    _lookCurrent.x = THREE.MathUtils.damp(_lookCurrent.x, _lookDesired.x, 12, dt);
    _lookCurrent.y = THREE.MathUtils.damp(_lookCurrent.y, _lookDesired.y, 12, dt);
    _lookCurrent.z = THREE.MathUtils.damp(_lookCurrent.z, _lookDesired.z, 12, dt);
    this.camera.lookAt(_lookCurrent);
  }

  private emitTelemetry(biome: TelemetryData['biome'], inTunnel: boolean, nowMs: number) {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    const remotePlayers: TelemetryData['remotePlayers'] = [];

    for (const entry of this.remoteCars.values()) {
      const isPlayer = !entry.state.isTraffic;
      let screenX = 0;
      let screenY = 0;
      let visible = false;
      if (isPlayer) {
        _projVec.set(entry.rig.position.x, entry.rig.position.y + 2.1, entry.rig.position.z);
        _projVec.project(this.camera);
        visible = _projVec.z > -1 && _projVec.z < 1 && Math.abs(_projVec.x) < 1 && Math.abs(_projVec.y) < 1;
        screenX = (_projVec.x * 0.5 + 0.5) * w;
        screenY = (-_projVec.y * 0.5 + 0.5) * h;
      }
      remotePlayers.push({
        id: entry.state.id,
        name: entry.state.name,
        x: entry.rig.position.x,
        z: entry.rig.position.z,
        heading: entry.state.heading,
        color: entry.state.color,
        isTraffic: Boolean(entry.state.isTraffic),
        isBot: Boolean(entry.state.isBot),
        distanceM: Math.round(
          Math.hypot(entry.rig.position.x - this.pos.x, entry.rig.position.z - this.pos.z),
        ),
        screenX,
        screenY,
        visible,
      });
    }

    this.onTelemetry({
      speedKmh: Math.round(Math.abs(this.speed) * 3.6),
      rpm: Math.round(this.rpm),
      gear: this.gear === -1 ? 'R' : this.gear === 0 ? 'N' : String(this.gear),
      nitro: Math.round(this.nitro),
      hasBooster: this.vehicleConfig.hasBooster,
      boosterActive: this.boosterActive,
      googlePowerActive: this.googlePowerActive,
      damage: Math.round(this.damage),
      heading: this.heading,
      x: this.pos.x,
      z: this.pos.z,
      y: this.pos.y,
      altitudeM: Math.round(this.airY),
      driftScore: Math.round(this.driftScore),
      driftCombo: this.driftCombo,
      isDrifting: this.isDrifting,
      credits: this.progress.credits,
      biome,
      inTunnel,
      roadProgress: this.roadProgress,
      lap: this.lap,
      bestLapSec: this.bestLapSec,
      currentLapSec: (nowMs - this.lapStartMs) / 1000,
      fps: this.fpsCurrent,
      playersOnline: this.playersOnline,
      botsOnline: this.botsOnline,
      instanceCapacity: this.instanceCapacity,
      wsConnected: this.wsConnected,
      roomCode: this.roomCode,
      cameraMode: this.cameraMode,
      paused: this.paused,
      race: this.getCurrentRaceState(),
      mission: this.missionState,
      remotePlayers,
    });
  }

  dispose() {
    this.destroyed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    if (this.reconnectTimer !== null) clearTimeout(this.reconnectTimer);
    this.ws?.close();
    this.audio.dispose();

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.handlePointerDown);
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);

    for (const entry of this.remoteCars.values()) {
      this.scene.remove(entry.rig);
      this.disposeRemoteRig(entry.rig);
    }
    this.remoteCars.clear();

    this.scene.remove(this.fxPoints);
    this.fxGeo.dispose();
    (this.fxPoints.material as THREE.Material).dispose();

    this.sunLight.shadow.map?.dispose();
    this.sunLight.shadow.map = null;
    this.envTarget?.dispose();
    this.envTarget = null;
    this.scene.environment = null;

    this.world.dispose();
    this.playerCar.dispose();
    this.carbonTex.dispose();
    this.contactShadowTex.dispose();
    this.rotorTex.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
