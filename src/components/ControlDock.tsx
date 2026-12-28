import { useEffect, useState } from 'react';
import {
  Bell,
  Bot,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  CloudRain,
  Copy,
  Flag,
  ImagePlus,
  Loader2,
  Monitor,
  Palette,
  Play,
  RotateCcw,
  Search,
  Sliders,
  Smartphone,
  Square,
  Target,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import type { OnlinePlayerPresence } from '../services/presenceService';
import { MISSIONS } from '../game/missions';
import {
  CALIPER_PRESETS,
  PAINT_PRESETS,
  RIM_PRESETS,
  SHOWROOM_PRESETS,
  UNDERGLOW_PRESETS,
  type CameraMode,
  type EnvironmentSettings,
  type GraphicsPreset,
  type GraphicsSettings,
  type PaintFinish,
  type PerformanceProfile,
  type SeasonMode,
  type SpoilerStyle,
  type TargetResolution,
  type TelemetryData,
  type VehicleConfig,
  type VehicleShowroomPreset,
  type WeatherMode,
} from '../game/types';

type DockTab = 'missions' | 'race' | 'camera' | 'env' | 'garage' | 'multi' | 'graphics';

interface ControlDockProps {
  open: boolean;
  onToggleOpen: () => void;
  cameraMode: CameraMode;
  onCameraChange: (m: CameraMode) => void;
  env: EnvironmentSettings;
  onEnvChange: (e: EnvironmentSettings) => void;
  vehicle: VehicleConfig;
  onVehicleChange: (v: VehicleConfig) => void;
  damage: number;
  onRepair: () => void;
  onResetCar: () => void;
  graphics: GraphicsSettings;
  onGraphicsChange: (g: GraphicsSettings) => void;
  muted: boolean;
  onToggleMute: () => void;
  telemetry: TelemetryData;
  onJoinRoom: (code: string) => void;
  onWarpToPlayer: (id: string) => void;
  onApplyCarPrompt: (carName: string, modPrompt: string) => void;
  onStartRobotRace: () => void;
  onJoinPlayerRace: () => void;
  onStartPlayerRace: () => void;
  onLeaveRace: () => void;
  onStartMission: (id: string) => void;
  onAbortMission: () => void;
  onPlayHorn: () => void;
  onlineAccounts: OnlinePlayerPresence[];
  currentUid: string | null;
  onDriveWithPlayer: (target: OnlinePlayerPresence) => void;
  onInvitePlayerToRace: (target: OnlinePlayerPresence) => void;
  plateNumber: string;
  onPlateChange: (plate: string) => void;
  onPickPhoto: () => void;
  onPastePhoto: () => void;
  photoScanning: boolean;
}

const CAMERA_MODES: Array<{ id: CameraMode; label: string }> = [
  { id: 'chase', label: 'Chase' },
  { id: 'cockpit', label: 'Cockpit' },
  { id: 'hood', label: 'Hood' },
  { id: 'orbit', label: 'Orbit' },
];

const WEATHER_MODES: Array<{ id: WeatherMode; label: string }> = [
  { id: 'clear', label: 'Clear' },
  { id: 'overcast', label: 'Overcast' },
  { id: 'rain', label: 'Rain' },
  { id: 'storm', label: 'Storm' },
];

const SEASON_MODES: Array<{ id: SeasonMode; label: string }> = [
  { id: 'spring', label: 'Spring' },
  { id: 'summer', label: 'Summer' },
  { id: 'autumn', label: 'Autumn' },
  { id: 'winter', label: 'Winter' },
];

const PRESETS: GraphicsPreset[] = ['low', 'medium', 'high', 'ultra', 'cinematic'];
const RESOLUTIONS: TargetResolution[] = ['1080p', '1440p', '4k', '8k'];
const TIME_PRESETS: Array<{ label: string; hour: number }> = [
  { label: 'Dawn', hour: 6.1 },
  { label: 'Noon', hour: 12.2 },
  { label: 'Sunset', hour: 18.2 },
  { label: 'Night', hour: 22.5 },
];
const SPOILER_STYLES: Array<{ id: SpoilerStyle; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'ducktail', label: 'Ducktail' },
  { id: 'street', label: 'Street' },
  { id: 'gt_wing', label: 'GT Wing' },
];
const SHOWROOM_CATS: Array<'All' | VehicleShowroomPreset['category']> = ['All', 'Car', 'Special', 'Air/Sea'];

