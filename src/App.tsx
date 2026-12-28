import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  ClipboardPaste,
  ImagePlus,
  Loader2,
  LogOut,
  Monitor,
  Pause,
  Play,
  RotateCcw,
  Search,
  Smartphone,
  Target,
  Trophy,
  UserRound,
  Users,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import {
  onAuthStateChanged,
  signInAnonymously,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';
import {
  detectDevice,
  markPresenceOffline,
  publishPresence,
  respondToGameInvite,
  sanitizeDisplayName,
  sendGameInvite,
  syncUserProfile,
  type IncomingInvite,
  type OnlinePlayerPresence,
  type PresenceStatus,
} from './services/presenceService';
import { identifyVehicleFromPhoto } from './services/vehiclePhotoService';
import { NexusEngine } from './game/NexusEngine';
import { parseCarAndMods } from './game/carParser';
import { MISSIONS, createIdleMissionState } from './game/missions';
import {
  DEFAULT_VEHICLE_CONFIG,
  SHOWROOM_PRESETS,
  type CameraMode,
  type EnvironmentSettings,
  type GraphicsSettings,
  type TelemetryData,
  type VehicleConfig,
} from './game/types';
import { MiniMap } from './components/MiniMap';
import { ControlDock } from './components/ControlDock';

const PLATE_STORAGE_KEY = 'nexus_drive_plate_number';
const LOBBY_QUICK_IDS = ['bmw-m4', 'lambo', 'bugatti', 'gtr', 'bike', 'jet', 'heli', 'bus'];

function loadSavedPlate(): string {
  try {
    const raw = window.localStorage.getItem(PLATE_STORAGE_KEY) || '';
    const cleaned = raw.toUpperCase().replace(/[^A-Z0-9 -]/g, '').slice(0, 12);
    return cleaned || DEFAULT_VEHICLE_CONFIG.plateNumber;
  } catch {
    return DEFAULT_VEHICLE_CONFIG.plateNumber;
  }
}

const INITIAL_TELEMETRY: TelemetryData = {
  speedKmh: 0,
  rpm: 920,
  gear: 'N',
  nitro: 100,
  hasBooster: false,
  boosterActive: false,
  googlePowerActive: false,
  damage: 0,
  heading: 0,
  x: 0,
  z: 0,
  y: 3.2,
  altitudeM: 0,
  driftScore: 0,
  driftCombo: 1,
  isDrifting: false,
  credits: 0,
  biome: 'City District',
  inTunnel: false,
  roadProgress: 0.045,
  lap: 1,
  bestLapSec: null,
  currentLapSec: 0,
  fps: 60,
  playersOnline: 1,
  botsOnline: 8,
  instanceCapacity: 120,
  wsConnected: false,
  roomCode: 'COAST-1',
  cameraMode: 'chase',
  paused: false,
  race: {
    mode: null,
    phase: 'idle',
    raceDistanceM: 1800,
    countdownSec: 0,
    elapsedSec: 0,
    myPosition: 1,
    totalRacers: 0,
    racers: [],
    winnerName: null,
    hostId: null,
    joined: false,
  },
  mission: createIdleMissionState({ credits: 0, completedIds: [], bestTimes: {} }),
  remotePlayers: [],
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<NexusEngine | null>(null);

  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const [callsign, setCallsign] = useState('Apex');
  const [carQuery, setCarQuery] = useState(DEFAULT_VEHICLE_CONFIG.carName);
  const [modQuery, setModQuery] = useState(DEFAULT_VEHICLE_CONFIG.modPrompt);
  const carQueryRef = useRef(carQuery);
  const modQueryRef = useRef(modQuery);
  carQueryRef.current = carQuery;
  modQueryRef.current = modQuery;
  const lastSearchedRef = useRef({
    car: DEFAULT_VEHICLE_CONFIG.carName,
    mods: DEFAULT_VEHICLE_CONFIG.modPrompt,
  });
  const [buildSummary, setBuildSummary] = useState('BMW M-Coupe · Black · Widebody · GT Wing · Red Calipers');
  const [dockOpen, setDockOpen] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);

  const [cameraMode, setCameraMode] = useState<CameraMode>('chase');
  const [env, setEnv] = useState<EnvironmentSettings>({
    weather: 'clear',
    season: 'summer',
    timeOfDay: 16.4,
    autoTime: false,
  });
  const [plateNumber, setPlateNumber] = useState<string>(() =>
    typeof window !== 'undefined' ? loadSavedPlate() : DEFAULT_VEHICLE_CONFIG.plateNumber,
  );
  const plateRef = useRef(plateNumber);
  plateRef.current = plateNumber;

  const [vehicle, setVehicle] = useState<VehicleConfig>(() => ({
    ...DEFAULT_VEHICLE_CONFIG,
    plateNumber:
      typeof window !== 'undefined' ? loadSavedPlate() : DEFAULT_VEHICLE_CONFIG.plateNumber,
  }));
  const lastAppliedConfigRef = useRef<VehicleConfig>(vehicle);
  const [graphics, setGraphics] = useState<GraphicsSettings>({
    preset: 'high',
    profile: typeof window !== 'undefined' && window.innerWidth < 768 ? 'mobile' : 'pc',
    targetResolution: '4k',
  });
  const [muted, setMuted] = useState(false);
  const [telemetry, setTelemetry] = useState<TelemetryData>(INITIAL_TELEMETRY);

  // Firebase Auth & cross-device presence state
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [localGuestMode, setLocalGuestMode] = useState(false);
  const [onlineAccounts, setOnlineAccounts] = useState<OnlinePlayerPresence[]>([]);
  const [incomingInvites, setIncomingInvites] = useState<IncomingInvite[]>([]);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const deviceTypeRef = useRef(detectDevice());

  // Photo Upload / Paste vehicle identification state
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const [photoScanning, setPhotoScanning] = useState(false);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [dragOverPhoto, setDragOverPhoto] = useState(false);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    let engine: NexusEngine | null = null;
    try {
      engine = new NexusEngine(
        el,
        (data) => setTelemetry(data),
        () => setContextLost(true),
        () => {
          setWebglError(null);
          setContextLost(false);
        },
        () => {
          setPlaying(false);
          setPaused(false);
          setDockOpen(false);
        },
        () => {
          setStatusNotice('Sign in with Google to use P (+1000m) Race Power!');
          window.setTimeout(
            () => setStatusNotice((cur) => (cur === 'Sign in with Google to use P (+1000m) Race Power!' ? null : cur)),
            3000,
          );
        },
        (mode) => setCameraMode(mode),
        (isPaused) => setPaused(isPaused),
      );
      engine.setVehicleConfig({ ...DEFAULT_VEHICLE_CONFIG, plateNumber: plateRef.current });
      engineRef.current = engine;

      // Support ?autostart=1 for automated browser testing / direct launch
      try {
        const params = new URLSearchParams(window.location.search);
        if (params.get('autostart') === '1') {
          setPlaying(true);
          setDockOpen(false);
          engine.setPlaying(true, 'Apex');
        }
      } catch {
        // ignore URL parse errors
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'WebGL2 context could not be created.';
      setWebglError(msg);
      setContextLost(true);
    }

    const onKey = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key.toLowerCase() === 'h' && !e.defaultPrevented) {
        setDockOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);

    return () => {
      window.removeEventListener('keydown', onKey);
      engine?.dispose();
      engineRef.current = null;
    };
  }, []);

  // Keep body data-state synchronized with active game state
  useEffect(() => {
    document.body.dataset.state = !playing ? 'title' : paused ? 'paused' : 'playing';
  }, [playing, paused]);

  // Auth readiness listener + initial profile sync
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (user) {
        setLocalGuestMode(false);
        setAuthNotice(null);
        const preferredName = sanitizeDisplayName(
          user.displayName || (user.isAnonymous ? `Guest-${user.uid.slice(0, 4)}` : 'Driver'),
        );
        setCallsign((prev) => (prev === 'Apex' || !prev.trim() ? preferredName.slice(0, 16) : prev));
        void syncUserProfile(
          user,
          preferredName,
          telemetry.roomCode || 'COAST-1',
        )
          .then((profile) => {
            if (profile.displayName) {
              setCallsign(profile.displayName.slice(0, 16));
            }
          })
          .catch(() => {
            // Structured error already logged by handleFirestoreError
          });
      }
    });
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isGoogleSignedIn = Boolean(authUser && !authUser.isAnonymous);

  useEffect(() => {
    engineRef.current?.setGooglePowerEnabled(isGoogleSignedIn);
  }, [isGoogleSignedIn]);

  // Live cross-device online players listener (strictly gated on authReady + user)
  const currentUid = authUser?.uid ?? null;
  useEffect(() => {
    if (!authReady || !currentUid) {
      setOnlineAccounts([]);
      return;
    }
    const path = 'presence';
    const q = query(
      collection(db, path),
      where('online', '==', true),
      limit(50),
    );
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const now = Date.now();
        const list: OnlinePlayerPresence[] = [];
        snap.forEach((d) => {
          const data = d.data() as OnlinePlayerPresence;
          if (data.online && typeof data.lastSeenMs === 'number' && now - data.lastSeenMs < 180_000) {
            list.push(data);
          }
        });
        list.sort((a, b) => b.lastSeenMs - a.lastSeenMs);
        setOnlineAccounts(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );
    return unsubscribe;
  }, [authReady, currentUid]);

  // Live incoming Drive/Race invites listener (single-field query, no composite index needed)
  useEffect(() => {
    if (!authReady || !currentUid) {
      setIncomingInvites([]);
      return;
    }
    const path = 'invites';
    const q = query(
      collection(db, path),
      where('toUid', '==', currentUid),
      limit(12),
    );
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list: IncomingInvite[] = [];
        snap.forEach((d) => {
          const data = d.data() as Omit<IncomingInvite, 'id'>;
          if (data.status === 'pending') {
            list.push({ id: d.id, ...data });
          }
        });
        setIncomingInvites(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );
    return unsubscribe;
  }, [authReady, currentUid]);

  // Throttled presence heartbeat + immediate update on room/status/vehicle change
  const presenceStatus: PresenceStatus = !playing
    ? 'lobby'
    : telemetry.race.joined && (telemetry.race.phase === 'lobby' || telemetry.race.phase === 'countdown' || telemetry.race.phase === 'racing')
      ? 'racing'
      : 'driving';

  useEffect(() => {
    if (!authReady || !authUser) return;
    const publish = () => {
      void publishPresence({
        uid: authUser.uid,
        displayName: sanitizeDisplayName(callsign || authUser.displayName, authUser.isAnonymous ? 'Guest' : 'Driver'),
        photoURL: authUser.photoURL,
        isGuest: authUser.isAnonymous,
        device: deviceTypeRef.current,
        status: presenceStatus,
        roomCode: telemetry.roomCode || 'COAST-1',
        vehicleName: vehicle.carName || 'BMW M4',
        vehicleColor: vehicle.paintColor || '#0d1015',
        archetype: vehicle.archetype || 'bmw',
        online: true,
      }).catch(() => {
        // Error logged by handleFirestoreError
      });
    };

    const debounce = window.setTimeout(publish, 1200);
    const heartbeat = window.setInterval(publish, 45_000);
    const handleLeave = () => {
      void markPresenceOffline(authUser.uid);
    };
    window.addEventListener('pagehide', handleLeave);

    return () => {
      window.clearTimeout(debounce);
      window.clearInterval(heartbeat);
      window.removeEventListener('pagehide', handleLeave);
    };
  }, [
    authReady,
    authUser,
    callsign,
    presenceStatus,
    telemetry.roomCode,
    vehicle.carName,
    vehicle.paintColor,
    vehicle.archetype,
  ]);

  const showTempNotice = (msg: string) => {
    setStatusNotice(msg);
    window.setTimeout(() => setStatusNotice((cur) => (cur === msg ? null : cur)), 3200);
  };

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    setAuthNotice(null);
    try {
      await signInWithPopup(auth, googleProvider);
      showTempNotice('Signed in with Google — online status synced across devices.');
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthNotice('Sign-in cancelled.');
      } else if (code === 'auth/popup-blocked') {
        setAuthNotice('Popup was blocked by the browser. Please allow popups and try again.');
      } else {
        setAuthNotice('Google sign-in failed. Please try again.');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGuestSignIn = async () => {
    setAuthBusy(true);
    setAuthNotice(null);
    try {
      await signInAnonymously(auth);
      showTempNotice('Signed in as Guest — visible to online players.');
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
        // Graceful fallback so guests can still play live WebSocket multiplayer immediately
        setLocalGuestMode(true);
        setCallsign((prev) => (prev === 'Apex' || !prev.trim() ? `Guest-${Math.floor(100 + Math.random() * 900)}` : prev));
        setAuthNotice('Guest cloud sync needs Anonymous Auth enabled in Firebase Console — continuing as local guest.');
      } else {
        setLocalGuestMode(true);
        setAuthNotice('Could not reach Guest Auth — continuing as local guest.');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    if (authUser) {
      await markPresenceOffline(authUser.uid);
    }
    setLocalGuestMode(false);
    setAuthNotice(null);
    try {
      await signOut(auth);
    } catch {
      // ignore
    }
  };

  const handleDriveWithPlayer = (target: OnlinePlayerPresence) => {
    engineRef.current?.joinRoom(target.roomCode);
    if (!playing) {
      handleStart();
    }
    showTempNotice(`Joined ${target.displayName} in room ${target.roomCode}`);
  };

  const handleInvitePlayerToRace = async (target: OnlinePlayerPresence) => {
    engineRef.current?.joinRoom(target.roomCode);
    if (!playing) {
      handleStart();
    }
    engineRef.current?.joinPlayerRace();
    if (authUser && target.uid !== authUser.uid) {
      try {
        await sendGameInvite({
          fromUid: authUser.uid,
          fromName: sanitizeDisplayName(callsign || authUser.displayName, authUser.isAnonymous ? 'Guest' : 'Driver'),
          toUid: target.uid,
          roomCode: target.roomCode,
          mode: 'race',
        });
        showTempNotice(`Race invite sent to ${target.displayName} (${target.roomCode})`);
      } catch {
        showTempNotice(`Joined ${target.roomCode} race lobby.`);
      }
    }
  };

  const handleAcceptInvite = async (invite: IncomingInvite) => {
    try {
      await respondToGameInvite(invite.id, 'accepted');
    } catch {
      // continue joining even if invite already cleaned up
    }
    engineRef.current?.joinRoom(invite.roomCode);
    if (!playing) {
      handleStart();
    }
    if (invite.mode === 'race') {
      engineRef.current?.joinPlayerRace();
      showTempNotice(`Joined ${invite.fromName}'s race in ${invite.roomCode}!`);
    } else {
      showTempNotice(`Driving with ${invite.fromName} in ${invite.roomCode}!`);
    }
  };

  const handleDeclineInvite = async (invite: IncomingInvite) => {
    try {
      await respondToGameInvite(invite.id, 'declined');
    } catch {
      // ignore
    }
  };

  const handleCarQueryChange = (nextCar: string) => {
    carQueryRef.current = nextCar;
    setCarQuery(nextCar);
    if (
      modQueryRef.current === DEFAULT_VEHICLE_CONFIG.modPrompt &&
      nextCar.trim().toLowerCase() !== DEFAULT_VEHICLE_CONFIG.carName.toLowerCase()
    ) {
      modQueryRef.current = '';
      setModQuery('');
    }
  };

  const handlePlateChange = (raw: string) => {
    const cleaned = raw.toUpperCase().replace(/[^A-Z0-9 -]/g, '').slice(0, 12);
    setPlateNumber(cleaned);
    try {
      window.localStorage.setItem(PLATE_STORAGE_KEY, cleaned);
    } catch {
      // ignore storage errors
    }
    const nextCfg: VehicleConfig = { ...lastAppliedConfigRef.current, plateNumber: cleaned || 'KL 01 NX 1' };
    lastAppliedConfigRef.current = nextCfg;
    setVehicle(nextCfg);
    engineRef.current?.setVehicleConfig(nextCfg);
  };

  const applyCarPrompt = (nextCar: string, nextMods: string, focusCamera = false) => {
    const parsed = parseCarAndMods(nextCar, nextMods);
    const nextCfg: VehicleConfig = { ...parsed.config, plateNumber: plateRef.current || 'KL 01 NX 1' };
    carQueryRef.current = nextCar;
    modQueryRef.current = nextMods;
    lastSearchedRef.current = { car: nextCar, mods: nextMods };
    lastAppliedConfigRef.current = nextCfg;
    setCarQuery(nextCar);
    setModQuery(nextMods);
    setVehicle(nextCfg);
    setBuildSummary(
      [parsed.archetypeLabel, ...parsed.appliedTags].join(' · '),
    );
    engineRef.current?.setVehicleConfig(nextCfg);
    if (focusCamera) {
      engineRef.current?.focusPreview();
    }
  };

  const handlePhotoBlob = async (blob: Blob) => {
    setPhotoScanning(true);
    setPhotoError(null);
    try {
      const { detection, previewDataUrl } = await identifyVehicleFromPhoto(blob);
      setPhotoPreview(previewDataUrl);
      const parsed = parseCarAndMods(detection.vehicleName, detection.modPrompt);
      const nextCfg: VehicleConfig = {
        ...parsed.config,
        carName: detection.vehicleName,
        modPrompt: detection.modPrompt,
        archetype: detection.archetype,
        hasBooster: Boolean(detection.hasBooster || detection.archetype === 'jet'),
        paintColor: detection.paintColor,
        finish: detection.finish,
        rimColor: detection.rimColor,
        caliperColor: detection.caliperColor,
        hasSpoiler: detection.hasSpoiler,
        spoilerStyle: detection.hasSpoiler
          ? parsed.config.spoilerStyle === 'none'
            ? 'gt_wing'
            : parsed.config.spoilerStyle
          : 'none',
        widebody: detection.widebody,
        carbonHood: detection.carbonHood,
        racingStripes: detection.racingStripes,
        underglowColor: detection.underglowColor,
        plateNumber: plateRef.current || 'KL 01 NX 1',
      };
      lastSearchedRef.current = {
        car: detection.vehicleName,
        mods: detection.modPrompt,
      };
      lastAppliedConfigRef.current = nextCfg;
      setCarQuery(detection.vehicleName);
      setModQuery(detection.modPrompt);
      setVehicle(nextCfg);
      const summaryParts = [detection.vehicleName, detection.archetype.toUpperCase(), detection.finish];
      if (detection.confidenceNote) summaryParts.push(detection.confidenceNote);
      setBuildSummary(summaryParts.join(' · '));
      engineRef.current?.setVehicleConfig(nextCfg);
      engineRef.current?.focusPreview();
      showTempNotice(`Matched photo: ${detection.vehicleName}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not identify this photo.';
      setPhotoError(msg);
      showTempNotice(msg);
    } finally {
      setPhotoScanning(false);
    }
  };

  const handleOpenPhotoPicker = () => {
    photoInputRef.current?.click();
  };

  const handlePastePhotoButton = async () => {
    setPhotoError(null);
    if (!navigator.clipboard?.read) {
      setPhotoError('Press Ctrl+V (or Cmd+V) to paste a copied vehicle photo.');
      return;
    }
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imgType = item.types.find((t) => t.startsWith('image/'));
        if (imgType) {
          const blob = await item.getType(imgType);
          await handlePhotoBlob(blob);
          return;
        }
      }
      setPhotoError('No image found in clipboard. Copy a photo first or use Upload.');
    } catch {
      setPhotoError('Press Ctrl+V (or Cmd+V) to paste a copied vehicle photo.');
    }
  };

  const handleClearPhoto = () => {
    setPhotoPreview(null);
    setPhotoError(null);
  };

  // Global Ctrl+V / Cmd+V image paste support anywhere in Lobby or Garage
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            void handlePhotoBlob(file);
            return;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live preview the car in the lobby only when the user actually edits the search bars
  useEffect(() => {
    if (playing) return;
    if (
      carQuery === lastSearchedRef.current.car &&
      modQuery === lastSearchedRef.current.mods
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      const parsed = parseCarAndMods(carQuery, modQuery);
      const nextCfg: VehicleConfig = { ...parsed.config, plateNumber: plateRef.current || 'KL 01 NX 1' };
      lastSearchedRef.current = { car: carQuery, mods: modQuery };
      lastAppliedConfigRef.current = nextCfg;
      setVehicle(nextCfg);
      setBuildSummary([parsed.archetypeLabel, ...parsed.appliedTags].join(' · '));
      engineRef.current?.setVehicleConfig(nextCfg);
    }, 240);
    return () => clearTimeout(timer);
  }, [carQuery, modQuery, playing]);

  const handleStart = () => {
    const curCar = carQueryRef.current;
    const curMods = modQueryRef.current;
    const hasUnsearchedEdit =
      curCar !== lastSearchedRef.current.car ||
      curMods !== lastSearchedRef.current.mods;
    const exactConfig: VehicleConfig = hasUnsearchedEdit
      ? { ...parseCarAndMods(curCar, curMods).config, plateNumber: plateRef.current || 'KL 01 NX 1' }
      : { ...lastAppliedConfigRef.current, plateNumber: plateRef.current || 'KL 01 NX 1' };
    if (hasUnsearchedEdit) {
      const parsed = parseCarAndMods(curCar, curMods);
      lastSearchedRef.current = { car: curCar, mods: curMods };
      lastAppliedConfigRef.current = exactConfig;
      setVehicle(exactConfig);
      setBuildSummary([parsed.archetypeLabel, ...parsed.appliedTags].join(' · '));
    }
    engineRef.current?.setVehicleConfig(exactConfig);
    setPlaying(true);
    setPaused(false);
    setDockOpen(true);
    engineRef.current?.setPlaying(true, callsign);
  };

  const handleCameraChange = (mode: CameraMode) => {
    setCameraMode(mode);
    engineRef.current?.setCameraMode(mode);
  };

  const handleEnvChange = (next: EnvironmentSettings) => {
    setEnv(next);
    engineRef.current?.setEnvironment(next);
  };

  const handleVehicleChange = (next: VehicleConfig) => {
    lastAppliedConfigRef.current = next;
    setVehicle(next);
    engineRef.current?.setVehicleConfig(next);
  };

  const handleGraphicsChange = (next: GraphicsSettings) => {
    setGraphics(next);
    engineRef.current?.applyGraphics(next);
  };

  const handleToggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      engineRef.current?.setMuted(next);
      return next;
    });
  };

  const rpmPct = Math.min(100, Math.max(0, (telemetry.rpm / 8500) * 100));

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#090c11] text-slate-100">
      {/* Hidden Shared Image File Picker (Lobby + Garage) */}
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void handlePhotoBlob(file);
        }}
      />

      {/* Dedicated WebGL Canvas Container (isolated from React HUD rerenders) */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Remote Multiplayer Players & AI Robot Callsigns */}
      {playing &&
        telemetry.remotePlayers
          .filter((p) => p.visible && p.name)
          .map((p) => (
            <div
              key={p.id}
              className={`fixed z-10 pointer-events-none -translate-x-1/2 -translate-y-full text-[11px] font-medium px-2 py-0.5 rounded-sm whitespace-nowrap border ${
                p.isBot
                  ? 'text-sky-200 bg-[#090d14]/72 border-sky-400/35'
                  : 'text-emerald-200 bg-[#090d14]/82 border-emerald-400/45'
              }`}
              style={{ left: p.screenX, top: p.screenY }}
            >
              {p.name}
            </div>
          ))}

      {/* WebGL Context Lost / Unavailable Fallback */}
      {contextLost && (
        <div className="fixed inset-0 z-50 bg-[#090c11] flex items-center justify-center p-6">
          <div className="max-w-md text-center">
            <h2 className="font-display text-2xl font-semibold mb-2">Graphics Context Interrupted</h2>
            <p className="text-sm text-slate-400">
              {webglError
                ? `${webglError} If your browser previously blocked WebGL on this tab, reload or open the app in a fresh tab with hardware acceleration enabled.`
                : 'Your display driver paused WebGL rendering. Reload the page to restore the 3D world.'}
            </p>
            <div className="mt-5 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-semibold text-sm rounded-md transition-colors cursor-pointer"
              >
                Reload
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live Cross-Device Invite Toast & Status Banner */}
      {statusNotice && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-40 pointer-events-none bg-[#090d14]/92 border border-amber-400/45 text-amber-200 text-xs font-medium px-4 py-2 rounded-md shadow-xl">
          {statusNotice}
        </div>
      )}

      {incomingInvites.length > 0 && (() => {
        const inv = incomingInvites[0];
        return (
          <div className="fixed top-16 left-1/2 -translate-x-1/2 z-40 bg-[#090d14]/94 border border-emerald-400/50 rounded-md px-4 py-2.5 flex items-center gap-3 shadow-2xl">
            <Users className="w-4 h-4 text-emerald-400 shrink-0" />
            <div className="text-xs">
              <div className="font-semibold text-white">
                {inv.fromName} invited you to {inv.mode === 'race' ? 'Race' : 'Drive'}
              </div>
              <div className="text-[11px] font-mono-tech text-slate-300">
                Room {inv.roomCode}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleAcceptInvite(inv)}
              className="px-3 py-1 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs rounded cursor-pointer"
            >
              Join
            </button>
            <button
              type="button"
              onClick={() => void handleDeclineInvite(inv)}
              className="px-2.5 py-1 bg-white/10 hover:bg-white/18 text-slate-200 text-xs rounded cursor-pointer"
            >
              Decline
            </button>
          </div>
        );
      })()}

      {/* Minimalist Title / Launch Overlay over Live Orbiting 3D Car */}
      {!playing && (
        <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-8 md:p-12 bg-gradient-to-t from-[#090c11]/84 via-transparent to-[#090c11]/35">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-display text-xl font-bold tracking-[0.14em] text-white">
              NEXUS DRIVE
            </span>
            <div className="flex items-center gap-3 pointer-events-auto">
              <span className="text-xs text-slate-300 font-mono-tech hidden sm:inline">
                {telemetry.playersOnline} {telemetry.playersOnline === 1 ? 'player' : 'players'} · {telemetry.botsOnline} robots · {graphics.preset.toUpperCase()}
              </span>
              {authUser && (
                <div className="flex items-center gap-2 bg-[#090d14]/84 border border-white/15 rounded-md px-2.5 py-1 text-xs">
                  {authUser.photoURL ? (
                    <img
                      src={authUser.photoURL}
                      alt=""
                      className="w-5 h-5 rounded-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <UserRound className="w-4 h-4 text-amber-400" />
                  )}
                  <span className="text-white font-medium max-w-[110px] truncate">
                    {authUser.isAnonymous ? callsign : authUser.displayName || callsign}
                  </span>
                  <span className="text-[10px] text-emerald-300 uppercase font-mono-tech">
                    {authUser.isAnonymous ? 'Guest' : 'Google'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    className="p-1 text-slate-400 hover:text-white cursor-pointer"
                    title="Sign out"
                    aria-label="Sign out"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              {!authUser && localGuestMode && (
                <div className="flex items-center gap-2 bg-[#090d14]/84 border border-white/15 rounded-md px-2.5 py-1 text-xs">
                  <UserRound className="w-4 h-4 text-slate-300" />
                  <span className="text-slate-200">{callsign}</span>
                  <span className="text-[10px] text-slate-400 uppercase font-mono-tech">Guest</span>
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    className="text-[11px] text-amber-400 hover:text-amber-300 underline cursor-pointer"
                  >
                    Sign in
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="max-w-2xl pointer-events-auto">
            <h1 className="font-display text-4xl md:text-6xl font-bold tracking-tight text-white leading-[1.05] text-balance">
              Open Coast. Endless Horizon.
            </h1>
            <p className="mt-3 text-sm md:text-base text-slate-300 max-w-md leading-relaxed">
              Type any car, bike, cycle, train, helicopter, plane, bus, or boat and how you want it modified.
            </p>

            <div
              className={`mt-6 flex flex-col gap-2.5 rounded-md transition-colors ${
                dragOverPhoto ? 'ring-2 ring-amber-400 bg-amber-500/10 p-2 -m-2' : ''
              }`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverPhoto(true);
              }}
              onDragLeave={() => setDragOverPhoto(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverPhoto(false);
                const file = e.dataTransfer.files?.[0];
                if (file && file.type.startsWith('image/')) {
                  void handlePhotoBlob(file);
                }
              }}
            >
              {/* Two Search Bars: Car Name + Modification Prompt */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={carQuery}
                    onChange={(e) => handleCarQueryChange(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') applyCarPrompt(carQuery, modQuery, true);
                    }}
                    placeholder="Vehicle (BMW, Bike, Cycle, Train, Helicopter, Plane, Bus, Auto, Tank, Boat)"
                    aria-label="Vehicle name"
                    className="w-full bg-[#090d14]/86 border border-white/20 focus:border-amber-400 outline-none rounded-md pl-10 pr-3.5 py-2.5 text-sm text-white placeholder:text-slate-500"
                  />
                </div>
                <div className="relative">
                  <Wrench className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={modQuery}
                    onChange={(e) => {
                    modQueryRef.current = e.target.value;
                    setModQuery(e.target.value);
                  }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') applyCarPrompt(carQuery, modQuery, true);
                    }}
                    placeholder="Modify (matte black widebody big wing neon)"
                    aria-label="Car modifications"
                    className="w-full bg-[#090d14]/86 border border-white/20 focus:border-amber-400 outline-none rounded-md pl-10 pr-3.5 py-2.5 text-sm text-white placeholder:text-slate-500"
                  />
                </div>
              </div>

              {/* Photo Upload / Paste Row */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={photoScanning}
                  onClick={handleOpenPhotoPicker}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-[#121822]/90 hover:bg-[#192231] disabled:opacity-60 border border-white/18 text-slate-100 text-xs font-medium rounded-md transition-colors cursor-pointer"
                >
                  {photoScanning ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
                  ) : (
                    <ImagePlus className="w-3.5 h-3.5 text-amber-400" />
                  )}
                  <span>{photoScanning ? 'Scanning photo...' : 'Upload Photo'}</span>
                </button>
                <button
                  type="button"
                  disabled={photoScanning}
                  onClick={() => void handlePastePhotoButton()}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-[#121822]/90 hover:bg-[#192231] disabled:opacity-60 border border-white/18 text-slate-100 text-xs font-medium rounded-md transition-colors cursor-pointer"
                >
                  <ClipboardPaste className="w-3.5 h-3.5 text-sky-300" />
                  <span>Paste Photo (Ctrl+V)</span>
                </button>
                {photoPreview && (
                  <div className="flex items-center gap-2 bg-[#090d14]/88 border border-amber-400/40 rounded px-1.5 py-1">
                    <img
                      src={photoPreview}
                      alt="Uploaded vehicle"
                      className="w-8 h-6 object-cover rounded-xs"
                    />
                    <span className="text-[11px] text-amber-200 max-w-[140px] truncate">
                      {carQuery}
                    </span>
                    <button
                      type="button"
                      onClick={handleClearPhoto}
                      className="p-0.5 text-slate-400 hover:text-white cursor-pointer"
                      aria-label="Clear photo"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
                {!photoPreview && (
                  <span className="text-[11px] text-slate-400">
                    Drop, upload, or Ctrl+V any vehicle photo
                  </span>
                )}
              </div>
              {photoError && (
                <div className="text-xs text-rose-300">{photoError}</div>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="text"
                  value={callsign}
                  onChange={(e) => setCallsign(e.target.value)}
                  maxLength={16}
                  placeholder="Driver name"
                  aria-label="Driver name"
                  className="bg-[#090d14]/86 border border-white/20 focus:border-amber-400 outline-none rounded-md px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 w-36"
                />
                <input
                  type="text"
                  value={plateNumber}
                  onChange={(e) => handlePlateChange(e.target.value)}
                  maxLength={12}
                  placeholder="KL 01 NX 1"
                  aria-label="Number plate"
                  title="Custom Number Plate"
                  className="bg-slate-100 border-2 border-slate-900 focus:border-amber-400 outline-none rounded-md px-3 py-2 text-xs font-mono-tech font-bold tracking-wider uppercase text-slate-950 placeholder:text-slate-500 w-32"
                />
                <button
                  type="button"
                  onClick={() => applyCarPrompt(carQuery, modQuery, true)}
                  className="flex items-center gap-2 px-4 py-2.5 bg-[#121822]/90 hover:bg-[#192231] border border-white/18 text-slate-100 font-medium text-sm rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Search className="w-4 h-4 text-amber-400" />
                  <span>Search</span>
                </button>
                <button
                  type="button"
                  data-start="true"
                  onClick={handleStart}
                  className="flex items-center gap-2 px-6 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-semibold text-sm tracking-wide rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Drive</span>
                </button>
              </div>

              {/* Instant Quick-Pick Vehicles */}
              <div className="flex flex-wrap items-center gap-1.5 pb-0.5">
                {SHOWROOM_PRESETS.filter((p) => LOBBY_QUICK_IDS.includes(p.id)).map((p) => {
                  const selected = vehicle.carName.toLowerCase() === p.carName.toLowerCase();
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => applyCarPrompt(p.carName, p.modPrompt, true)}
                      className={`px-2.5 py-1 rounded text-[11px] font-medium whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-amber-500/22 border-amber-400/65 text-amber-200'
                          : 'bg-[#090d14]/82 border-white/15 text-slate-200 hover:border-amber-400/50 hover:text-white'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-2.5 flex items-center gap-2 text-xs text-amber-300/90 font-mono-tech">
              <span
                className="w-3 h-3 rounded-xs border border-white/35 shrink-0"
                style={{ backgroundColor: vehicle.paintColor }}
                title={vehicle.paintColor}
              />
              <span>{buildSummary}</span>
            </div>

            {/* Google Sign-Up/Sign-In & Guest Sign-In Row */}
            {authReady && !authUser && !localGuestMode && (
              <div className="mt-3 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void handleGoogleSignIn()}
                  className="flex items-center gap-2 px-4 py-2 bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-900 font-medium text-xs rounded-md transition-colors cursor-pointer"
                >
                  <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
                    <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
                    <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
                    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
                  </svg>
                  <span>{authBusy ? 'Signing in...' : 'Continue with Google'}</span>
                </button>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void handleGuestSignIn()}
                  className="flex items-center gap-1.5 px-4 py-2 bg-[#121822]/90 hover:bg-[#192231] disabled:opacity-60 border border-white/18 text-slate-100 font-medium text-xs rounded-md transition-colors cursor-pointer"
                >
                  <UserRound className="w-3.5 h-3.5 text-amber-400" />
                  <span>Continue as Guest</span>
                </button>
              </div>
            )}

            {authNotice && (
              <div className="mt-2 text-xs text-amber-300/90">{authNotice}</div>
            )}

            {/* Cross-device Online Players Strip right inside the Lobby */}
            {authUser && onlineAccounts.filter((p) => p.uid !== authUser.uid).length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                <span className="text-emerald-300 font-medium flex items-center gap-1">
                  <Users className="w-3.5 h-3.5" />
                  Online now:
                </span>
                {onlineAccounts
                  .filter((p) => p.uid !== authUser.uid)
                  .slice(0, 4)
                  .map((p) => (
                    <div
                      key={p.uid}
                      className="flex items-center gap-1.5 bg-[#090d14]/86 border border-white/15 rounded px-2 py-1"
                    >
                      <span
                        className="w-2 h-2 rounded-xs shrink-0"
                        style={{ backgroundColor: p.vehicleColor }}
                      />
                      <span className="text-white font-medium">{p.displayName}</span>
                      {p.device === 'mobile' ? (
                        <Smartphone className="w-3 h-3 text-slate-400" aria-label="Mobile" />
                      ) : (
                        <Monitor className="w-3 h-3 text-slate-400" aria-label="PC" />
                      )}
                      <button
                        type="button"
                        onClick={() => handleDriveWithPlayer(p)}
                        className="text-[11px] text-sky-300 hover:text-sky-200 underline ml-1 cursor-pointer"
                      >
                        Drive
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleInvitePlayerToRace(p)}
                        className="text-[11px] text-amber-300 hover:text-amber-200 underline cursor-pointer"
                      >
                        Race
                      </button>
                    </div>
                  ))}
              </div>
            )}

            <div className="mt-1.5 text-xs text-slate-400">
              WASD drive · Shift up / Ctrl down (fly) · Space drift · Hold B booster · G horn · C camera · H controls · Esc pause
            </div>
          </div>
        </div>
      )}

      {/* Active Driving HUD */}
      {playing && (
        <>
          {/* Top-Left Minimal Spec Strip (Zero Pills, No Pulsing Dots) */}
          <div className="fixed top-4 left-4 z-10 pointer-events-none flex flex-col gap-0.5">
            <span className="font-display text-lg font-bold tracking-[0.12em] text-white">
              NEXUS DRIVE
            </span>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
              <span>{telemetry.biome}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tech text-amber-300">
                {telemetry.credits.toLocaleString()} CR
              </span>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span className="font-mono-tech hidden sm:inline">
                {telemetry.playersOnline} {telemetry.playersOnline === 1 ? 'player' : 'players'} · {telemetry.botsOnline} robots
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tech">{telemetry.fps} FPS</span>
            </div>
          </div>

          {/* Top-Right Compact Utility Buttons (Horn, Mute, Pause) */}
          <div className="fixed top-4 right-4 sm:right-[174px] z-20 flex items-center gap-1.5">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                engineRef.current?.playHorn();
              }}
              aria-label="Honk horn"
              title="Horn (G)"
              className="w-8 h-8 flex items-center justify-center rounded-md bg-[#090d14]/82 border border-white/15 text-slate-200 hover:text-amber-300 hover:border-amber-400/50 transition-colors cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                handleToggleMute();
              }}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              title={muted ? 'Unmute' : 'Mute'}
              className="w-8 h-8 flex items-center justify-center rounded-md bg-[#090d14]/82 border border-white/15 text-slate-200 hover:text-white hover:border-white/35 transition-colors cursor-pointer"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                engineRef.current?.togglePause();
              }}
              aria-label={paused ? 'Resume game' : 'Pause game'}
              title="Pause (Esc)"
              className="w-8 h-8 flex items-center justify-center rounded-md bg-[#090d14]/82 border border-white/15 text-slate-200 hover:text-amber-300 hover:border-amber-400/50 transition-colors cursor-pointer"
            >
              {paused ? <Play className="w-3.5 h-3.5 fill-current" /> : <Pause className="w-3.5 h-3.5" />}
            </button>
          </div>

          {/* Top-Right Compact Coastal Loop Minimap */}
          <div className="fixed top-4 right-4 z-10 pointer-events-none hidden sm:block">
            <MiniMap telemetry={telemetry} />
          </div>

          {/* Active Mission Objective HUD */}
          {telemetry.mission.phase === 'active' && !telemetry.race.joined && (
            <div className="fixed top-[68px] sm:top-4 left-1/2 -translate-x-1/2 z-10 pointer-events-none bg-[#090d14]/88 border border-cyan-400/45 rounded-md px-3.5 py-2 flex flex-col gap-1 min-w-[224px] max-w-[92vw]">
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="flex items-center gap-1.5 font-semibold text-white">
                  <Target className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                  {telemetry.mission.title}
                </span>
                <span className={`font-mono-tech font-bold ${telemetry.mission.timeRemainingSec < 8 ? 'text-rose-400' : 'text-amber-300'}`}>
                  {telemetry.mission.timeRemainingSec.toFixed(1)}s
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 text-[11px] font-mono-tech text-slate-200">
                <span>
                  {telemetry.mission.type === 'speed_trap'
                    ? `${telemetry.mission.peakSpeedKmh} / ${telemetry.mission.targetSpeedKmh} km/h`
                    : telemetry.mission.type === 'drift'
                      ? `${telemetry.mission.driftScore} / ${telemetry.mission.targetDriftScore} pts`
                      : `CP ${telemetry.mission.checkpointIndex} / ${telemetry.mission.totalCheckpoints}`}
                </span>
                {telemetry.mission.type === 'clean_climb' ? (
                  <span className={telemetry.mission.damageTaken > telemetry.mission.maxDamagePct * 0.7 ? 'text-rose-400' : 'text-slate-300'}>
                    Dmg {telemetry.mission.damageTaken}/{telemetry.mission.maxDamagePct}%
                  </span>
                ) : telemetry.mission.nextCheckpointDistM > 0 ? (
                  <span className="text-cyan-300">{telemetry.mission.nextCheckpointDistM}m</span>
                ) : null}
              </div>
              <div className="h-1 w-full bg-white/10 rounded-xs overflow-hidden">
                <div
                  className="h-full bg-cyan-400 transition-[width] duration-150"
                  style={{ width: `${telemetry.mission.progressPct}%` }}
                />
              </div>
            </div>
          )}

          {/* Mission Completed / Failed Banner */}
          {telemetry.mission.phase === 'completed' && !telemetry.race.joined && (() => {
            const idx = MISSIONS.findIndex((m) => m.id === telemetry.mission.missionId);
            const nextMission = MISSIONS[(idx + 1) % MISSIONS.length];
            return (
              <div className="fixed top-16 left-1/2 -translate-x-1/2 z-30 bg-[#090d14]/94 border border-emerald-400/50 rounded-md px-5 py-3 flex flex-wrap items-center justify-center gap-4 shadow-2xl max-w-[92vw]">
                <Trophy className="w-5 h-5 text-amber-400 shrink-0" />
                <div className="text-xs">
                  <div className="font-display text-base font-bold text-white leading-tight">
                    Mission Cleared · {telemetry.mission.title}
                  </div>
                  <div className="text-slate-300 font-mono-tech mt-0.5">
                    {telemetry.mission.elapsedSec.toFixed(1)}s · +{telemetry.mission.rewardCredits} CR
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.startMission(nextMission.id)}
                    className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded cursor-pointer"
                  >
                    Next Mission
                  </button>
                  <button
                    type="button"
                    onClick={() => telemetry.mission.missionId && engineRef.current?.startMission(telemetry.mission.missionId)}
                    className="px-2.5 py-1.5 bg-white/10 hover:bg-white/18 text-white text-xs rounded cursor-pointer"
                  >
                    Retry
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.abortMission()}
                    className="px-2.5 py-1.5 bg-white/6 hover:bg-white/14 text-slate-300 text-xs rounded cursor-pointer"
                  >
                    Free Roam
                  </button>
                </div>
              </div>
            );
          })()}

          {telemetry.mission.phase === 'failed' && !telemetry.race.joined && (
            <div className="fixed top-16 left-1/2 -translate-x-1/2 z-30 bg-[#090d14]/94 border border-rose-400/50 rounded-md px-5 py-3 flex flex-wrap items-center justify-center gap-4 shadow-2xl max-w-[92vw]">
              <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
              <div className="text-xs">
                <div className="font-display text-base font-bold text-white leading-tight">
                  Mission Failed · {telemetry.mission.title}
                </div>
                <div className="text-rose-200/90 font-mono-tech mt-0.5">
                  {telemetry.mission.failReason ?? 'Try again'}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => telemetry.mission.missionId && engineRef.current?.startMission(telemetry.mission.missionId)}
                  className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded cursor-pointer"
                >
                  Retry
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.abortMission()}
                  className="px-2.5 py-1.5 bg-white/10 hover:bg-white/18 text-slate-200 text-xs rounded cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          )}

          {/* Active Race On-Screen HUD (Countdown / Live Strip / Finish Banner) */}
          {telemetry.race.phase === 'countdown' && telemetry.race.joined && (
            <div className="fixed inset-x-0 top-1/4 z-20 pointer-events-none flex flex-col items-center">
              <div className="font-display text-7xl font-bold text-amber-400 drop-shadow-[0_4px_24px_rgba(0,0,0,0.85)]">
                {telemetry.race.countdownSec > 0.3
                  ? Math.ceil(telemetry.race.countdownSec)
                  : 'GO!'}
              </div>
              <div className="mt-1 text-xs font-mono-tech uppercase tracking-[0.2em] text-white/90">
                {telemetry.race.mode === 'robots' ? 'Robot Race' : 'Player Race'} · Grid Ready
              </div>
            </div>
          )}

          {telemetry.race.phase === 'racing' && telemetry.race.joined && (() => {
            const me = telemetry.race.racers.find((r) => r.isMe);
            const distKm = ((me?.distanceM ?? 0) / 1000).toFixed(2);
            const totalKm = (telemetry.race.raceDistanceM / 1000).toFixed(1);
            return (
              <div className="fixed top-4 left-1/2 -translate-x-1/2 z-10 pointer-events-none bg-[#090d14]/86 border border-amber-400/35 rounded-md px-4 py-1.5 flex items-center gap-3 text-xs font-mono-tech">
                <span className="text-amber-400 font-bold text-sm">
                  P{telemetry.race.myPosition}/{telemetry.race.totalRacers}
                </span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="text-white">
                  {distKm} / {totalKm} km
                </span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="text-slate-200">{telemetry.race.elapsedSec.toFixed(1)}s</span>
                {isGoogleSignedIn && (
                  <>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span className={telemetry.googlePowerActive ? 'text-amber-300 font-bold' : 'text-emerald-300'}>
                      {telemetry.googlePowerActive ? 'POWER +1000M ON' : 'Hold P +1000m'}
                    </span>
                  </>
                )}
              </div>
            );
          })()}

          {telemetry.race.phase === 'finished' && telemetry.race.joined && (
            <div className="fixed top-16 left-1/2 -translate-x-1/2 z-20 bg-[#090d14]/92 border border-amber-400/50 rounded-md px-5 py-3 flex items-center gap-4 shadow-2xl">
              <Trophy className="w-5 h-5 text-amber-400 shrink-0" />
              <div className="text-xs">
                <div className="font-display text-base font-bold text-white leading-tight">
                  Finished P{telemetry.race.myPosition} / {telemetry.race.totalRacers}
                </div>
                <div className="text-slate-300 font-mono-tech mt-0.5">
                  Winner: {telemetry.race.winnerName ?? '—'}
                </div>
              </div>
              <div className="flex items-center gap-2 ml-2">
                <button
                  type="button"
                  onClick={() =>
                    telemetry.race.mode === 'robots'
                      ? engineRef.current?.startRobotRace()
                      : engineRef.current?.joinPlayerRace()
                  }
                  className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded cursor-pointer"
                >
                  Race Again
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.leaveRace()}
                  className="px-2.5 py-1.5 bg-white/10 hover:bg-white/16 text-slate-200 text-xs rounded cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          )}

          {/* Bottom-Right Angular Racing Speedometer & Telemetry */}
          <div className="fixed bottom-4 right-4 z-10 pointer-events-none flex flex-col items-end gap-1.5">
            {telemetry.driftScore > 0 && (
              <div className="bg-[#090d14]/88 border border-amber-400/50 rounded-md px-3 py-1 flex items-center gap-2 text-xs font-mono-tech">
                <span className="text-amber-300 font-bold">DRIFT</span>
                <span className="text-white font-semibold">{telemetry.driftScore.toLocaleString()}</span>
                {telemetry.driftCombo > 1 && (
                  <span className="text-cyan-300">x{telemetry.driftCombo}</span>
                )}
              </div>
            )}

            <div className="bg-[#090d14]/84 border border-white/12 rounded-md px-3 sm:px-4 py-2.5 sm:py-3 min-w-[144px] sm:min-w-[176px]">
              <div className="flex items-end justify-between gap-3 sm:gap-4">
                <div>
                  <div className="font-display text-3xl sm:text-4xl font-bold leading-none text-white font-mono-tech">
                    {telemetry.speedKmh}
                  </div>
                  <div className="text-[10px] sm:text-[11px] text-slate-400 mt-1 tracking-wide">KM/H</div>
                </div>
                <div className="text-right">
                  <div className="font-display text-2xl sm:text-3xl font-bold leading-none text-amber-400">
                    {telemetry.gear}
                  </div>
                  <div className="text-[10px] sm:text-[11px] text-slate-400 mt-1">GEAR</div>
                </div>
              </div>

              {/* RPM bar */}
              <div className="mt-2.5 h-1.5 w-full bg-white/10 rounded-xs overflow-hidden">
                <div
                  className="h-full transition-[width] duration-75"
                  style={{
                    width: `${rpmPct}%`,
                    backgroundColor: rpmPct > 84 ? '#ef4444' : rpmPct > 65 ? '#f59e0b' : '#38bdf8',
                  }}
                />
              </div>

              {/* Booster / Altitude & Damage compact text row */}
              <div className="mt-2 flex items-center justify-between text-[11px] font-mono-tech text-slate-300 gap-3">
                {telemetry.altitudeM > 1 ? (
                  <span className="text-sky-300 font-semibold">ALT {telemetry.altitudeM}m</span>
                ) : telemetry.hasBooster ? (
                  <span className={telemetry.boosterActive ? 'text-sky-300 font-semibold' : 'text-slate-300'}>
                    {telemetry.boosterActive ? 'Booster ON' : 'Hold B'}
                  </span>
                ) : (
                  <span className="text-slate-500">Esc pause</span>
                )}
                <span className={telemetry.damage > 45 ? 'text-rose-400' : 'text-slate-400'}>
                  Dmg {telemetry.damage}%
                </span>
              </div>
            </div>
          </div>

          {/* Pause Modal */}
          {paused && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Game paused"
              className="fixed inset-0 z-40 bg-[#05080d]/70 flex items-center justify-center p-4"
            >
              <div className="w-full max-w-xs bg-[#0b1018] border border-white/15 rounded-lg p-6 shadow-2xl flex flex-col gap-3">
                <div className="text-center">
                  <h2 className="font-display text-2xl font-bold tracking-[0.08em] text-white">PAUSED</h2>
                  <p className="text-xs text-slate-400 mt-1 font-mono-tech">
                    {telemetry.biome} · {telemetry.credits.toLocaleString()} CR
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => engineRef.current?.setPaused(false)}
                  className="w-full flex items-center justify-center gap-2 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-semibold text-sm rounded-md cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Resume</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    engineRef.current?.resetCarOnRoad();
                    engineRef.current?.setPaused(false);
                  }}
                  className="w-full flex items-center justify-center gap-2 py-2 bg-white/10 hover:bg-white/16 text-white font-medium text-xs rounded-md cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restart on Road</span>
                </button>
                <button
                  type="button"
                  onClick={handleToggleMute}
                  className="w-full flex items-center justify-center gap-2 py-2 bg-white/6 hover:bg-white/12 text-slate-200 font-medium text-xs rounded-md cursor-pointer"
                >
                  {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  <span>{muted ? 'Unmute Audio' : 'Mute Audio'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.exitToLobby()}
                  className="w-full flex items-center justify-center gap-2 py-2 bg-white/6 hover:bg-rose-500/20 border border-white/10 hover:border-rose-400/40 text-slate-200 hover:text-rose-200 font-medium text-xs rounded-md cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Back to Lobby</span>
                </button>
              </div>
            </div>
          )}

          {/* Collapsible Bottom Control Dock */}
          <ControlDock
            open={dockOpen}
            onToggleOpen={() => setDockOpen((v) => !v)}
            cameraMode={cameraMode}
            onCameraChange={handleCameraChange}
            env={env}
            onEnvChange={handleEnvChange}
            vehicle={vehicle}
            onVehicleChange={handleVehicleChange}
            damage={telemetry.damage}
            onRepair={() => engineRef.current?.repairVehicle()}
            onResetCar={() => engineRef.current?.resetCarOnRoad()}
            graphics={graphics}
            onGraphicsChange={handleGraphicsChange}
            muted={muted}
            onToggleMute={handleToggleMute}
            telemetry={telemetry}
            onJoinRoom={(code) => {
              engineRef.current?.joinRoom(code);
            }}
            onWarpToPlayer={(id) => engineRef.current?.teleportToPlayer(id)}
            onApplyCarPrompt={applyCarPrompt}
            onStartRobotRace={() => engineRef.current?.startRobotRace()}
            onJoinPlayerRace={() => engineRef.current?.joinPlayerRace()}
            onStartPlayerRace={() => engineRef.current?.startPlayerRace()}
            onLeaveRace={() => engineRef.current?.leaveRace()}
            onStartMission={(id) => engineRef.current?.startMission(id)}
            onAbortMission={() => engineRef.current?.abortMission()}
            onPlayHorn={() => engineRef.current?.playHorn()}
            onlineAccounts={onlineAccounts}
            currentUid={currentUid}
            onDriveWithPlayer={handleDriveWithPlayer}
            onInvitePlayerToRace={(target) => void handleInvitePlayerToRace(target)}
            plateNumber={plateNumber}
            onPlateChange={handlePlateChange}
            onPickPhoto={handleOpenPhotoPicker}
            onPastePhoto={() => void handlePastePhotoButton()}
            photoScanning={photoScanning}
          />

          {/* Mobile Touch Controls */}
          {graphics.profile === 'mobile' && (
            <div className="fixed bottom-20 inset-x-3 z-20 flex items-end justify-between pointer-events-none select-none touch-none">
              <div className="flex gap-1.5 pointer-events-auto touch-none">
                <button
                  type="button"
                  aria-label="Steer left"
                  onPointerDown={() => engineRef.current?.setMobileInput({ left: true })}
                  onPointerUp={() => engineRef.current?.setMobileInput({ left: false })}
                  onPointerLeave={() => engineRef.current?.setMobileInput({ left: false })}
                  onPointerCancel={() => engineRef.current?.setMobileInput({ left: false })}
                  className="w-13 h-13 touch-none rounded-md bg-[#090d14]/82 border border-white/15 text-lg font-bold text-white active:bg-amber-500 active:text-slate-950"
                >
                  L
                </button>
                <button
                  type="button"
                  aria-label="Steer right"
                  onPointerDown={() => engineRef.current?.setMobileInput({ right: true })}
                  onPointerUp={() => engineRef.current?.setMobileInput({ right: false })}
                  onPointerLeave={() => engineRef.current?.setMobileInput({ right: false })}
                  onPointerCancel={() => engineRef.current?.setMobileInput({ right: false })}
                  className="w-13 h-13 touch-none rounded-md bg-[#090d14]/82 border border-white/15 text-lg font-bold text-white active:bg-amber-500 active:text-slate-950"
                >
                  R
                </button>
                <div className="flex flex-col gap-1 ml-0.5 touch-none">
                  <button
                    type="button"
                    aria-label="Fly up"
                    onPointerDown={() => engineRef.current?.setMobileInput({ flyUp: true })}
                    onPointerUp={() => engineRef.current?.setMobileInput({ flyUp: false })}
                    onPointerLeave={() => engineRef.current?.setMobileInput({ flyUp: false })}
                    onPointerCancel={() => engineRef.current?.setMobileInput({ flyUp: false })}
                    className="w-11 h-[24px] touch-none rounded bg-[#090d14]/82 border border-sky-400/40 text-[10px] font-bold text-sky-200 active:bg-sky-500 active:text-slate-950"
                  >
                    UP
                  </button>
                  <button
                    type="button"
                    aria-label="Fly down"
                    onPointerDown={() => engineRef.current?.setMobileInput({ flyDown: true })}
                    onPointerUp={() => engineRef.current?.setMobileInput({ flyDown: false })}
                    onPointerLeave={() => engineRef.current?.setMobileInput({ flyDown: false })}
                    onPointerCancel={() => engineRef.current?.setMobileInput({ flyDown: false })}
                    className="w-11 h-[24px] touch-none rounded bg-[#090d14]/82 border border-sky-400/40 text-[10px] font-bold text-sky-200 active:bg-sky-500 active:text-slate-950"
                  >
                    DN
                  </button>
                </div>
              </div>
              <div className="flex gap-1.5 pointer-events-auto touch-none">
                {isGoogleSignedIn && telemetry.race.phase === 'racing' && telemetry.race.joined && (
                  <button
                    type="button"
                    aria-label="Google Race Power"
                    onPointerDown={() => engineRef.current?.setMobileInput({ googlePower: true })}
                    onPointerUp={() => engineRef.current?.setMobileInput({ googlePower: false })}
                    onPointerLeave={() => engineRef.current?.setMobileInput({ googlePower: false })}
                    onPointerCancel={() => engineRef.current?.setMobileInput({ googlePower: false })}
                    className="w-14 h-13 touch-none rounded-md bg-emerald-500/90 border border-emerald-200/60 text-[10px] font-bold text-slate-950 active:bg-emerald-400 leading-tight"
                  >
                    P<br />+1000m
                  </button>
                )}
                {telemetry.hasBooster && (
                  <button
                    type="button"
                    aria-label="Booster"
                    onPointerDown={() => engineRef.current?.setMobileInput({ boost: true })}
                    onPointerUp={() => engineRef.current?.setMobileInput({ boost: false })}
                    onPointerLeave={() => engineRef.current?.setMobileInput({ boost: false })}
                    onPointerCancel={() => engineRef.current?.setMobileInput({ boost: false })}
                    className="w-12 h-13 touch-none rounded-md bg-sky-500/85 border border-sky-300/50 text-[11px] font-bold text-slate-950 active:bg-sky-400"
                  >
                    Boost
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Handbrake drift"
                  onPointerDown={() => engineRef.current?.setMobileInput({ handbrake: true })}
                  onPointerUp={() => engineRef.current?.setMobileInput({ handbrake: false })}
                  onPointerLeave={() => engineRef.current?.setMobileInput({ handbrake: false })}
                  onPointerCancel={() => engineRef.current?.setMobileInput({ handbrake: false })}
                  className="w-11 h-13 touch-none rounded-md bg-[#090d14]/82 border border-amber-400/40 text-[11px] font-bold text-amber-200 active:bg-amber-500 active:text-slate-950"
                >
                  HB
                </button>
                <button
                  type="button"
                  aria-label="Brake or reverse"
                  onPointerDown={() => engineRef.current?.setMobileInput({ brake: true })}
                  onPointerUp={() => engineRef.current?.setMobileInput({ brake: false })}
                  onPointerLeave={() => engineRef.current?.setMobileInput({ brake: false })}
                  onPointerCancel={() => engineRef.current?.setMobileInput({ brake: false })}
                  className="w-13 h-13 touch-none rounded-md bg-[#090d14]/82 border border-rose-400/40 text-[11px] font-semibold text-rose-200 active:bg-rose-500 active:text-white"
                >
                  Brake
                </button>
                <button
                  type="button"
                  aria-label="Accelerate"
                  onPointerDown={() => engineRef.current?.setMobileInput({ throttle: true })}
                  onPointerUp={() => engineRef.current?.setMobileInput({ throttle: false })}
                  onPointerLeave={() => engineRef.current?.setMobileInput({ throttle: false })}
                  onPointerCancel={() => engineRef.current?.setMobileInput({ throttle: false })}
                  className="w-15 h-13 touch-none rounded-md bg-amber-500/90 text-xs font-bold text-slate-950 active:bg-amber-400"
                >
                  Gas
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
