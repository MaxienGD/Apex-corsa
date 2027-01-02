import React, { useEffect, useRef, useState } from 'react';
import { Aperture, Camera, Music, Pause, RotateCcw, Route, Volume2, VolumeX, Wrench, Zap } from 'lucide-react';
import { formatDelta, formatLapTime } from '../game/physics';
import { formatStopTime } from '../game/pitStrategy';
import { formatPerfDelta, getTimeOfDayPerformance } from '../game/timeOfDay';
import { computeShiftLights, detectShiftDirection, ShiftDirection } from '../game/shiftLights';
import { COMPOUND_META, HudSnapshot, StandingEntry, TireCompound } from '../game/types';
import { PitStrategyPanel } from './PitStrategyPanel';
import { TouchSteering } from './TouchSteering';
import { VisorRainOverlay } from './VisorRainOverlay';

interface RaceHudProps {
  hud: HudSnapshot;
  circuitName: string;
  storySceneBanner?: {
    episodeLabel: string;
    visualCue: string;
    briefingLine?: string;
    objectiveText?: string;
    julianStartPos?: number;
    loyalty?: number;
    respect?: number;
  } | null;
  onPause: () => void;
  onReset: () => void;
  onToggleMute: () => void;
  onToggleMusic: () => void;
  onCycleCamera: () => void;
  onSkipIntro: () => void;
  onToggleAssists: () => void;
  onOpenPhotoMode?: () => void;
  onTogglePitMenu: () => void;
  onChangePitStrategy: (partial: { compound?: TireCompound; frontWing?: number; rearWing?: number }) => void;
  onToggleBoxQueued: () => void;
  onToggleGhost?: () => void;
  onToggleRacingLine?: () => void;
  onTouchInput: (input: { throttle?: number; brake?: number; steer?: number; drs?: boolean; ers?: boolean }) => void;
}

function tireTempColor(temp: number): string {
  if (temp < 72) return '#38bdf8';
  if (temp < 84) return '#84cc16';
  if (temp <= 106) return '#22c55e';
  if (temp <= 118) return '#f59e0b';
  return '#ef4444';
}

function formatF1Timer(ms: number): string {
  const safe = Math.max(0, ms);
  if (safe < 60000) {
    const secs = Math.floor(safe / 1000);
    const millis = Math.floor(safe % 1000);
    return `${secs}.${millis.toString().padStart(3, '0')}`;
  }
  return formatLapTime(safe);
}

function getRollingStandings(standings: StandingEntry[], windowSize = 5): StandingEntry[] {
  if (standings.length <= windowSize) return standings;
  const playerIdx = standings.findIndex((s) => s.isPlayer);
  if (playerIdx < 0) return standings.slice(0, windowSize);
  const half = Math.floor(windowSize / 2);
  let start = playerIdx - half;
  if (start < 0) start = 0;
  if (start + windowSize > standings.length) start = standings.length - windowSize;
  return standings.slice(start, start + windowSize);
}

const CAMERA_LABELS: Record<HudSnapshot['cameraMode'], string> = {
  chase: 'Chase',
  tcam: 'T-Cam',
  cockpit: 'Halo',
  far: 'Far',
};

const TIRE_LABELS = ['FL', 'FR', 'RL', 'RR'] as const;

const CompoundBadge: React.FC<{ compound: TireCompound; size?: 'sm' | 'md' }> = ({ compound, size = 'sm' }) => {
  const meta = COMPOUND_META[compound];
  const dims = size === 'sm' ? 'w-[14px] h-[14px] text-[8.5px]' : 'w-[18px] h-[18px] text-[10px]';
  return (
    <span
      className={`${dims} rounded-full inline-flex items-center justify-center font-display font-bold leading-none shrink-0 bg-[#10141c]/90`}
      style={{
        border: `1.5px solid ${meta.color}`,
        color: meta.color,
      }}
    >
      {meta.short}
    </span>
  );
};