function formatTime(hours: number): string {
  const h = Math.floor(hours) % 24;
  const m = Math.floor((hours - Math.floor(hours)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function ControlDock({
  open,
  onToggleOpen,
  cameraMode,
  onCameraChange,
  env,
  onEnvChange,
  vehicle,
  onVehicleChange,
  damage,
  onRepair,
  onResetCar,
  graphics,
  onGraphicsChange,
  muted,
  onToggleMute,
  telemetry,
  onJoinRoom,
  onWarpToPlayer,
  onApplyCarPrompt,
  onStartRobotRace,
  onJoinPlayerRace,
  onStartPlayerRace,
  onLeaveRace,
  onStartMission,
  onAbortMission,
  onPlayHorn,
  onlineAccounts,
  currentUid,
  onDriveWithPlayer,
  onInvitePlayerToRace,
  plateNumber,
  onPlateChange,
  onPickPhoto,
  onPastePhoto,
  photoScanning,
}: ControlDockProps) {
  const [tab, setTab] = useState<DockTab>('garage');
  const [showroomCat, setShowroomCat] = useState<'All' | VehicleShowroomPreset['category']>('All');
  const [roomInput, setRoomInput] = useState(telemetry.roomCode);
  const [copied, setCopied] = useState(false);
  const [carInput, setCarInput] = useState(vehicle.carName);
  const [modInput, setModInput] = useState(vehicle.modPrompt);

  useEffect(() => {
    setCarInput(vehicle.carName);
    setModInput(vehicle.modPrompt);
  }, [vehicle.carName, vehicle.modPrompt]);

  useEffect(() => {
    setRoomInput(telemetry.roomCode);
  }, [telemetry.roomCode]);

  const realPeers = telemetry.remotePlayers.filter((p) => !p.isTraffic && !p.isBot && p.name);
  const botPeers = telemetry.remotePlayers
    .filter((p) => p.isBot && p.name)
    .sort((a, b) => (a.distanceM ?? 0) - (b.distanceM ?? 0));

  const handleCopyInvite = () => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('room', telemetry.roomCode);
      void navigator.clipboard.writeText(url.toString());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard blocked
    }
  };

  return (
    <div
      className={`fixed bottom-4 z-20 flex flex-col pointer-events-auto ${
        open
          ? 'inset-x-2 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 items-center sm:max-w-[min(880px,94vw)]'
          : 'left-3 sm:left-1/2 sm:-translate-x-1/2 items-start sm:items-center'
      }`}
    >
      {/* Collapse / Expand toggle button */}
      <button
        type="button"
        onClick={onToggleOpen}
        className={`flex items-center gap-1.5 px-3 py-1.5 sm:py-1 bg-[#090d14]/88 border border-white/15 text-[11px] font-medium text-slate-200 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          open ? 'border-b-0 rounded-t-md' : 'rounded-md sm:rounded-b-none sm:rounded-t-md sm:border-b-0'
        }`}
        title="Toggle controls (H)"
      >
        {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
        <span>{open ? 'Hide Controls' : 'Show Controls'}</span>
      </button>

      {open && (
        <div className="bg-[#090d14]/90 border border-white/12 rounded-md p-2.5 flex flex-col gap-2.5 shadow-2xl w-full">
          {/* Primary Tab Strip + Quick Actions */}
          <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-2 overflow-x-auto">
            <div className="flex items-center gap-1">
              <TabBtn active={tab === 'missions'} onClick={() => setTab('missions')} icon={<Target className="w-3.5 h-3.5" />} label="Missions" />
              <TabBtn active={tab === 'race'} onClick={() => setTab('race')} icon={<Flag className="w-3.5 h-3.5" />} label="Race" />
              <TabBtn active={tab === 'garage'} onClick={() => setTab('garage')} icon={<Palette className="w-3.5 h-3.5" />} label="Garage" />
              <TabBtn active={tab === 'env'} onClick={() => setTab('env')} icon={<CloudRain className="w-3.5 h-3.5" />} label="World" />
              <TabBtn active={tab === 'camera'} onClick={() => setTab('camera')} icon={<Camera className="w-3.5 h-3.5" />} label="Camera" />
              <TabBtn active={tab === 'multi'} onClick={() => setTab('multi')} icon={<Users className="w-3.5 h-3.5" />} label="Multi" />
              <TabBtn active={tab === 'graphics'} onClick={() => setTab('graphics')} icon={<Sliders className="w-3.5 h-3.5" />} label="Graphics" />
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onPlayHorn}
                className="p-1.5 text-slate-300 hover:text-amber-300 bg-white/5 hover:bg-white/10 rounded transition-colors cursor-pointer"
                title="Honk horn (G)"
                aria-label="Honk horn"
              >
                <Bell className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onResetCar}
                className="flex items-center gap-1 px-2.5 py-1 text-xs text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="Reset vehicle onto highway (R)"
                aria-label="Reset vehicle onto highway"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
              <button
                type="button"
                onClick={onToggleMute}
                className="p-1.5 text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 rounded transition-colors cursor-pointer"
                title={muted ? 'Unmute audio' : 'Mute audio'}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              >
                {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* Missions Tab */}
          {tab === 'missions' && (
            <div className="flex flex-col gap-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-2 text-slate-300">
                  <span className="font-semibold text-white">Open-World Missions</span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="font-mono-tech text-amber-300">
                    {telemetry.mission.completedIds.length}/{MISSIONS.length} cleared
                  </span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="font-mono-tech text-emerald-300">
                    {telemetry.credits.toLocaleString()} CR
                  </span>
                </div>
                {telemetry.mission.phase === 'active' && (
                  <button
                    type="button"
                    onClick={onAbortMission}
                    className="flex items-center gap-1 px-2 py-0.5 bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 rounded cursor-pointer"
                  >
                    <Square className="w-2.5 h-2.5 fill-current" />
                    <span>Abort {telemetry.mission.title}</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-[190px] overflow-y-auto pr-0.5">
                {MISSIONS.map((m) => {
                  const isActive =
                    telemetry.mission.phase === 'active' && telemetry.mission.missionId === m.id;
                  const isDone = telemetry.mission.completedIds.includes(m.id);
                  const bestTime = telemetry.mission.bestTimes[m.id];
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col justify-between gap-1.5 p-2.5 rounded-md border ${
                        isActive
                          ? 'bg-cyan-500/12 border-cyan-400/50'
                          : isDone
                            ? 'bg-emerald-500/8 border-emerald-400/25'
                            : 'bg-white/4 border-white/10'
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-semibold text-white leading-tight">{m.title}</span>
                          {isDone && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-label="Completed" />
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">{m.subtitle}</p>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/8">
                        <div className="font-mono-tech text-[10px] text-slate-300">
                          <span className="text-amber-300">+{m.rewardCredits} CR</span>
                          <span className="text-slate-600 mx-1">·</span>
                          <span>{bestTime !== undefined ? `Best ${bestTime.toFixed(1)}s` : `${m.timeLimitSec}s`}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => onStartMission(m.id)}
                          className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                            isActive
                              ? 'bg-cyan-400 hover:bg-cyan-300 text-slate-950'
                              : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                          }`}
                        >
                          <Play className="w-2.5 h-2.5 fill-current" />
                          <span>{isActive ? 'Restart' : isDone ? 'Replay' : 'Start'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Multiplayer Tab */}
          {tab === 'multi' && (
            <div className="flex flex-col gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-slate-300">
                  {telemetry.wsConnected ? 'Online' : 'Offline Traffic'}
                </span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="font-mono-tech text-emerald-300">
                  {telemetry.playersOnline} {telemetry.playersOnline === 1 ? 'player' : 'players'}
                </span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="font-mono-tech text-sky-300">
                  {telemetry.botsOnline} robots
                </span>

                <div className="flex items-center gap-1.5 ml-auto">
                  <input
                    type="text"
                    value={roomInput}
                    onChange={(e) => setRoomInput(e.target.value.toUpperCase())}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') onJoinRoom(roomInput);
                    }}
                    maxLength={14}
                    placeholder="ROOM"
                    aria-label="Room code"
                    className="bg-white/5 border border-white/15 focus:border-amber-400 outline-none rounded px-2 py-1 text-xs font-mono-tech text-white w-24"
                  />
                  <button
                    type="button"
                    onClick={() => onJoinRoom(roomInput)}
                    className="px-2.5 py-1 bg-white/10 hover:bg-white/18 text-white rounded font-medium whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Join
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyInvite}
                    className="flex items-center gap-1 px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded font-medium whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copied ? 'Copied' : 'Copy Link'}</span>
                  </button>
                </div>
              </div>

              {realPeers.length > 0 && (
                <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-white/8">
                  <span className="text-[11px] text-emerald-400 font-medium">Players:</span>
                  {realPeers.map((p) => (
                    <div key={p.id} className="flex items-center gap-1.5 text-slate-300">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: p.color }}
                      />
                      <span className="font-medium text-white">{p.name}</span>
                      <span className="font-mono-tech text-[11px] text-slate-400">
                        {p.distanceM ?? 0}m
                      </span>
                      <button
                        type="button"
                        onClick={() => onWarpToPlayer(p.id)}
                        className="text-[11px] text-amber-400 hover:text-amber-300 underline cursor-pointer"
                      >
                        Warp
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {botPeers.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 border-t border-white/8">
                  <span className="text-[11px] text-sky-400 font-medium">Robots:</span>
                  {botPeers.slice(0, 6).map((b) => (
                    <div key={b.id} className="flex items-center gap-1.5 text-slate-300">
                      <span
                        className="w-2 h-2 rounded-xs shrink-0"
                        style={{ backgroundColor: b.color }}
                      />
                      <span className="text-slate-200">{b.name}</span>
                      <span className="font-mono-tech text-[11px] text-slate-400">
                        {b.distanceM ?? 0}m
                      </span>
                      <button
                        type="button"
                        onClick={() => onWarpToPlayer(b.id)}
                        className="text-[11px] text-sky-400 hover:text-sky-300 underline cursor-pointer"
                      >
                        Warp
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {onlineAccounts.filter((p) => p.uid !== currentUid).length > 0 && (
                <div className="flex flex-col gap-1.5 pt-1.5 border-t border-white/8">
                  <span className="text-[11px] text-amber-300 font-medium">
                    Online Accounts (All Devices):
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {onlineAccounts
                      .filter((p) => p.uid !== currentUid)
                      .map((p) => (
                        <div
                          key={p.uid}
                          className="flex items-center gap-2 bg-white/5 border border-white/10 rounded px-2.5 py-1.5"
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-xs shrink-0"
                            style={{ backgroundColor: p.vehicleColor }}
                            title={p.vehicleName}
                          />
                          <div className="flex items-center gap-1.5">
                            <span className="font-medium text-white">{p.displayName}</span>
                            {p.device === 'mobile' ? (
                              <Smartphone className="w-3 h-3 text-slate-400" aria-label="Mobile" />
                            ) : (
                              <Monitor className="w-3 h-3 text-slate-400" aria-label="PC" />
                            )}
                            <span className="text-[10px] font-mono-tech text-slate-400 uppercase">
                              {p.status} · {p.roomCode}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onDriveWithPlayer(p)}
                            className="px-2 py-0.5 bg-white/10 hover:bg-white/18 text-slate-100 rounded text-[11px] font-medium cursor-pointer"
                          >
                            Drive
                          </button>
                          <button
                            type="button"
                            onClick={() => onInvitePlayerToRace(p)}
                            className="px-2 py-0.5 bg-amber-500/90 hover:bg-amber-400 text-slate-950 rounded text-[11px] font-semibold cursor-pointer"
                          >
                            Race
                          </button>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {realPeers.length === 0 && onlineAccounts.filter((p) => p.uid !== currentUid).length === 0 && (
                <div className="text-[11px] text-slate-400 pt-1 border-t border-white/8">
                  {currentUid
                    ? 'No other signed-in players are online right now — share your link to drive and race together.'
                    : 'Sign in with Google or Guest in the lobby to see online players across devices and invite them to race.'}
                </div>
              )}
            </div>
          )}

          {/* Race Tab: Two Modes — Race Robots & Race Players */}
          {tab === 'race' && (
            <div className="flex flex-col gap-2 text-xs">
              {telemetry.race.phase === 'idle' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onStartRobotRace}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-sky-500/14 hover:bg-sky-500/24 border border-sky-400/40 rounded-md text-left transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      <Bot className="w-4 h-4 text-sky-300 shrink-0" />
                      <div>
                        <div className="font-semibold text-white">Race vs Robots</div>
                        <div className="text-[11px] text-slate-300">
                          1.8 km sprint against 4 AI racers
                        </div>
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold text-sky-300 whitespace-nowrap">
                      Start
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={onJoinPlayerRace}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-emerald-500/14 hover:bg-emerald-500/24 border border-emerald-400/40 rounded-md text-left transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      <Users className="w-4 h-4 text-emerald-300 shrink-0" />
                      <div>
                        <div className="font-semibold text-white">Race vs Players</div>
                        <div className="text-[11px] text-slate-300">
                          Live grid race · {telemetry.playersOnline} online
                        </div>
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold text-emerald-300 whitespace-nowrap">
                      Join
                    </span>
                  </button>
                </div>
              )}

              {telemetry.race.phase === 'lobby' && (
                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Users className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="font-semibold text-white">Player Race Lobby</span>
                      <span className="font-mono-tech text-[11px] text-emerald-300">
                        {telemetry.race.totalRacers} joined
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {!telemetry.race.joined ? (
                        <button
                          type="button"
                          onClick={onJoinPlayerRace}
                          className="px-2.5 py-1 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold rounded cursor-pointer"
                        >
                          Join Grid
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={onStartPlayerRace}
                          className="px-3 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold rounded cursor-pointer"
                        >
                          Start Race
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleCopyInvite}
                        className="flex items-center gap-1 px-2.5 py-1 bg-white/10 hover:bg-white/16 text-white rounded cursor-pointer"
                      >
                        {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        <span>{copied ? 'Copied' : 'Invite'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={onLeaveRace}
                        className="px-2.5 py-1 bg-white/5 hover:bg-white/12 text-slate-300 rounded cursor-pointer"
                      >
                        Leave
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 pt-1 border-t border-white/8">
                    {telemetry.race.racers.map((r) => (
                      <div key={r.id} className="flex items-center gap-1.5 text-slate-200">
                        <span
                          className="w-2.5 h-2.5 rounded-xs border border-white/25"
                          style={{ backgroundColor: r.color }}
                        />
                        <span>{r.name}{r.isMe ? ' (You)' : ''}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {(telemetry.race.phase === 'countdown' || telemetry.race.phase === 'racing') && (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Flag className="w-3.5 h-3.5 text-amber-400" />
                      <span className="font-semibold text-white">
                        {telemetry.race.mode === 'robots' ? 'Robot Race' : 'Player Race'}
                      </span>
                      <span className="font-mono-tech text-amber-300 font-semibold">
                        P{telemetry.race.myPosition}/{telemetry.race.totalRacers}
                      </span>
                      <span className="font-mono-tech text-slate-300">
                        {telemetry.race.phase === 'countdown'
                          ? `Starts in ${Math.ceil(telemetry.race.countdownSec)}`
                          : `${telemetry.race.elapsedSec.toFixed(1)}s`}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={onLeaveRace}
                      className="px-2.5 py-1 bg-white/8 hover:bg-white/14 text-slate-200 rounded cursor-pointer"
                    >
                      Leave Race
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 border-t border-white/8 font-mono-tech text-[11px]">
                    {telemetry.race.racers.slice(0, 5).map((r) => (
                      <div
                        key={r.id}
                        className={`flex items-center gap-1.5 ${r.isMe ? 'text-amber-300 font-semibold' : 'text-slate-300'}`}
                      >
                        <span className="text-slate-500">#{r.position}</span>
                        <span
                          className="w-2 h-2 rounded-xs"
                          style={{ backgroundColor: r.color }}
                        />
                        <span>{r.name}</span>
                        <span className="text-slate-400">
                          {r.finished && r.finishTimeSec !== null ? `${r.finishTimeSec}s` : `${r.distanceM}m`}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {telemetry.race.phase === 'finished' && (
                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Trophy className="w-4 h-4 text-amber-400" />
                      <span className="font-semibold text-white">
                        Winner: {telemetry.race.winnerName ?? 'Finished'}
                      </span>
                      <span className="font-mono-tech text-amber-300">
                        You finished P{telemetry.race.myPosition}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={
                          telemetry.race.mode === 'robots' ? onStartRobotRace : onJoinPlayerRace
                        }
                        className="px-3 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold rounded cursor-pointer"
                      >
                        Race Again
                      </button>
                      <button
                        type="button"
                        onClick={onLeaveRace}
                        className="px-2.5 py-1 bg-white/8 hover:bg-white/14 text-slate-200 rounded cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 border-t border-white/8 font-mono-tech text-[11px]">
                    {telemetry.race.racers.slice(0, 5).map((r) => (
                      <div
                        key={r.id}
                        className={`flex items-center gap-1.5 ${r.isMe ? 'text-amber-300 font-semibold' : 'text-slate-300'}`}
                      >
                        <span>#{r.position}</span>
                        <span>{r.name}</span>
                        <span className="text-slate-400">
                          {r.finishTimeSec !== null ? `${r.finishTimeSec}s` : `${r.distanceM}m`}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Active Tab Content */}
          {tab === 'camera' && (
            <div className="flex flex-wrap items-center gap-2">
              {CAMERA_MODES.map((m) => (
                <SegBtn key={m.id} active={cameraMode === m.id} onClick={() => onCameraChange(m.id)}>
                  {m.label}
                </SegBtn>
              ))}
              <span className="text-[11px] text-slate-400 ml-auto hidden sm:inline">
                Press C to cycle view · Drag to orbit
              </span>
            </div>
          )}

          {tab === 'env' && (
            <div className="flex flex-col gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <div className="flex items-center gap-1">
                  {WEATHER_MODES.map((w) => (
                    <SegBtn
                      key={w.id}
                      active={env.weather === w.id}
                      onClick={() => onEnvChange({ ...env, weather: w.id })}
                    >
                      {w.label}
                    </SegBtn>
                  ))}
                </div>

                <div className="h-4 w-px bg-white/12 hidden sm:block" />

                <div className="flex items-center gap-1">
                  {SEASON_MODES.map((s) => (
                    <SegBtn
                      key={s.id}
                      active={env.season === s.id}
                      onClick={() => onEnvChange({ ...env, season: s.id })}
                    >
                      {s.label}
                    </SegBtn>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-white/8">
                <div className="flex items-center gap-1">
                  {TIME_PRESETS.map((tp) => (
                    <SegBtn
                      key={tp.label}
                      active={!env.autoTime && Math.abs(env.timeOfDay - tp.hour) < 0.7}
                      onClick={() => onEnvChange({ ...env, timeOfDay: tp.hour, autoTime: false })}
                    >
                      {tp.label}
                    </SegBtn>
                  ))}
                </div>

                <div className="flex items-center gap-2.5 ml-auto">
                  <span className="font-mono-tech text-[11px] text-slate-300 w-10 text-right">
                    {formatTime(env.timeOfDay)}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={24}
                    step={0.1}
                    value={env.timeOfDay}
                    onChange={(e) =>
                      onEnvChange({ ...env, timeOfDay: Number(e.target.value), autoTime: false })
                    }
                    className="nexus-slider w-28"
                    aria-label="Time of day"
                  />
                  <SegBtn
                    active={env.autoTime}
                    onClick={() => onEnvChange({ ...env, autoTime: !env.autoTime })}
                  >
                    Cycle
                  </SegBtn>
                </div>
              </div>
            </div>
          )}

          {tab === 'garage' && (
            <div className="flex flex-col gap-2 text-xs max-h-[240px] overflow-y-auto pr-0.5">
              {/* Showroom quick-picker */}
              <div className="flex flex-col gap-1.5 pb-1.5 border-b border-white/8">
                <div className="flex items-center gap-1 overflow-x-auto">
                  {SHOWROOM_CATS.map((cat) => (
                    <SegBtn key={cat} active={showroomCat === cat} onClick={() => setShowroomCat(cat)}>
                      {cat}
                    </SegBtn>
                  ))}
                  <span className="text-[11px] text-slate-400 ml-auto hidden sm:inline">
                    {SHOWROOM_PRESETS.length} instant presets
                  </span>
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {SHOWROOM_PRESETS.filter((p) => showroomCat === 'All' || p.category === showroomCat).map((p) => {
                    const selected = vehicle.carName.toLowerCase() === p.carName.toLowerCase();
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => onApplyCarPrompt(p.carName, p.modPrompt)}
                        className={`px-2 py-1 rounded text-[11px] font-medium whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                            : 'bg-white/5 border-white/10 text-slate-200 hover:bg-white/12'
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[140px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={carInput}
                    onChange={(e) => setCarInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') onApplyCarPrompt(carInput, modInput);
                    }}
                    placeholder="Car name (e.g. Porsche 911, G-Wagon)"
                    aria-label="Vehicle name"
                    className="w-full bg-white/5 border border-white/15 focus:border-amber-400 outline-none rounded pl-8 pr-2.5 py-1.5 text-xs text-white placeholder:text-slate-500"
                  />
                </div>
                <div className="relative flex-[1.2] min-w-[160px]">
                  <Wrench className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={modInput}
                    onChange={(e) => setModInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') onApplyCarPrompt(carInput, modInput);
                    }}
                    placeholder="Mods (e.g. matte black widebody neon)"
                    aria-label="Vehicle modifications"
                    className="w-full bg-white/5 border border-white/15 focus:border-amber-400 outline-none rounded pl-8 pr-2.5 py-1.5 text-xs text-white placeholder:text-slate-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => onApplyCarPrompt(carInput, modInput)}
                  className="flex items-center gap-1 px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Search className="w-3 h-3" />
                  <span>Apply</span>
                </button>
                <button
                  type="button"
                  disabled={photoScanning}
                  onClick={onPickPhoto}
                  title="Upload vehicle photo"
                  className="flex items-center gap-1 px-2.5 py-1.5 bg-white/8 hover:bg-white/16 disabled:opacity-60 border border-white/15 text-slate-100 font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {photoScanning ? (
                    <Loader2 className="w-3 h-3 animate-spin text-amber-400" />
                  ) : (
                    <ImagePlus className="w-3 h-3 text-amber-400" />
                  )}
                  <span>{photoScanning ? 'Scanning' : 'Photo'}</span>
                </button>
                <button
                  type="button"
                  disabled={photoScanning}
                  onClick={onPastePhoto}
                  title="Paste vehicle photo (Ctrl+V)"
                  className="flex items-center gap-1 px-2.5 py-1.5 bg-white/8 hover:bg-white/16 disabled:opacity-60 border border-white/15 text-slate-100 font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ClipboardPaste className="w-3 h-3 text-sky-300" />
                  <span>Paste</span>
                </button>
              </div>

              {/* Paint, Finish, Rims, Plate & Repair */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-1.5 border-t border-white/8">
                <div className="flex items-center gap-1" role="group" aria-label="Paint colors">
                  {PAINT_PRESETS.map((p) => (
                    <button
                      key={p.hex}
                      type="button"
                      onClick={() => onVehicleChange({ ...vehicle, paintColor: p.hex })}
                      title={`Paint: ${p.name}`}
                      aria-label={`Paint ${p.name}`}
                      className={`w-5 h-5 rounded-sm border transition-transform cursor-pointer ${
                        vehicle.paintColor.toLowerCase() === p.hex.toLowerCase()
                          ? 'border-amber-400 scale-110'
                          : 'border-white/25 hover:scale-105'
                      }`}
                      style={{ backgroundColor: p.hex }}
                    />
                  ))}
                </div>

                <div className="flex items-center gap-1">
                  {(['metallic', 'matte', 'chrome'] as PaintFinish[]).map((f) => (
                    <SegBtn
                      key={f}
                      active={vehicle.finish === f}
                      onClick={() => onVehicleChange({ ...vehicle, finish: f })}
                    >
                      {f[0].toUpperCase() + f.slice(1)}
                    </SegBtn>
                  ))}
                </div>

                <div className="flex items-center gap-1" role="group" aria-label="Rim colors">
                  {RIM_PRESETS.map((r) => (
                    <button
                      key={r.hex}
                      type="button"
                      onClick={() => onVehicleChange({ ...vehicle, rimColor: r.hex })}
                      title={`Rim: ${r.name}`}
                      aria-label={`Rim ${r.name}`}
                      className={`w-5 h-5 rounded-full border cursor-pointer ${
                        vehicle.rimColor.toLowerCase() === r.hex.toLowerCase()
                          ? 'border-amber-400 scale-110'
                          : 'border-white/25'
                      }`}
                      style={{ backgroundColor: r.hex }}
                    />
                  ))}
                </div>

                <label className="flex items-center gap-1.5 text-[11px] text-slate-300">
                  <span className="text-slate-400">Plate</span>
                  <input
                    type="text"
                    value={plateNumber}
                    onChange={(e) => onPlateChange(e.target.value.toUpperCase())}
                    maxLength={12}
                    placeholder="KL 01 NX 1"
                    aria-label="Number plate"
                    className="w-24 bg-slate-100 text-slate-950 font-mono-tech font-bold text-[11px] tracking-wider uppercase rounded px-2 py-0.5 border border-slate-300 focus:border-amber-400 outline-none placeholder:text-slate-500"
                  />
                </label>

                <button
                  type="button"
                  onClick={onRepair}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ml-auto cursor-pointer ${
                    damage > 2
                      ? 'bg-amber-500/90 text-slate-950 hover:bg-amber-400'
                      : 'bg-white/5 text-slate-400 hover:bg-white/10 hover:text-slate-200'
                  }`}
                >
                  <Wrench className="w-3 h-3" />
                  <span>{damage > 2 ? `Repair (${damage}%)` : 'Repaired'}</span>
                </button>
              </div>

              {/* Aero, Stance, Calipers & Underglow */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-1.5 border-t border-white/8">
                <div className="flex items-center gap-1">
                  {SPOILER_STYLES.map((sp) => (
                    <SegBtn
                      key={sp.id}
                      active={vehicle.spoilerStyle === sp.id}
                      onClick={() =>
                        onVehicleChange({
                          ...vehicle,
                          spoilerStyle: sp.id,
                          hasSpoiler: sp.id !== 'none',
                        })
                      }
                    >
                      {sp.label}
                    </SegBtn>
                  ))}
                </div>

                <div className="flex items-center gap-1">
                  <SegBtn
                    active={vehicle.widebody}
                    onClick={() => onVehicleChange({ ...vehicle, widebody: !vehicle.widebody })}
                  >
                    Widebody
                  </SegBtn>
                  <SegBtn
                    active={vehicle.carbonHood}
                    onClick={() => onVehicleChange({ ...vehicle, carbonHood: !vehicle.carbonHood })}
                  >
                    Carbon Hood
                  </SegBtn>
                  <SegBtn
                    active={vehicle.racingStripes}
                    onClick={() => onVehicleChange({ ...vehicle, racingStripes: !vehicle.racingStripes })}
                  >
                    Stripes
                  </SegBtn>
                  <SegBtn
                    active={vehicle.hasBooster}
                    onClick={() => onVehicleChange({ ...vehicle, hasBooster: !vehicle.hasBooster })}
                  >
                    Booster
                  </SegBtn>
                </div>

                <div className="flex items-center gap-1">
                  {[
                    { label: 'Low', val: -0.07 },
                    { label: 'Stock', val: 0 },
                    { label: 'Lift', val: 0.12 },
                  ].map((st) => (
                    <SegBtn
                      key={st.label}
                      active={Math.abs(vehicle.rideHeightOffset - st.val) < 0.03}
                      onClick={() => onVehicleChange({ ...vehicle, rideHeightOffset: st.val })}
                    >
                      {st.label}
                    </SegBtn>
                  ))}
                </div>

                <div className="flex items-center gap-1" role="group" aria-label="Brake caliper colors">
                  <span className="text-[10px] text-slate-400 mr-0.5">Cal</span>
                  {CALIPER_PRESETS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      onClick={() => onVehicleChange({ ...vehicle, caliperColor: c.hex })}
                      title={`Caliper: ${c.name}`}
                      aria-label={`Caliper ${c.name}`}
                      className={`w-4 h-4 rounded-full border cursor-pointer ${
                        vehicle.caliperColor.toLowerCase() === c.hex.toLowerCase()
                          ? 'border-amber-400 scale-110'
                          : 'border-white/25'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  ))}
                </div>

                <div className="flex items-center gap-1" role="group" aria-label="Underglow neon colors">
                  <span className="text-[10px] text-slate-400 mr-0.5">Glow</span>
                  {UNDERGLOW_PRESETS.map((g) => {
                    const active = (vehicle.underglowColor ?? null) === g.hex;
                    return (
                      <button
                        key={g.name}
                        type="button"
                        onClick={() => onVehicleChange({ ...vehicle, underglowColor: g.hex })}
                        title={`Underglow: ${g.name}`}
                        aria-label={`Underglow ${g.name}`}
                        className={`w-4 h-4 rounded-sm border cursor-pointer ${
                          active ? 'border-amber-400 scale-110' : 'border-white/25'
                        }`}
                        style={{
                          backgroundColor: g.hex ?? '#0f172a',
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'graphics' && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
              <div className="flex items-center gap-1">
                {PRESETS.map((p) => (
                  <SegBtn
                    key={p}
                    active={graphics.preset === p}
                    onClick={() => onGraphicsChange({ ...graphics, preset: p })}
                  >
                    {p[0].toUpperCase() + p.slice(1)}
                  </SegBtn>
                ))}
              </div>

              <div className="h-4 w-px bg-white/12 hidden sm:block" />

              <div className="flex items-center gap-1">
                {(['pc', 'mobile'] as PerformanceProfile[]).map((pr) => (
                  <SegBtn
                    key={pr}
                    active={graphics.profile === pr}
                    onClick={() => onGraphicsChange({ ...graphics, profile: pr })}
                  >
                    {pr === 'pc' ? 'PC' : 'Mobile'}
                  </SegBtn>
                ))}
              </div>

              {graphics.profile === 'pc' && (
                <div className="flex items-center gap-1 ml-auto">
                  {RESOLUTIONS.map((res) => (
                    <SegBtn
                      key={res}
                      active={graphics.targetResolution === res}
                      onClick={() => onGraphicsChange({ ...graphics, targetResolution: res })}
                    >
                      {res.toUpperCase()}
                    </SegBtn>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function TabBtn({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
        active
          ? 'bg-amber-500 text-slate-950'
          : 'text-slate-300 hover:text-white hover:bg-white/8'
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

function SegBtn({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
        active
          ? 'bg-white/18 text-amber-300 border border-amber-400/50'
          : 'bg-white/5 text-slate-300 border border-transparent hover:bg-white/10 hover:text-white'
      }`}
    >
      {children}
    </button>
  );
}
