import { useMemo } from 'react';
import { ROAD_SAMPLES, TUNNEL_END_S, TUNNEL_START_S } from '../game/worldMath';
import type { TelemetryData } from '../game/types';

interface MiniMapProps {
  telemetry: TelemetryData;
}

export function MiniMap({ telemetry }: MiniMapProps) {
  const { pathMain, pathTunnel, mapPoint } = useMemo(() => {
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const s of ROAD_SAMPLES) {
      if (s.x < minX) minX = s.x;
      if (s.x > maxX) maxX = s.x;
      if (s.z < minZ) minZ = s.z;
      if (s.z > maxZ) maxZ = s.z;
    }
    const pad = 80;
    const spanX = maxX - minX + pad * 2;
    const spanZ = maxZ - minZ + pad * 2;
    const scale = 128 / Math.max(spanX, spanZ);
    const ox = (128 - (maxX - minX) * scale) / 2 - minX * scale;
    const oz = (128 - (maxZ - minZ) * scale) / 2 - minZ * scale;

    const toSvg = (x: number, z: number) => ({
      x: x * scale + ox,
      y: z * scale + oz,
    });

    const pts: string[] = [];
    const tPts: string[] = [];
    for (let i = 0; i < ROAD_SAMPLES.length; i += 4) {
      const s = ROAD_SAMPLES[i];
      const p = toSvg(s.x, s.z);
      pts.push(`${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`);
      if (s.s >= TUNNEL_START_S && s.s <= TUNNEL_END_S) {
        tPts.push(`${tPts.length === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`);
      }
    }
    pts.push('Z');
    return {
      pathMain: pts.join(' '),
      pathTunnel: tPts.join(' '),
      mapPoint: toSvg,
    };
  }, []);

  const me = mapPoint(telemetry.x, telemetry.z);
  const headingDeg = (telemetry.heading * 180) / Math.PI;
  const missionTarget =
    telemetry.mission.phase === 'active' &&
    telemetry.mission.nextCheckpointX !== null &&
    telemetry.mission.nextCheckpointZ !== null
      ? mapPoint(telemetry.mission.nextCheckpointX, telemetry.mission.nextCheckpointZ)
      : null;

  return (
    <div className="bg-[#090d14]/82 border border-white/12 rounded-md p-2.5 w-[150px] pointer-events-none select-none">
      <div className="flex items-center justify-between text-[11px] text-slate-300 mb-1.5 font-mono-tech">
        <span>Lap {telemetry.lap}</span>
        {missionTarget ? (
          <span className="text-cyan-300">{telemetry.mission.nextCheckpointDistM}m</span>
        ) : (
          <span>{formatLap(telemetry.currentLapSec)}</span>
        )}
      </div>
      <svg viewBox="0 0 128 128" className="w-full h-[128px] overflow-visible">
        <path
          d={pathMain}
          fill="none"
          stroke="rgba(255,255,255,0.28)"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
        <path
          d={pathTunnel}
          fill="none"
          stroke="#f59e0b"
          strokeWidth="3.5"
          strokeDasharray="3 2"
          strokeLinecap="round"
        />

        {/* Active mission checkpoint guide & target diamond */}
        {missionTarget && (
          <g>
            <line
              x1={me.x}
              y1={me.y}
              x2={missionTarget.x}
              y2={missionTarget.y}
              stroke="#22d3ee"
              strokeWidth="1.1"
              strokeDasharray="2.5 2.5"
              opacity="0.7"
            />
            <g transform={`translate(${missionTarget.x}, ${missionTarget.y})`}>
              <polygon points="0,-5 4.5,0 0,5 -4.5,0" fill="#22d3ee" stroke="#090d14" strokeWidth="0.9" />
            </g>
          </g>
        )}

        {/* Remote multiplayer players, AI racing robots & synchronized traffic */}
        {telemetry.remotePlayers.map((rp) => {
          const p = mapPoint(rp.x, rp.z);
          const isRealPlayer = !rp.isTraffic && !rp.isBot && Boolean(rp.name);
          const isBot = Boolean(rp.isBot);
          return (
            <circle
              key={rp.id}
              cx={p.x}
              cy={p.y}
              r={isRealPlayer ? 3.2 : isBot ? 2.5 : 1.4}
              fill={isRealPlayer ? '#34d399' : isBot ? '#38bdf8' : 'rgba(203,213,225,0.45)'}
            />
          );
        })}

        {/* Local player directional chevron */}
        <g transform={`translate(${me.x}, ${me.y}) rotate(${180 - headingDeg})`}>
          <polygon points="0,-5 3.6,3.6 0,1.6 -3.6,3.6" fill="#f59e0b" stroke="#090d14" strokeWidth="0.7" />
        </g>
      </svg>
    </div>
  );
}

function formatLap(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