function useViewportProfile() {
  const getProfile = () => {
    if (typeof window === 'undefined') {
      return { isShortLandscape: false, isPortraitNarrow: false, showTouchControls: false };
    }
    const w = window.innerWidth;
    const h = window.innerHeight;
    const isShortLandscape = h <= 520 && w > h;
    const isPortraitNarrow = w < 640 && h >= w;
    const isTouchCapable =
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0 ||
      (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    const showTouchControls = isTouchCapable || isShortLandscape || w < 768;
    return { isShortLandscape, isPortraitNarrow, showTouchControls };
  };

  const [profile, setProfile] = useState(getProfile);

  useEffect(() => {
    const update = () => setProfile(getProfile());
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  return profile;
}

type TowerMode = 'rolling' | 'full' | 'collapsed';

export const RaceHud: React.FC<RaceHudProps> = ({
  hud,
  circuitName,
  storySceneBanner,
  onPause,
  onReset,
  onToggleMute,
  onToggleMusic,
  onCycleCamera,
  onSkipIntro,
  onToggleAssists,
  onOpenPhotoMode,
  onTogglePitMenu,
  onChangePitStrategy,
  onToggleBoxQueued,
  onToggleGhost,
  onToggleRacingLine,
  onTouchInput,
}) => {
  const { isShortLandscape, isPortraitNarrow, showTouchControls } = useViewportProfile();
  const [towerMode, setTowerMode] = useState<TowerMode>(() =>
    typeof window !== 'undefined' && window.innerWidth < 640 && window.innerHeight >= window.innerWidth
      ? 'collapsed'
      : 'rolling'
  );

  // Keep narrow portrait clean on dynamic resize/rotation without clipping the top bar
  useEffect(() => {
    if (isPortraitNarrow) {
      setTowerMode('collapsed');
    } else {
      setTowerMode((m) => (m === 'collapsed' ? 'rolling' : m));
    }
  }, [isPortraitNarrow]);

  const prevGearRef = useRef<number>(hud.gear);
  const shiftTimerRef = useRef<number>(0);
  const [shiftFlash, setShiftFlash] = useState<{ dir: Exclude<ShiftDirection, null>; seq: number } | null>(null);

  useEffect(() => {
    const prev = prevGearRef.current;
    const next = hud.gear;
    prevGearRef.current = next;
    const dir = detectShiftDirection(prev, next);
    if (!dir) return;
    window.clearTimeout(shiftTimerRef.current);
    setShiftFlash((curr) => ({ dir, seq: (curr?.seq ?? 0) + 1 }));
    shiftTimerRef.current = window.setTimeout(() => {
      setShiftFlash(null);
    }, dir === 'up' ? 250 : 215);
  }, [hud.gear]);

  useEffect(() => {
    return () => {
      window.clearTimeout(shiftTimerRef.current);
    };
  }, []);

  const [gasActive, setGasActive] = useState(false);
  const [brkActive, setBrkActive] = useState(false);
  const [ersActive, setErsActive] = useState(false);
  const [drsActive, setDrsActive] = useState(false);

  // Track position & lap changes to trigger crisp broadcast gain/drop & lap-start pulses
  const prevPosRef = useRef<number>(hud.position);
  const [posChange, setPosChange] = useState<{ dir: 'up' | 'down'; seq: number } | null>(null);
  const prevLapRef = useRef<number>(hud.lap);
  const [lapSeq, setLapSeq] = useState(0);

  useEffect(() => {
    if (prevPosRef.current !== hud.position) {
      const dir: 'up' | 'down' = hud.position < prevPosRef.current ? 'up' : 'down';
      prevPosRef.current = hud.position;
      setPosChange((curr) => ({ dir, seq: (curr?.seq ?? 0) + 1 }));
    }
  }, [hud.position]);

  useEffect(() => {
    if (prevLapRef.current !== hud.lap) {
      prevLapRef.current = hud.lap;
      setLapSeq((s) => s + 1);
    }
  }, [hud.lap]);

  const cycleTowerMode = () => {
    setTowerMode((m) => (m === 'rolling' ? 'full' : m === 'full' ? 'collapsed' : 'rolling'));
  };

  const minimapPts = hud.minimapPoints;
  const buildSlicePath = (startIdx: number, endIdx: number) => {
    if (minimapPts.length < 2) return '';
    const coords: string[] = [];
    for (let i = startIdx; i <= endIdx; i++) {
      const p = minimapPts[i % minimapPts.length];
      coords.push(`${coords.length === 0 ? 'M' : 'L'} ${(12 + p.x * 76).toFixed(1)} ${(12 + p.z * 76).toFixed(1)}`);
    }
    return coords.join(' ');
  };

  const s1End = Math.floor(minimapPts.length / 3);
  const s2End = Math.floor((minimapPts.length * 2) / 3);
  const minimapPath = minimapPts.length >= 2 ? `${buildSlicePath(0, minimapPts.length - 1)} Z` : '';
  const s1Path = buildSlicePath(0, s1End);
  const s2Path = buildSlicePath(s1End, s2End);
  const s3Path = buildSlicePath(s2End, minimapPts.length);

  const sf0 = minimapPts[0];
  const sf1 = minimapPts[1] ?? sf0;
  let sfLine = { x1: 50, y1: 50, x2: 50, y2: 50, nx: 0, nz: 0 };
  if (sf0 && sf1) {
    const dx = sf1.x - sf0.x;
    const dz = sf1.z - sf0.z;
    const len = Math.hypot(dx, dz) || 1;
    const nx = (-dz / len) * 5.2;
    const nz = (dx / len) * 5.2;
    const cx = 12 + sf0.x * 76;
    const cy = 12 + sf0.z * 76;
    sfLine = { x1: cx - nx, y1: cy - nz, x2: cx + nx, y2: cy + nz, nx, nz };
  }

  // Forward world vector is (sin(h), cos(h)), SVG Y increases downward, chevron points UP at 0 deg
  const playerChevronDeg = 180 - (hud.playerMapPos.heading * 180) / Math.PI;
  const shortCircuitLabel = /autodromo nazionale/i.test(circuitName)
    ? 'MONZA'
    : /mugello/i.test(circuitName)
    ? 'MUGELLO'
    : /nordschleife/i.test(circuitName)
    ? 'NORDSCHLEIFE'
    : /24h combined/i.test(circuitName)
    ? '24H COMBINED'
    : /südschleife|sudschleife/i.test(circuitName)
    ? 'SÜDSCHLEIFE'
    : /betonschleife/i.test(circuitName)
    ? 'BETONSCHLEIFE'
    : /gesamtstrecke/i.test(circuitName)
    ? 'GESAMTSTRECKE'
    : /nürburgring gp sprint|nurburgring gp sprint/i.test(circuitName)
    ? 'NÜRB SPRINT'
    : /nürburgring|nurburgring/i.test(circuitName)
    ? 'NÜRB GP'
    : circuitName
        .replace(/Grand Prix|Circuit de|Circuit|Street|Park|International/gi, '')
        .trim()
        .slice(0, 14)
        .toUpperCase();

  const shiftLights = computeShiftLights(hud.rpm, hud.gear);
  const displayRpm = Math.round(3500 + hud.rpm * 11500);
  const ersPct = Math.round(hud.ers * 100);
  const visibleRows =
    towerMode === 'collapsed'
      ? []
      : towerMode === 'full'
      ? hud.standings
      : getRollingStandings(hud.standings, isShortLandscape ? 3 : 5);

  const renderMinimap = (sizeClass: string, compactMap = false) => (
    <div
      className={`${sizeClass} anim-minimap-in pointer-events-none select-none shrink-0 f1-tower-main rounded-[4px] border border-white/18 flex flex-col overflow-hidden shadow-[0_8px_24px_rgba(0,0,0,0.55)]`}
    >
      {!compactMap && (
        <div className="flex items-center justify-between gap-1 px-2 py-[3px] border-b border-white/10 bg-black/30">
          <div className="flex items-center gap-1 min-w-0">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
            <span className="font-display font-bold text-[9px] tracking-[0.14em] text-slate-200 truncate">
              {shortCircuitLabel || 'TRACK'}
            </span>
          </div>
          <div className="flex items-center gap-[3px] font-display font-bold text-[7.5px] tracking-wider shrink-0">
            <span className="text-red-400">S1</span>
            <span className="text-sky-400">S2</span>
            <span className="text-amber-400">S3</span>
          </div>
        </div>
      )}
      <div className="relative flex-1 p-1">
        <svg viewBox="0 0 100 100" className="w-full h-full overflow-visible">
          {/* Subtle Port Hercule turquoise harbor bay backdrop for Circuit de Monaco */}
          {/monaco/i.test(circuitName) && (
            <path
              d="M 52,50 L 90,52 L 90,90 L 40,90 L 32,78 L 48,60 Z"
              fill="rgba(14, 165, 233, 0.16)"
              stroke="rgba(56, 189, 248, 0.28)"
              strokeWidth="0.9"
              strokeLinejoin="round"
            />
          )}
          {/* Dark outer track casing */}
          <path
            d={minimapPath}
            fill="none"
            stroke="rgba(4, 7, 12, 0.96)"
            strokeWidth={/monaco|suzuka/i.test(circuitName) ? '9.6' : '9.2'}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {/* Crisp inner asphalt bed */}
          <path
            d={minimapPath}
            fill="none"
            stroke="rgba(226, 232, 240, 0.4)"
            strokeWidth="5.2"
            strokeLinejoin="round"
          />
          {/* 3-sector color-coded telemetry ribbon */}
          {s1Path && (
            <path d={s1Path} fill="none" stroke="#ff6b6b" strokeWidth="3.3" strokeLinejoin="round" strokeLinecap="round" />
          )}
          {s2Path && (
            <path d={s2Path} fill="none" stroke="#38bdf8" strokeWidth="3.3" strokeLinejoin="round" strokeLinecap="round" />
          )}
          {s3Path && (
            <path d={s3Path} fill="none" stroke="#fbbf24" strokeWidth="3.3" strokeLinejoin="round" strokeLinecap="round" />
          )}
          {/* Crisp dual-tone checkered Start/Finish line */}
          <line
            x1={sfLine.x1}
            y1={sfLine.y1}
            x2={sfLine.x2}
            y2={sfLine.y2}
            stroke="#0f172a"
            strokeWidth="3.6"
            strokeLinecap="butt"
          />
          <line
            x1={sfLine.x1}
            y1={sfLine.y1}
            x2={sfLine.x2}
            y2={sfLine.y2}
            stroke="#ffffff"
            strokeWidth="2.3"
            strokeDasharray="2.2 2.2"
            strokeLinecap="butt"
          />
          {/* Rival car markers */}
          {hud.standings
            .filter((s) => !s.isPlayer)
            .map((s) => (
              <circle
                key={s.id}
                cx={12 + s.mapX * 76}
                cy={12 + s.mapZ * 76}
                r="2.9"
                fill={s.color}
                stroke="#06090e"
                strokeWidth="1"
              />
            ))}
          {/* Player rotating directional chevron */}
          <g transform={`translate(${12 + hud.playerMapPos.x * 76} ${12 + hud.playerMapPos.z * 76})`}>
            <circle r="7.2" fill="rgba(34, 197, 94, 0.22)" stroke="#4ade80" strokeWidth="1.2" />
            <g transform={`rotate(${playerChevronDeg.toFixed(1)})`}>
              <polygon
                points="0,-5.8 4.4,4.4 0,2.2 -4.4,4.4"
                fill="#ffffff"
                stroke="#15803d"
                strokeWidth="1.3"
                strokeLinejoin="round"
              />
            </g>
          </g>
        </svg>
      </div>
    </div>
  );

  const renderDashTrapezoid = (compact: boolean) => {
    const isShiftFlashUp = shiftFlash?.dir === 'up';
    const isShiftFlashDown = shiftFlash?.dir === 'down';
    const shiftPointActive = shiftLights.isShiftPoint;
    const dashBorderBottomClass = isShiftFlashUp
      ? 'border-b-sky-300/80'
      : isShiftFlashDown
        ? 'border-b-amber-400/75'
        : shiftPointActive
          ? 'border-b-sky-300/70'
          : 'border-b-cyan-400/35';

    return (
    <div
      data-dash-trapezoid="true"
      data-shift-zone={shiftLights.zone}
      data-shift-flash={shiftFlash?.dir ?? 'none'}
      className={`relative anim-dash-in pointer-events-none select-none ${
        compact ? 'flex-1 max-w-[248px] min-w-[162px]' : 'w-full sm:w-[440px] max-w-[94vw]'
      }`}
    >
      {/* Top Metallic Bevel + Active Shift Point Glow */}
      <div
        className="absolute top-0 left-[6.5%] right-[6.5%] h-[2px] z-10 pointer-events-none transition-all duration-75"
        style={{
          background: shiftPointActive
            ? 'linear-gradient(90deg, rgba(56,189,248,0.25) 0%, rgba(186,230,253,1) 50%, rgba(56,189,248,0.25) 100%)'
            : 'linear-gradient(90deg, rgba(148,163,184,0.2) 0%, rgba(226,232,240,0.85) 50%, rgba(148,163,184,0.2) 100%)',
          boxShadow: shiftPointActive ? '0 0 12px rgba(56,189,248,0.85)' : 'none',
        }}
      />

      {/* Smooth Gear Shift Flash Sweep Across Dash Top Edge */}
      {shiftFlash && (
        <div
          key={shiftFlash.seq}
          aria-hidden="true"
          className={`absolute top-0 left-[6.5%] right-[6.5%] h-[3px] z-20 pointer-events-none rounded-full origin-center ${
            isShiftFlashUp ? 'anim-shift-sweep-up' : 'anim-shift-sweep-down'
          }`}
          style={{
            background: isShiftFlashUp
              ? 'linear-gradient(90deg, rgba(56,189,248,0) 0%, #7dd3fc 32%, #ffffff 50%, #7dd3fc 68%, rgba(56,189,248,0) 100%)'
              : 'linear-gradient(90deg, rgba(245,158,11,0) 0%, #fbbf24 35%, #fef3c7 50%, #fbbf24 65%, rgba(245,158,11,0) 100%)',
            boxShadow: isShiftFlashUp
              ? '0 0 16px rgba(56,189,248,0.95), 0 0 6px rgba(255,255,255,0.9)'
              : '0 0 14px rgba(245,158,11,0.85)',
          }}
        />
      )}

      <div
        className={`f1-dash-trapezoid transition-colors duration-100 ${
          compact ? 'px-3 pt-1 pb-1' : 'px-9 pt-2 pb-2'
        } flex flex-col gap-0.5 border-b ${dashBorderBottomClass}`}
        style={{
          boxShadow: isShiftFlashUp
            ? '0 -2px 24px rgba(56,189,248,0.34), inset 0 1px 14px rgba(56,189,248,0.22)'
            : isShiftFlashDown
              ? '0 -2px 20px rgba(245,158,11,0.28), inset 0 1px 12px rgba(245,158,11,0.16)'
              : shiftPointActive
                ? '0 -2px 22px rgba(56,189,248,0.26), inset 0 1px 10px rgba(56,189,248,0.14)'
                : undefined,
        }}
      >
        {/* 15-LED F1 Shift-Light Progression + Rev-Limiter Shift Flash */}
        <div className="flex justify-center">
          <div className="inline-flex flex-col items-stretch gap-[2.5px]">
            <div
              className={`flex items-center justify-center ${
                compact ? 'gap-[4.5px]' : 'gap-[8px]'
              }`}
              aria-hidden="true"
            >
              {shiftLights.leds.map((led) => {
                const glowColor = shiftPointActive ? '#7dd3fc' : led.color;
                const isFlashing = shiftPointActive;
                const opacity = isFlashing ? 1 : 0.28 + led.intensity * 0.72;
                const scale = isFlashing ? 1.14 : 0.94 + led.intensity * 0.16;
                return (
                  <div
                    key={led.index}
                    className={`${compact ? 'w-[5px] h-[5px]' : 'w-[6.5px] h-[6.5px]'} rounded-full transition-[background-color,box-shadow,transform,opacity] duration-[65ms] ease-out ${
                      isFlashing ? 'anim-shift-led-strobe' : ''
                    }`}
                    style={{
                      backgroundColor: isFlashing
                        ? '#e0f2fe'
                        : led.intensity > 0.05
                          ? led.color
                          : 'rgba(255,255,255,0.16)',
                      border:
                        led.intensity > 0.15 || isFlashing
                          ? 'none'
                          : '1px solid rgba(255,255,255,0.09)',
                      opacity,
                      transform: `scale(${scale.toFixed(3)})`,
                      boxShadow:
                        led.intensity > 0.15 || isFlashing
                          ? `0 0 ${isFlashing ? 10 : Math.round(4 + led.intensity * 6)}px ${glowColor}`
                          : 'inset 0 1px 1px rgba(0,0,0,0.45)',
                    }}
                  />
                );
              })}
            </div>
            {/* Ultra-thin Continuous RPM Progression Bar aligned 1:1 with LED strip */}
            <div
              className={`w-full ${compact ? 'h-[1.5px]' : 'h-[2px]'} rounded-full bg-white/12 overflow-hidden`}
              aria-hidden="true"
            >
              <div
                className="h-full rounded-full transition-[width] duration-[55ms] ease-linear"
                style={{
                  width: `${shiftLights.progressPct}%`,
                  background:
                    'linear-gradient(90deg, #22c55e 0%, #22c55e 33.3%, #ef4444 66.6%, #38bdf8 92%, #e0f2fe 100%)',
                  boxShadow: shiftPointActive ? '0 0 8px rgba(125,211,252,0.9)' : 'none',
                }}
              />
            </div>
          </div>
        </div>

        <div className={`grid grid-cols-[1fr_auto_1fr] items-center ${compact ? 'gap-1.5' : 'gap-4'}`}>
          <div className="flex flex-col gap-1 items-start">
            <div className="flex items-center gap-1 w-full">
              <span
                className={`font-mono-num font-bold leading-none ${
                  compact ? 'text-[10px]' : 'text-[12px]'
                } ${hud.ersActive ? 'text-sky-300' : 'text-amber-300'}`}
              >
                {ersPct}%
              </span>
              <div className={`flex-1 ${compact ? 'h-[5px]' : 'h-[7px]'} bg-white/12 rounded-[1px] overflow-hidden`}>
                <div
                  className="h-full transition-all duration-75"
                  style={{
                    width: `${ersPct}%`,
                    backgroundColor: hud.ersActive ? '#38bdf8' : '#eab308',
                    boxShadow: hud.ersActive ? '0 0 8px rgba(56,189,248,0.8)' : 'none',
                  }}
                />
              </div>
              <Zap
                className={`${compact ? 'w-2.5 h-2.5' : 'w-3.5 h-3.5'} shrink-0 ${
                  hud.ersActive ? 'text-sky-300 anim-ers-pulse' : 'text-amber-400'
                }`}
              />
            </div>

            <div className="flex items-center gap-1.5 w-full">
              <div className="flex-1 flex flex-col gap-[2px]">
                <div className="h-[2.5px] w-full bg-white/10 rounded-[1px] overflow-hidden">
                  <div className="h-full bg-emerald-400" style={{ width: `${Math.round(hud.throttle * 100)}%` }} />
                </div>
                <div className="h-[2.5px] w-full bg-white/10 rounded-[1px] overflow-hidden">
                  <div className="h-full bg-red-500" style={{ width: `${Math.round(hud.brake * 100)}%` }} />
                </div>
              </div>
              {!compact && (
                <span className="text-[8px] font-display font-bold tracking-widest uppercase text-slate-400">
                  ERS
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-col items-center leading-none px-1 sm:px-2">
            <span
              key={shiftFlash ? `gear-flash-${shiftFlash.seq}` : 'gear-steady'}
              data-dash-gear="true"
              className={`font-display font-bold hud-text-shadow leading-[0.88] transition-colors duration-75 ${
                compact ? 'text-[24px]' : 'text-[44px]'
              } ${
                isShiftFlashUp
                  ? 'anim-shift-gear-up'
                  : isShiftFlashDown
                    ? 'anim-shift-gear-down'
                    : shiftPointActive
                      ? 'text-sky-200'
                      : 'text-white'
              }`}
              style={
                !shiftFlash && shiftPointActive
                  ? { textShadow: '0 0 14px rgba(56,189,248,0.85), 0 2px 6px rgba(0,0,0,0.8)' }
                  : undefined
              }
            >
              {hud.gear === -1 ? 'R' : hud.gear === 0 ? 'N' : hud.gear}
            </span>
            <div className={`flex items-baseline gap-1 mt-0.5 ${compact ? 'text-[7px]' : 'text-[9px]'}`}>
              <span
                className={`font-semibold tracking-widest uppercase ${
                  shiftPointActive ? 'text-sky-300' : 'text-slate-400'
                }`}
              >
                {shiftPointActive ? 'SHIFT' : 'RPM'}
              </span>
              <span
                className={`font-mono-num font-bold ${
                  shiftPointActive ? 'text-sky-100' : 'text-slate-200'
                }`}
              >
                {displayRpm.toLocaleString()}
              </span>
            </div>
          </div>

          <div className="flex flex-col items-end gap-0.5">
            <div className="flex items-baseline gap-1 leading-none">
              <span className={`font-display font-semibold tracking-widest text-slate-400 uppercase ${compact ? 'text-[7.5px]' : 'text-[10px]'}`}>
                KMH
              </span>
              <span
                className={`font-mono-num font-bold text-white leading-none hud-text-shadow ${
                  compact ? 'text-[16px]' : 'text-[26px]'
                }`}
              >
                {hud.speedKmh}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {typeof hud.trackTempC === 'number' && (() => {
                const perf = getTimeOfDayPerformance(hud.timeOfDay);
                const tempColor =
                  hud.trackTempC >= 38
                    ? 'text-amber-300 border-amber-400/35 bg-amber-500/10'
                    : hud.trackTempC <= 22
                      ? 'text-sky-300 border-sky-400/35 bg-sky-500/10'
                      : 'text-slate-200 border-white/15 bg-white/5';
                return (
                  <span
                    title={`${perf.label} (${hud.trackTempC}°C Track) · Grip ${formatPerfDelta(perf.gripMult)} · Power ${formatPerfDelta(perf.powerMult)} · Wear ${formatPerfDelta(perf.wearMult)}`}
                    className={`px-1 py-[1px] rounded-[2px] border font-mono-num font-bold leading-none ${
                      compact ? 'text-[7.5px]' : 'text-[8.5px]'
                    } ${tempColor}`}
                  >
                    {hud.trackTempC}°C
                  </span>
                );
              })()}
              <div
                className="grid grid-cols-2 gap-[2px]"
                title={hud.tireTemp.map((t, i) => `${TIRE_LABELS[i]} ${Math.round(t)}°C`).join(' · ')}
              >
                {hud.tireTemp.map((temp, idx) => (
                  <span
                    key={idx}
                    className={`${compact ? 'w-[5px] h-[7px]' : 'w-[6px] h-[8px]'} rounded-[1px] block`}
                    style={{
                      backgroundColor: tireTempColor(temp),
                      opacity: 0.5 + 0.5 * (hud.tireWear[idx] / 100),
                    }}
                  />
                ))}
              </div>
              <CompoundBadge compound={hud.compound} size="sm" />
              <div
                className={`px-1.5 py-[1px] rounded-[2px] border font-display font-bold tracking-wider leading-none transition-colors ${
                  compact ? 'text-[8px]' : 'text-[9px]'
                } ${
                  hud.drsActive
                    ? 'bg-emerald-500/30 border-emerald-400 text-emerald-300 anim-drs-pulse'
                    : hud.drsAvailable
                    ? 'bg-amber-500/20 border-amber-400 text-amber-300 anim-drs-ready-pulse'
                    : 'bg-white/5 border-white/15 text-slate-500'
                }`}
              >
                DRS
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
    );
  };

  const renderGantryAndAlerts = () => (
    <div className="flex flex-col items-center gap-1 min-w-0">
      {hud.countdownStage >= 0 && (
        <div className="f1-top-bar rounded px-3.5 sm:px-5 py-1.5 sm:py-2 [@media(max-height:520px)]:py-1.5 flex items-center gap-2 sm:gap-3">
          {[0, 1, 2, 3, 4].map((idx) => {
            const on = idx < hud.countdownStage;
            return (
              <div
                key={idx}
                className="w-5 h-5 sm:w-7 sm:h-7 [@media(max-height:520px)]:w-5 [@media(max-height:520px)]:h-5 rounded-full border-2 border-slate-700"
                style={{
                  background: on
                    ? 'radial-gradient(circle at 35% 32%, #ff7b7b 0%, #ff1414 48%, #990000 100%)'
                    : 'radial-gradient(circle at 35% 32%, #2c1c1c 0%, #140b0b 75%)',
                  boxShadow: on ? '0 0 14px rgba(255,24,24,0.9)' : 'inset 0 2px 4px rgba(0,0,0,0.8)',
                }}
              />
            );
          })}
        </div>
      )}

      {hud.countdownStage === -1 && (
        <div className="hud-panel anim-alert-in rounded px-3.5 sm:px-5 py-1 border-emerald-400/80 whitespace-nowrap">
          <span className="font-display italic font-bold text-sm sm:text-base lg:text-lg tracking-wider sm:tracking-widest text-emerald-400 whitespace-nowrap">
            LIGHTS OUT
          </span>
        </div>
      )}

      {hud.sectorFlash && (
        <div
          key={`sf-${hud.sectorFlash.sector}-${hud.sectorFlash.timeMs}`}
          className="f1-tower-main anim-alert-in rounded px-2.5 py-0.5 flex items-center gap-2 text-[11px] font-mono-num font-bold border-l-[3px]"
          style={{
            borderLeftColor:
              hud.sectorFlash.status === 'purple'
                ? '#c084fc'
                : hud.sectorFlash.status === 'green'
                ? '#22c55e'
                : '#f59e0b',
          }}
        >
          <span className="text-slate-300 font-display">S{hud.sectorFlash.sector}</span>
          <span className="text-white">{formatLapTime(hud.sectorFlash.timeMs)}</span>
          {hud.sectorFlash.deltaMs !== null && (
            <span
              style={{
                color:
                  hud.sectorFlash.status === 'purple'
                    ? '#c084fc'
                    : hud.sectorFlash.status === 'green'
                    ? '#4ade80'
                    : '#fbbf24',
              }}
            >
              {formatDelta(hud.sectorFlash.deltaMs)}
            </span>
          )}
        </div>
      )}

      {hud.wrongWay && (
        <div className="hud-panel anim-alert-in anim-danger-pulse rounded px-3 py-0.5 border-red-500 text-red-400 font-display italic font-bold text-xs sm:text-sm tracking-widest uppercase">
          Wrong Way · Reset
        </div>
      )}
      {!hud.wrongWay && hud.offTrack && (
        <div className="hud-panel anim-alert-in rounded px-2.5 py-0.5 border-amber-400/70 text-amber-300 font-display font-semibold text-[11px] tracking-wider uppercase">
          Off Track
        </div>
      )}
      {!hud.wrongWay && !hud.offTrack && hud.slipstream && (
        <div className="hud-panel anim-alert-in rounded px-2.5 py-0.5 border-sky-400/70 text-sky-300 font-display font-semibold text-[11px] tracking-wider uppercase">
          Slipstream
        </div>
      )}
      {hud.raceControlFlag && hud.raceControlFlag !== 'green' && (
        <div
          data-race-control-banner={hud.raceControlFlag}
          className={`f1-tower-main anim-alert-in rounded-[3px] px-3 py-1 border flex items-center gap-2 text-[10.5px] sm:text-[11px] font-display font-bold uppercase tracking-wider shadow-[0_6px_20px_rgba(0,0,0,0.55)] ${
            hud.raceControlFlag === 'ending'
              ? 'border-emerald-400/80 text-emerald-200 bg-emerald-950/75'
              : hud.raceControlOverDelta
                ? 'border-red-500 text-red-200 bg-red-950/80'
                : 'border-amber-400/85 text-amber-200 bg-amber-950/80'
          }`}
        >
          <span
            className={`px-1.5 py-[1px] rounded-[2px] text-[9.5px] font-bold tracking-widest ${
              hud.raceControlFlag === 'ending'
                ? 'bg-emerald-400 text-slate-950'
                : 'bg-amber-400 text-slate-950'
            }`}
          >
            {hud.raceControlFlag === 'vsc'
              ? 'VSC'
              : hud.raceControlFlag === 'sc'
                ? 'SC'
                : 'GREEN'}
          </span>
          <span className="whitespace-nowrap">
            {hud.raceControlFlag === 'vsc'
              ? 'Virtual Safety Car'
              : hud.raceControlFlag === 'sc'
                ? 'Safety Car'
                : 'SC Ending · Get Ready'}
          </span>
          {typeof hud.raceControlTargetKmh === 'number' && hud.raceControlTargetKmh > 0 && hud.raceControlFlag !== 'ending' && (
            <span className="font-mono-num text-[10px] text-white/90">
              ≤{Math.round(hud.raceControlTargetKmh)} km/h
            </span>
          )}
          {typeof hud.raceControlRemainingSec === 'number' && hud.raceControlRemainingSec > 0 && (
            <span className="font-mono-num text-[10px] text-slate-300">
              {Math.ceil(hud.raceControlRemainingSec)}s
            </span>
          )}
          {hud.raceControlOverDelta && hud.raceControlFlag !== 'ending' && (
            <span className="text-[9.5px] font-mono-num text-red-300">
              SLOW DOWN
            </span>
          )}
          {hud.raceControlFlag !== 'ending' && hud.totalLaps > 1 && (
            <span className="hidden md:inline text-[9px] text-emerald-300/90">
              · PIT BONUS
            </span>
          )}
        </div>
      )}
      {hud.isQualifying && (
        <div
          data-qualifying-banner="true"
          className="f1-tower-main anim-alert-in rounded-[3px] px-3 py-0.5 border border-cyan-400/65 text-cyan-200 flex items-center gap-2 text-[10.5px] font-display font-bold uppercase tracking-wider"
        >
          <span className="text-cyan-300">One-Shot Qualifying</span>
          {typeof hud.qualifyingTargetMs === 'number' && hud.qualifyingTargetMs > 0 && (
            <>
              <span className="text-white/30">·</span>
              <span className="font-mono-num text-white">
                Target {formatLapTime(hud.qualifyingTargetMs)}
              </span>
            </>
          )}
        </div>
      )}
      {hud.countdownStage === -2 && (
        <div className="flex items-center gap-1.5 flex-wrap justify-center">
          {hud.dynamicWeather && hud.weatherLabel && (
            <div className="f1-tower-main rounded px-2 py-0.5 border border-sky-400/35 text-[10px] font-display font-semibold tracking-wider uppercase text-sky-200 flex items-center gap-1.5">
              <span>{hud.weatherLabel}</span>
              {hud.forecastLabel && hud.forecastLabel !== 'Steady' && (
                <span className="text-amber-300">· {hud.forecastLabel}</span>
              )}
            </div>
          )}
          {hud.ghostLapMs != null && (
            <button
              type="button"
              onClick={onToggleGhost}
              className={`f1-tower-main rounded px-2 py-0.5 border text-[10px] font-mono-num font-bold tracking-wider uppercase cursor-pointer transition-colors ${
                hud.ghostActive
                  ? 'border-cyan-400/60 text-cyan-200 bg-cyan-950/60'
                  : 'border-white/15 text-slate-400'
              }`}
              title="Toggle Ghost Car (G)"
            >
              Ghost {hud.ghostActive ? (hud.ghostDeltaMs != null ? formatDelta(hud.ghostDeltaMs) : 'ON') : 'OFF'}
            </button>
          )}
        </div>
      )}
      {hud.pitPhase === 'released' && hud.lastPitStopSec !== null && hud.lastPitCompound && (
        <div className="f1-tower-main anim-alert-in rounded px-3 py-1 border border-emerald-400/80 text-emerald-300 font-display italic font-bold text-xs tracking-wider uppercase flex items-center gap-2">
          <span>Pit Exit · {formatStopTime(hud.lastPitStopSec)}</span>
          <CompoundBadge compound={hud.lastPitCompound} size="sm" />
        </div>
      )}
      {hud.pitPhase === 'none' && hud.boxQueued && !hud.pitOpen && (
        <button
          type="button"
          onClick={onTogglePitMenu}
          className="pointer-events-auto f1-tower-main anim-alert-in anim-pit-pulse rounded px-2.5 py-0.5 border border-amber-400/80 text-amber-300 font-display font-bold text-[10.5px] tracking-wider uppercase cursor-pointer"
        >
          Box This Lap · {COMPOUND_META[hud.selectedCompound].label}
        </button>
      )}
      {hud.totalLaps > 0 && hud.pitPhase === 'none' && hud.pitWindowOpen && !hud.boxQueued && !hud.pitOpen && hud.countdownStage < 0 && hud.preRacePhase === 'none' && (
        <button
          type="button"
          onClick={onTogglePitMenu}
          className="pointer-events-auto f1-tower-main anim-alert-in anim-pit-pulse rounded px-2.5 py-0.5 border border-emerald-400/80 text-emerald-300 font-display font-bold text-[10.5px] tracking-wider uppercase cursor-pointer"
        >
          {showTouchControls ? 'Pit Window · Tap PIT' : 'Pit Window Open · Press B'}
        </button>
      )}
    </div>
  );

  // During the 5s circuit map overview & 2s starting grid cuts, keep the screen crisp and cinematic!
  if (hud.preRacePhase === 'map' || hud.preRacePhase === 'grid') {
    const playerEntry = hud.standings.find((s) => s.isPlayer);
    const isMap = hud.preRacePhase === 'map';
    return (
      <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between hud-safe-pad">
        {/* Top subtle cinema bars + Skip button */}
        <div className="fixed inset-x-0 top-0 h-[8vh] bg-gradient-to-b from-black/70 to-transparent pointer-events-none" />
        <div className="fixed inset-x-0 bottom-0 h-[14vh] bg-gradient-to-t from-black/75 to-transparent pointer-events-none" />

        <div className="relative z-10 flex items-center justify-end w-full">
          <button
            type="button"
            data-skip-intro="true"
            onClick={onSkipIntro}
            className="pointer-events-auto f1-tower-main border border-white/30 hover:border-white/65 rounded px-3.5 py-1.5 font-display italic font-bold text-xs uppercase tracking-[0.14em] text-white cursor-pointer"
          >
            Skip Intro
          </button>
        </div>

        {/* Classic F1 Broadcast Lower-Third Banner */}
        <div className="relative z-10 flex items-end justify-between gap-4 pb-2 sm:pb-4">
          <div
            key={hud.preRacePhase}
            className="anim-broadcast-in flex items-stretch overflow-hidden rounded-[2px] shadow-[0_12px_36px_rgba(0,0,0,0.65)]"
          >
            <div className="w-[5px]" style={{ backgroundColor: playerEntry?.color ?? '#e10600' }} />
            <div className="f1-tower-main px-4 py-2.5 sm:px-5 sm:py-3 flex flex-col gap-0.5 border-y border-r border-white/20">
              <div className="flex items-center gap-2 text-[10px] sm:text-[11px] font-display font-bold uppercase tracking-[0.18em] text-amber-300">
                <span>{isMap ? 'Circuit Overview' : 'Starting Grid'}</span>
                <span className="text-white/40">·</span>
                <span className="text-white/85">Grid P{hud.position}</span>
                {hud.totalLaps > 0 && (
                  <>
                    <span className="text-white/40">·</span>
                    <span className="text-white/85">{hud.totalLaps} {hud.totalLaps === 1 ? 'Lap' : 'Laps'}</span>
                  </>
                )}
              </div>
              <div className="font-display italic font-bold text-xl sm:text-3xl tracking-wider uppercase text-white leading-tight">
                {circuitName}
              </div>
              {playerEntry && (
                <div className="text-[11px] sm:text-xs font-semibold text-slate-300">
                  {storySceneBanner ? `${storySceneBanner.episodeLabel} · ` : ''}
                  {playerEntry.name} · {COMPOUND_META[hud.compound].label} Tires
                </div>
              )}
              {storySceneBanner && (
                <div className="flex flex-col gap-1 mt-1 max-w-[540px]" data-story-grid-briefing="true">
                  {(storySceneBanner.objectiveText || typeof storySceneBanner.julianStartPos === 'number') && (
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] sm:text-[10.5px] font-display font-bold uppercase tracking-[0.12em]">
                      {storySceneBanner.objectiveText && (
                        <span className="text-[#00e5ff]">{storySceneBanner.objectiveText}</span>
                      )}
                      {typeof storySceneBanner.julianStartPos === 'number' && (
                        <span className="text-amber-300">
                          Julian starts P{storySceneBanner.julianStartPos}
                        </span>
                      )}
                      {typeof storySceneBanner.loyalty === 'number' &&
                        typeof storySceneBanner.respect === 'number' && (
                          <span className="text-slate-300 font-mono-num">
                            LOY {storySceneBanner.loyalty} · RSP {storySceneBanner.respect}
                          </span>
                        )}
                    </div>
                  )}
                  <div className="text-[10.5px] sm:text-[11px] text-cyan-100/95 leading-snug">
                    {storySceneBanner.briefingLine ?? storySceneBanner.visualCue}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isCounting32 = hud.preRacePhase === 'count3' || hud.preRacePhase === 'count2';
  const showCenterCountdown = hud.countdownNumber !== null || hud.preRacePhase === 'go';

  const centerCountdownOverlay = showCenterCountdown ? (
    <div className="fixed inset-0 z-30 pointer-events-none flex items-center justify-center">
      {hud.countdownNumber !== null ? (
        <div
          key={`cd-${hud.countdownNumber}`}
          className="relative flex flex-col items-center anim-countdown-pop"
        >
          <span
            className="font-display italic font-bold leading-none select-none"
            style={{
              fontSize: 'clamp(7rem, 23vw, 14rem)',
              color: '#ffffff',
              WebkitTextStroke: '3px rgba(10, 13, 19, 0.55)',
              textShadow:
                hud.countdownNumber === 1
                  ? '0 0 48px rgba(239, 68, 68, 0.95), 0 0 18px rgba(239, 68, 68, 0.85), 0 10px 30px rgba(0, 0, 0, 0.9)'
                  : '0 0 38px rgba(225, 6, 0, 0.82), 0 0 14px rgba(225, 6, 0, 0.65), 0 10px 26px rgba(0, 0, 0, 0.88)',
            }}
          >
            {hud.countdownNumber}
          </span>
        </div>
      ) : (
        <div key="cd-go" className="relative anim-go-burst flex flex-col items-center">
          <span
            className="font-display italic font-bold uppercase tracking-[0.12em] leading-none select-none"
            style={{
              fontSize: 'clamp(5.6rem, 19vw, 11rem)',
              color: '#4ade80',
              WebkitTextStroke: '3px rgba(5, 24, 12, 0.6)',
              textShadow:
                '0 0 48px rgba(34, 197, 94, 0.95), 0 0 18px rgba(34, 197, 94, 0.8), 0 10px 30px rgba(0, 0, 0, 0.9)',
            }}
          >
            GO!
          </span>
        </div>
      )}
    </div>
  ) : null;

  const isGoldenHud =
    !hud.isNight && (hud.timeOfDay === 'sunset' || hud.timeOfDay === 'sunrise' || hud.timeOfDay === 'evening');
  const cinemaGradeOverlay = (
    <div
      className="fixed inset-0 pointer-events-none z-0"
      aria-hidden="true"
      style={{
        background: hud.isNight
          ? 'radial-gradient(ellipse at center, rgba(15,23,42,0) 56%, rgba(4,9,24,0.46) 100%), linear-gradient(180deg, rgba(14,165,233,0.06) 0%, rgba(14,165,233,0) 20%, rgba(2,6,23,0) 80%, rgba(2,6,23,0.28) 100%)'
          : isGoldenHud
            ? 'radial-gradient(ellipse at center, rgba(255,190,110,0) 54%, rgba(28,16,12,0.42) 100%), linear-gradient(180deg, rgba(255,168,76,0.08) 0%, rgba(255,168,76,0) 22%, rgba(20,12,8,0) 78%, rgba(20,12,8,0.24) 100%)'
            : 'radial-gradient(ellipse at center, rgba(2,6,23,0) 58%, rgba(2,6,23,0.34) 100%), linear-gradient(180deg, rgba(2,6,23,0.08) 0%, rgba(2,6,23,0) 16%, rgba(2,6,23,0) 84%, rgba(2,6,23,0.18) 100%)',
      }}
    />
  );

  if (isCounting32) {
    return (
      <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between hud-safe-pad">
        {cinemaGradeOverlay}
        <VisorRainOverlay
          active={hud.weather === 'wet'}
          cameraMode={hud.cameraMode}
          speedKmh={hud.speedKmh}
          steerAngle={hud.steerAngle}
          rainIntensity={hud.rainIntensity}
          inSpray={hud.inSpray}
        />
        {/* Top subtle gantry lights + Skip */}
        <div className="relative z-10 flex items-start justify-between w-full">
          <div className="w-20" />
          {renderGantryAndAlerts()}
          <button
            type="button"
            data-skip-intro="true"
            onClick={onSkipIntro}
            className="pointer-events-auto f1-tower-main border border-white/25 hover:border-white/60 rounded px-3 py-1 font-display italic font-bold text-[11px] uppercase tracking-wider text-white/90 cursor-pointer"
          >
            Skip
          </button>
        </div>
        {centerCountdownOverlay}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between hud-safe-pad">
      {cinemaGradeOverlay}
      <VisorRainOverlay
        active={hud.weather === 'wet'}
        cameraMode={hud.cameraMode}
        speedKmh={hud.speedKmh}
        steerAngle={hud.steerAngle}
        rainIntensity={hud.rainIntensity}
        inSpray={hud.inSpray}
      />
      {centerCountdownOverlay}
      {/* TOP ZONE */}
      <div className="relative z-10 flex flex-col gap-2 w-full">
        {(() => {
          const renderTimingTower = () => (
            <div
              className={`relative anim-tower-in pointer-events-auto flex shrink-0 ${
                isShortLandscape ? 'flex-row items-start justify-end gap-1.5' : 'flex-col items-start'
              }`}
            >
              {hud.totalLaps > 0 ? (
                <div className={`flex flex-col ${isShortLandscape ? 'items-end' : 'items-start'}`}>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      cycleTowerMode();
                    }}
                    title="Click to switch 5-car / full / hidden timing tower"
                    className={`f1-tower-main cursor-pointer text-center border border-white/35 border-t-2 border-t-white/85 rounded-t-[3px] ${
                      isShortLandscape
                        ? 'w-[96px] py-[2px] px-1.5'
                        : isPortraitNarrow
                        ? 'w-[104px] py-[4px] px-2 rounded-b-[3px]'
                        : 'w-[138px] sm:w-[154px] py-[5px] px-2.5'
                    }`}
                  >
                    <div
                      className={`font-display font-bold uppercase tracking-[0.14em] text-white leading-none ${
                        isShortLandscape || isPortraitNarrow ? 'text-[10px]' : 'text-[12px]'
                      }`}
                    >
                      LAP
                    </div>
                    <div
                      key={`lap-${lapSeq}`}
                      className={`font-mono-num font-bold text-slate-100 leading-tight mt-[1px] inline-block ${
                        lapSeq > 0 ? 'anim-lap-pulse' : ''
                      } ${
                        isShortLandscape || isPortraitNarrow ? 'text-[11px]' : 'text-[13px]'
                      }`}
                    >
                      {hud.lap} <span className="text-slate-400 font-normal">/</span> {hud.totalLaps}
                    </div>
                  </button>

                  {visibleRows.length > 0 && (
                    <div
                      key={`tower-mode-${towerMode}`}
                      className={`${
                        isPortraitNarrow ? 'absolute top-full left-0 z-20' : ''
                      } flex flex-col border-t border-white/15`}
                    >
                      {visibleRows.map((s, idx) => (
                        <div
                          key={s.id}
                          className="flex items-stretch anim-tower-row-in"
                          style={{ animationDelay: `${Math.min(idx * 36, 220)}ms` }}
                        >
                          <div
                            className={`f1-tower-main flex items-center gap-1.5 relative border-x border-b border-white/10 transition-colors duration-200 ${
                              isShortLandscape
                                ? 'w-[102px] h-[18px] px-1.5'
                                : isPortraitNarrow
                                ? 'w-[132px] h-[22px] px-2'
                                : 'w-[138px] sm:w-[154px] h-[23px] px-2'
                            } ${s.isPlayer ? 'bg-white/[0.16] text-white' : 'text-slate-100'}`}
                          >
                            {s.isPlayer && (
                              <span className="absolute left-0 top-0 bottom-0 w-[2.5px] bg-white anim-player-bar-pulse" />
                            )}
                            <span
                              className={`font-mono-num text-right shrink-0 ${
                                isShortLandscape ? 'w-3 text-[9px]' : 'w-3.5 text-[10.5px]'
                              } ${s.isPlayer ? 'text-white font-bold' : 'text-slate-300'}`}
                            >
                              {s.position}
                            </span>
                            <span
                              className={`w-[2.5px] rounded-[1px] shrink-0 ${isShortLandscape ? 'h-2.5' : 'h-3.5'}`}
                              style={{ backgroundColor: s.color }}
                            />
                            <span
                              className={`font-display font-bold tracking-wider uppercase truncate ${
                                isShortLandscape ? 'text-[9px]' : 'text-[11px]'
                              } ${s.isPlayer ? 'text-white' : 'text-slate-100'}`}
                            >
                              {s.surname}
                            </span>
                          </div>

                          <div
                            className={`f1-tower-ext flex items-center justify-between gap-1 border-r border-b border-white/15 ${
                              isShortLandscape
                                ? 'h-[18px] px-1 min-w-[58px]'
                                : isPortraitNarrow
                                ? 'h-[22px] px-1.5 min-w-[72px]'
                                : 'h-[23px] px-2 min-w-[82px]'
                            } ${s.isPlayer ? 'bg-white/[0.12]' : ''}`}
                          >
                            <CompoundBadge compound={s.compound} size="sm" />
                            <span
                              className={`font-mono-num font-semibold text-right tracking-tight ${
                                isShortLandscape ? 'text-[8.5px]' : 'text-[10.5px]'
                              } ${s.isPlayer ? 'text-white/90' : 'text-white'}`}
                            >
                              {s.relativeGapText}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    cycleTowerMode();
                  }}
                  className="f1-tower-main cursor-pointer border border-white/30 border-t-2 border-t-white/85 rounded-[3px] px-2 sm:px-3 py-1.5 text-left min-w-[100px] sm:min-w-[144px]"
                >
                  <div className="flex items-center justify-between gap-2 sm:gap-3">
                    <span className="font-display font-bold text-[10px] sm:text-[11px] tracking-[0.14em] uppercase text-white">
                      TIME TRIAL
                    </span>
                    <span className="font-mono-num text-[10px] sm:text-[11px] text-slate-300">L{hud.lap}</span>
                  </div>
                  {towerMode !== 'collapsed' && (
                    <div className="mt-1 pt-1 border-t border-white/10 flex flex-col gap-0.5 text-[10px]">
                      <div className="flex justify-between gap-3">
                        <span className="text-slate-400 uppercase">Best</span>
                        <span className="font-mono-num text-emerald-300 font-semibold">{formatLapTime(hud.bestLapMs)}</span>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span className="text-slate-400 uppercase">Record</span>
                        <span className="font-mono-num text-purple-300 font-semibold">
                          {formatLapTime(hud.personalBestMs)}
                        </span>
                      </div>
                    </div>
                  )}
                </button>
              )}
              {isPortraitNarrow && renderMinimap('w-[86px] h-[88px] mt-1.5', true)}
            </div>
          );

          return (
            <div className="flex items-start justify-between gap-2 w-full">
              {/* TOP-LEFT: Timing tower on desktop/portrait; kept completely open in landscape */}
              {!isShortLandscape ? renderTimingTower() : <div className="w-1 shrink-0" />}

              {/* TOP-CENTER: Inline 5-Red-Light Start Gantry on Desktop & Phone Landscape */}
              {!isPortraitNarrow && <div className="pt-0.5">{renderGantryAndAlerts()}</div>}

          {/* TOP-RIGHT: Sleek F1 Position / Lap Timer / S1-S2-S3 Bar + Utility Controls */}
          <div className={`flex flex-col items-end ${isShortLandscape ? 'gap-1' : 'gap-1.5'} ${isPortraitNarrow ? 'min-w-0 max-w-[calc(100vw-138px)]' : 'shrink-0'} anim-telemetry-right-in`}>
            <div
              className={`f1-top-bar rounded-[2px] overflow-hidden shrink-0 ${
                isShortLandscape ? 'w-[180px]' : isPortraitNarrow ? 'w-[168px] max-w-full' : 'w-[238px]'
              }`}
            >
              <div
                className={`flex items-baseline justify-between border-b border-white/15 ${
                  isShortLandscape || isPortraitNarrow ? 'px-2 py-0.5' : 'px-3 py-1'
                }`}
              >
                <div className="flex items-baseline gap-0.5 leading-none">
                  {hud.totalLaps > 0 ? (
                    <>
                      <span
                        key={`pos-${posChange?.seq ?? 0}`}
                        className={`font-display font-bold text-white inline-block ${
                          posChange?.dir === 'up'
                            ? 'anim-pos-up'
                            : posChange?.dir === 'down'
                            ? 'anim-pos-down'
                            : ''
                        } ${isShortLandscape || isPortraitNarrow ? 'text-sm' : 'text-[17px]'}`}
                      >
                        {hud.position}
                      </span>
                      <span className={`font-mono-num text-slate-400 ${isShortLandscape || isPortraitNarrow ? 'text-[10px]' : 'text-[12px]'}`}>
                        /{hud.totalCars}
                      </span>
                    </>
                  ) : (
                    <span className="font-display font-semibold text-[9.5px] uppercase tracking-wider text-slate-300 truncate max-w-[104px]">
                      {shortCircuitLabel || circuitName}
                    </span>
                  )}
                </div>
                <span
                  className={`font-mono-num font-bold text-white tracking-tight leading-none ${
                    isShortLandscape || isPortraitNarrow ? 'text-sm' : 'text-[17px]'
                  }`}
                >
                  {formatF1Timer(hud.currentLapMs)}
                </span>
              </div>

              <div className="grid grid-cols-3 divide-x divide-white/10 bg-black/25">
                {([0, 1, 2] as const).map((idx) => {
                  const status = hud.sectorStatuses[idx] ?? 'pending';
                  const isCurrent = hud.currentSector === idx + 1 && status === 'pending';
                  const barColor =
                    status === 'purple'
                      ? '#c084fc'
                      : status === 'green'
                      ? '#22c55e'
                      : status === 'yellow'
                      ? '#eab308'
                      : isCurrent
                      ? 'rgba(255,255,255,0.55)'
                      : 'rgba(255,255,255,0.12)';
                  return (
                    <div key={idx} className="relative flex items-center justify-center py-[3px] px-1">
                      <span
                        className={`font-display font-bold tracking-wider leading-none ${
                          isShortLandscape || isPortraitNarrow ? 'text-[8.5px]' : 'text-[9.5px]'
                        }`}
                        style={{
                          color:
                            status === 'purple'
                              ? '#e9d5ff'
                              : status === 'green'
                              ? '#bbf7d0'
                              : status === 'yellow'
                              ? '#fef08a'
                              : isCurrent
                              ? '#ffffff'
                              : '#94a3b8',
                        }}
                      >
                        S{idx + 1}
                      </span>
                      <span
                        className={`absolute left-0 right-0 bottom-0 h-[2px] ${
                          isCurrent ? 'anim-sector-pulse' : ''
                        }`}
                        style={{ backgroundColor: barColor }}
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            <div className={`flex items-center shrink-0 pointer-events-auto ${isPortraitNarrow ? 'gap-[2px] flex-nowrap' : isShortLandscape ? 'gap-[3px] flex-nowrap opacity-90' : 'gap-1'}`}>
              <button
                type="button"
                tabIndex={-1}
                data-open-pit="true"
                title="Pit Stop Strategy (B)"
                aria-label="Open Pit Stop Strategy Menu"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onTogglePitMenu();
                }}
                className={`f1-tower-main border h-6 sm:h-7 ${isPortraitNarrow ? 'px-1 text-[8.5px] gap-0.5' : 'px-1.5 text-[9.5px] gap-1'} rounded-[2px] flex items-center font-display font-bold uppercase tracking-wider cursor-pointer ${
                  hud.pitOpen || hud.pitPhase === 'servicing'
                    ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                    : hud.pitWindowOpen
                    ? 'border-emerald-400/80 text-emerald-300 hover:border-emerald-300 anim-pit-pulse'
                    : hud.boxQueued
                    ? 'border-amber-400/80 text-amber-300 hover:border-amber-300 anim-pit-pulse'
                    : 'border-white/15 text-slate-200 hover:border-white/45'
                }`}
              >
                <Wrench className="w-3 h-3 shrink-0" />
                <span>PIT</span>
              </button>
              <button
                type="button"
                tabIndex={-1}
                title={`Driving Assists: ${hud.assists === 'standard' ? 'Standard (Smart Brake, Steer & TC)' : 'Pro (Off)'}`}
                aria-label={`Toggle driving assists (currently ${hud.assists === 'standard' ? 'Standard' : 'Pro'})`}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleAssists();
                }}
                className={`f1-tower-main border h-6 sm:h-7 ${isPortraitNarrow ? 'px-1 text-[8.5px] gap-0.5' : 'px-1.5 text-[9.5px] gap-1'} rounded-[2px] flex items-center font-display font-bold uppercase tracking-wider cursor-pointer ${
                  hud.assists === 'standard'
                    ? 'border-emerald-400/55 text-emerald-300 hover:border-emerald-300'
                    : 'border-white/15 text-slate-400 hover:border-white/45 hover:text-slate-200'
                }`}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: hud.assists === 'standard' ? '#4ade80' : '#64748b' }}
                />
                <span>{hud.assists === 'standard' ? 'AST' : 'PRO'}</span>
              </button>
              {onToggleRacingLine && (
                <button
                  type="button"
                  tabIndex={-1}
                  data-toggle-racing-line="true"
                  title="Toggle dynamic racing line & braking zones"
                  aria-label="Toggle dynamic racing line"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onToggleRacingLine();
                  }}
                  className={`f1-tower-main border h-6 sm:h-7 ${isPortraitNarrow ? 'px-1 text-[8.5px] gap-0.5' : 'px-1.5 text-[9.5px] gap-1'} rounded-[2px] flex items-center font-display font-bold uppercase tracking-wider cursor-pointer ${
                    hud.racingLineEnabled !== false
                      ? 'border-emerald-400/55 text-emerald-300 hover:border-emerald-300'
                      : 'border-white/15 text-slate-400 hover:border-white/45 hover:text-slate-200'
                  }`}
                >
                  <Route className="w-3 h-3 shrink-0" />
                  <span className="hidden sm:inline">Line</span>
                </button>
              )}
              <button
                type="button"
                tabIndex={-1}
                title={`Camera: ${CAMERA_LABELS[hud.cameraMode]} (C)`}
                aria-label="Switch camera view"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onCycleCamera();
                }}
                className={`f1-tower-main border border-white/15 h-6 sm:h-7 ${isPortraitNarrow ? 'w-[22px] justify-center' : 'px-1.5 gap-1'} rounded-[2px] flex items-center text-[10px] font-semibold text-slate-200 hover:border-white/45 cursor-pointer`}
              >
                <Camera className="w-3 h-3" />
                <span className="hidden lg:inline">{CAMERA_LABELS[hud.cameraMode]}</span>
              </button>
              {onOpenPhotoMode && (
                <button
                  type="button"
                  tabIndex={-1}
                  data-open-photo="true"
                  title="Photo Mode (P)"
                  aria-label="Open Photo Mode"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onOpenPhotoMode();
                  }}
                  className={`f1-tower-main border border-white/15 ${isPortraitNarrow ? 'w-[22px]' : 'w-6'} h-6 sm:w-7 sm:h-7 rounded-[2px] flex items-center justify-center text-sky-300 hover:border-sky-300/65 hover:text-sky-200 cursor-pointer`}
                >
                  <Aperture className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                tabIndex={-1}
                title={hud.musicMuted ? 'Enable music' : 'Mute music'}
                aria-label={hud.musicMuted ? 'Enable background music' : 'Mute background music'}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMusic();
                }}
                className={`f1-tower-main border border-white/15 ${isPortraitNarrow ? 'w-[22px]' : 'w-6'} h-6 sm:w-7 sm:h-7 rounded-[2px] flex items-center justify-center hover:border-white/45 cursor-pointer ${
                  hud.musicMuted || hud.muted ? 'text-slate-500' : 'text-emerald-400'
                }`}
              >
                <Music className="w-3 h-3" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                title="Toggle all audio (M)"
                aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMute();
                }}
                className={`f1-tower-main border border-white/15 ${isPortraitNarrow ? 'w-[22px]' : 'w-6'} h-6 sm:w-7 sm:h-7 rounded-[2px] flex items-center justify-center text-slate-200 hover:border-white/45 cursor-pointer`}
              >
                {hud.muted ? <VolumeX className="w-3 h-3 text-red-400" /> : <Volume2 className="w-3 h-3" />}
              </button>
              <button
                type="button"
                tabIndex={-1}
                title="Reset to track (R)"
                aria-label="Reset car to track"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onReset();
                }}
                className={`f1-tower-main border border-white/15 ${isPortraitNarrow ? 'w-[22px]' : 'w-6'} h-6 sm:w-7 sm:h-7 rounded-[2px] flex items-center justify-center text-slate-200 hover:border-white/45 cursor-pointer`}
              >
                <RotateCcw className="w-3 h-3" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                title="Pause (Esc)"
                aria-label="Pause race"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onPause();
                }}
                className={`f1-tower-main border border-white/15 ${isPortraitNarrow ? 'w-[22px]' : 'w-6'} h-6 sm:w-7 sm:h-7 rounded-[2px] flex items-center justify-center text-slate-200 hover:border-white/45 cursor-pointer`}
              >
                <Pause className="w-3 h-3" />
              </button>
            </div>
            {isShortLandscape && (
              <div className="flex items-start justify-end gap-1.5 pt-0.5">
                {renderMinimap('w-[62px] h-[62px]', true)}
                {renderTimingTower()}
              </div>
            )}
          </div>
        </div>
          );
        })()}

        {/* Dedicated centered second row for start lights & track alerts on narrow portrait */}
        {isPortraitNarrow && <div className="flex justify-center w-full">{renderGantryAndAlerts()}</div>}
      </div>

      {/* BOTTOM ZONE */}
      {isShortLandscape ? (
        <div className="relative z-10 flex items-end justify-between gap-2 w-full">
          {hud.pitOpen && (
            <div className="fixed inset-0 z-30 flex items-center justify-center pointer-events-none px-3">
              <div className="pointer-events-auto max-h-[88vh] overflow-y-auto rounded">
                <PitStrategyPanel
                  hud={hud}
                  compact
                  onChangeStrategy={onChangePitStrategy}
                  onToggleBox={onToggleBoxQueued}
                  onClose={onTogglePitMenu}
                />
              </div>
            </div>
          )}
          <TouchSteering compact onSteer={(val) => onTouchInput({ steer: val })} />

          <div className="pointer-events-auto flex flex-col items-end gap-1 shrink-0">
            {renderDashTrapezoid(true)}
            <div className="flex flex-col gap-1 shrink-0 w-[138px]">
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                aria-label="Activate ERS"
                data-active={ersActive}
                onPointerDown={(e) => {
                  e.preventDefault();
                  setErsActive(true);
                  onTouchInput({ ers: true });
                }}
                onPointerUp={() => {
                  setErsActive(false);
                  onTouchInput({ ers: false });
                }}
                onPointerCancel={() => {
                  setErsActive(false);
                  onTouchInput({ ers: false });
                }}
                onPointerLeave={() => {
                  setErsActive(false);
                  onTouchInput({ ers: false });
                }}
                className="touch-btn touch-btn-ers hud-panel h-6 rounded-md flex items-center justify-center gap-0.5 text-[9.5px] font-display font-bold tracking-wider text-sky-300 border-sky-400/35"
              >
                <Zap className="w-2.5 h-2.5" />
                ERS
              </button>
              <button
                type="button"
                aria-label="Activate DRS"
                data-active={drsActive}
                onPointerDown={(e) => {
                  e.preventDefault();
                  setDrsActive(true);
                  onTouchInput({ drs: true });
                }}
                onPointerUp={() => {
                  setDrsActive(false);
                  onTouchInput({ drs: false });
                }}
                onPointerCancel={() => {
                  setDrsActive(false);
                  onTouchInput({ drs: false });
                }}
                onPointerLeave={() => {
                  setDrsActive(false);
                  onTouchInput({ drs: false });
                }}
                className={`touch-btn touch-btn-drs hud-panel h-6 rounded-md flex items-center justify-center text-[9.5px] font-display font-bold tracking-wider ${
                  hud.drsAvailable || hud.drsActive
                    ? 'text-emerald-300 border-emerald-400/70'
                    : 'text-slate-400 border-white/15'
                }`}
              >
                DRS
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                aria-label="Brake"
                data-active={brkActive}
                onPointerDown={(e) => {
                  e.preventDefault();
                  setBrkActive(true);
                  onTouchInput({ brake: 1 });
                }}
                onPointerUp={() => {
                  setBrkActive(false);
                  onTouchInput({ brake: 0 });
                }}
                onPointerCancel={() => {
                  setBrkActive(false);
                  onTouchInput({ brake: 0 });
                }}
                onPointerLeave={() => {
                  setBrkActive(false);
                  onTouchInput({ brake: 0 });
                }}
                className="touch-btn touch-btn-brk hud-panel h-[46px] rounded-lg text-red-400 font-display italic font-bold text-[11px] tracking-wider uppercase border-red-500/45"
              >
                BRK
              </button>
              <button
                type="button"
                aria-label="Throttle"
                data-active={gasActive}
                onPointerDown={(e) => {
                  e.preventDefault();
                  setGasActive(true);
                  onTouchInput({ throttle: 1 });
                }}
                onPointerUp={() => {
                  setGasActive(false);
                  onTouchInput({ throttle: 0 });
                }}
                onPointerCancel={() => {
                  setGasActive(false);
                  onTouchInput({ throttle: 0 });
                }}
                onPointerLeave={() => {
                  setGasActive(false);
                  onTouchInput({ throttle: 0 });
                }}
                className="touch-btn touch-btn-gas hud-panel h-[46px] rounded-lg text-emerald-400 font-display italic font-bold text-[11px] tracking-wider uppercase border-emerald-500/45"
              >
                GAS
              </button>
            </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="relative z-10 flex flex-col gap-2 w-full items-center">
          {hud.pitOpen && (
            <div
              className={
                isPortraitNarrow
                  ? 'mb-1 z-30 flex justify-center w-full anim-alert-in'
                  : 'absolute right-0 bottom-2 z-30 anim-telemetry-right-in'
              }
            >
              <PitStrategyPanel
                hud={hud}
                compact={isPortraitNarrow}
                onChangeStrategy={onChangePitStrategy}
                onToggleBox={onToggleBoxQueued}
                onClose={onTogglePitMenu}
              />
            </div>
          )}

          {!isPortraitNarrow && !showTouchControls && (
            <div className="absolute left-0 bottom-1">{renderMinimap('w-[152px] h-[158px]', false)}</div>
          )}

          {renderDashTrapezoid(isPortraitNarrow)}

          {showTouchControls && (
            <div className="flex items-end justify-between gap-2 w-full pointer-events-auto">
              <TouchSteering onSteer={(val) => onTouchInput({ steer: val })} />
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Brake"
                  data-active={brkActive}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    setBrkActive(true);
                    onTouchInput({ brake: 1 });
                  }}
                  onPointerUp={() => {
                    setBrkActive(false);
                    onTouchInput({ brake: 0 });
                  }}
                  onPointerCancel={() => {
                    setBrkActive(false);
                    onTouchInput({ brake: 0 });
                  }}
                  onPointerLeave={() => {
                    setBrkActive(false);
                    onTouchInput({ brake: 0 });
                  }}
                  className="touch-btn touch-btn-brk hud-panel px-4 h-12 rounded-lg text-red-400 font-display italic font-bold text-xs uppercase border-red-500/45"
                >
                  BRK
                </button>
                <button
                  type="button"
                  aria-label="Throttle"
                  data-active={gasActive}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    setGasActive(true);
                    onTouchInput({ throttle: 1 });
                  }}
                  onPointerUp={() => {
                    setGasActive(false);
                    onTouchInput({ throttle: 0 });
                  }}
                  onPointerCancel={() => {
                    setGasActive(false);
                    onTouchInput({ throttle: 0 });
                  }}
                  onPointerLeave={() => {
                    setGasActive(false);
                    onTouchInput({ throttle: 0 });
                  }}
                  className="touch-btn touch-btn-gas hud-panel px-4 h-12 rounded-lg text-emerald-400 font-display italic font-bold text-xs uppercase border-emerald-500/45"
                >
                  GAS
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
