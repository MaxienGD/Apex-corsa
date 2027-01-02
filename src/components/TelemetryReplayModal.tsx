import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Pause,
  Play,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  computeTelemetrySeries,
  ReplayFrame,
  sampleReplayFrame,
} from '../game/telemetryReplay';

interface TelemetryReplayModalProps {
  frames: ReplayFrame[];
  onScrub: (timeMs: number, cameraMode: 'chase' | 'orbit') => void;
  onClose: () => void;
}

const SPEED_OPTIONS = [0.5, 1, 2] as const;

function formatReplayClock(ms: number): string {
  const safe = Math.max(0, ms);
  const mins = Math.floor(safe / 60000);
  const secs = Math.floor((safe % 60000) / 1000);
  const tenths = Math.floor((safe % 1000) / 100);
  return `${mins}:${secs.toString().padStart(2, '0')}.${tenths}`;
}

export const TelemetryReplayModal: React.FC<TelemetryReplayModalProps> = ({
  frames,
  onScrub,
  onClose,
}) => {
  const startMs = frames[0]?.tMs ?? 0;
  const endMs = frames[frames.length - 1]?.tMs ?? 0;
  const durationMs = Math.max(1, endMs - startMs);

  const [currentMs, setCurrentMs] = useState<number>(startMs);
  const [playing, setPlaying] = useState<boolean>(true);
  const [speed, setSpeed] = useState<number>(1);
  const [cameraMode, setCameraMode] = useState<'chase' | 'orbit'>('chase');

  const rafRef = useRef<number>(0);
  const lastTickRef = useRef<number>(0);
  const timeRef = useRef<number>(startMs);
  const camRef = useRef<'chase' | 'orbit'>(cameraMode);
  const speedRef = useRef<number>(speed);
  const playingRef = useRef<boolean>(playing);

  useEffect(() => {
    camRef.current = cameraMode;
  }, [cameraMode]);

  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  // Reset when a new replay buffer arrives
  useEffect(() => {
    const first = frames[0]?.tMs ?? 0;
    timeRef.current = first;
    setCurrentMs(first);
    setPlaying(true);
    onScrub(first, camRef.current);
  }, [frames]);

  // Playback loop synchronized to requestAnimationFrame
  useEffect(() => {
    if (frames.length === 0) return;
    lastTickRef.current = performance.now();

    const step = (now: number) => {
      const dt = Math.min(80, Math.max(0, now - lastTickRef.current));
      lastTickRef.current = now;

      if (playingRef.current) {
        let next = timeRef.current + dt * speedRef.current;
        if (next >= endMs) {
          next = endMs;
          setPlaying(false);
        }
        timeRef.current = next;
        setCurrentMs(next);
        onScrub(next, camRef.current);
      } else {
        // Keep orbit camera rotating cleanly even while paused
        if (camRef.current === 'orbit') {
          onScrub(timeRef.current, 'orbit');
        }
      }
      rafRef.current = window.requestAnimationFrame(step);
    };

    rafRef.current = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(rafRef.current);
    };
  }, [frames.length, endMs, onScrub]);

  // Keyboard shortcuts: Space play/pause, Esc close, C toggle camera
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.code === 'Space') {
        e.preventDefault();
        setPlaying((p) => {
          if (!p && timeRef.current >= endMs) {
            timeRef.current = startMs;
            setCurrentMs(startMs);
            onScrub(startMs, camRef.current);
          }
          return !p;
        });
      } else if (e.code === 'KeyC') {
        e.preventDefault();
        setCameraMode((prev) => {
          const next = prev === 'chase' ? 'orbit' : 'chase';
          onScrub(timeRef.current, next);
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [endMs, startMs, onClose, onScrub]);

  const series = useMemo(() => computeTelemetrySeries(frames, 180), [frames]);

  const lapMarkers = useMemo(() => {
    const marks: Array<{ lap: number; pct: number }> = [];
    let lastLap = frames[0]?.lap ?? 1;
    for (let i = 1; i < frames.length; i++) {
      const f = frames[i];
      if (f.lap > lastLap) {
        lastLap = f.lap;
        const pct = ((f.tMs - startMs) / durationMs) * 100;
        marks.push({ lap: f.lap, pct: Math.max(0, Math.min(100, pct)) });
      }
    }
    return marks;
  }, [frames, startMs, durationMs]);

  const { speedPath, throttlePath, brakePath, maxSpeed } = useMemo(() => {
    if (series.length < 2) {
      return { speedPath: '', throttlePath: '', brakePath: '', maxSpeed: 340 };
    }
    const peak = Math.max(260, ...series.map((s) => s.speedKmh));
    const width = 1000;
    const height = 100;
    const n = series.length - 1;
    const speedPts: string[] = [];
    const thrPts: string[] = [];
    const brkPts: string[] = [];

    for (let i = 0; i < series.length; i++) {
      const s = series[i];
      const x = ((i / n) * width).toFixed(1);
      const sy = (height - 8 - (s.speedKmh / peak) * (height - 16)).toFixed(1);
      const ty = (height - 6 - Math.max(0, Math.min(1, s.throttle)) * (height - 14)).toFixed(1);
      const by = (height - 6 - Math.max(0, Math.min(1, s.brake)) * (height - 14)).toFixed(1);
      const cmd = i === 0 ? 'M' : 'L';
      speedPts.push(`${cmd} ${x} ${sy}`);
      thrPts.push(`${cmd} ${x} ${ty}`);
      brkPts.push(`${cmd} ${x} ${by}`);
    }

    return {
      speedPath: speedPts.join(' '),
      throttlePath: thrPts.join(' '),
      brakePath: brkPts.join(' '),
      maxSpeed: Math.round(peak),
    };
  }, [series]);

  const activeFrame = useMemo(
    () => sampleReplayFrame(frames, currentMs),
    [frames, currentMs]
  );

  const progressPct = Math.max(0, Math.min(100, ((currentMs - startMs) / durationMs) * 100));

  const handleSeek = (nextMs: number) => {
    const clamped = Math.max(startMs, Math.min(endMs, nextMs));
    timeRef.current = clamped;
    setCurrentMs(clamped);
    onScrub(clamped, cameraMode);
  };

  const handleRestart = () => {
    timeRef.current = startMs;
    setCurrentMs(startMs);
    setPlaying(true);
    onScrub(startMs, cameraMode);
  };

  const handleTogglePlay = () => {
    setPlaying((p) => {
      if (!p && timeRef.current >= endMs) {
        timeRef.current = startMs;
        setCurrentMs(startMs);
        onScrub(startMs, cameraMode);
      }
      return !p;
    });
  };

  const handleCycleCamera = () => {
    const next = cameraMode === 'chase' ? 'orbit' : 'chase';
    setCameraMode(next);
    onScrub(timeRef.current, next);
  };

  if (frames.length === 0) {
    return (
      <div className="fixed inset-x-0 bottom-0 z-40 p-3 flex justify-center pointer-events-none">
        <div className="pointer-events-auto f1-tower-main border border-white/20 rounded-md px-5 py-3 flex items-center gap-4 text-xs text-slate-200 shadow-[0_-12px_36px_rgba(0,0,0,0.72)]">
          <span>No replay frames recorded yet. Complete a few seconds on track first.</span>
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 rounded border border-white/25 bg-white/10 hover:bg-white/20 text-white font-display font-bold uppercase tracking-wider cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    );
  }

  const thrPct = Math.round((activeFrame?.throttle ?? 0) * 100);
  const brkPct = Math.round((activeFrame?.brake ?? 0) * 100);

  return (
    <div
      className="fixed inset-0 z-40 pointer-events-none flex flex-col justify-between p-2.5 sm:p-4"
      data-telemetry-replay="true"
    >
      {/* Top Broadcast Replay Badge + Close */}
      <div className="flex items-start justify-between gap-2 w-full">
        <div className="f1-tower-main border border-white/20 border-l-[3px] border-l-cyan-400 rounded-[3px] px-3 py-1.5 flex items-center gap-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.6)]">
          <span className="font-display italic font-bold text-xs tracking-[0.16em] uppercase text-cyan-300">
            Replay & Telemetry
          </span>
          <span className="text-white/25">|</span>
          <span className="font-mono-num text-[11px] font-bold text-white">
            L{activeFrame?.lap ?? 1}
          </span>
          <span className="font-mono-num text-[11px] text-slate-300">
            {formatReplayClock(currentMs - startMs)} / {formatReplayClock(durationMs)}
          </span>
        </div>

        <button
          type="button"
          data-replay-close="true"
          onClick={onClose}
          className="pointer-events-auto h-8 px-3 rounded-[3px] f1-tower-main border border-white/25 hover:border-white/60 text-white font-display font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shadow-[0_8px_24px_rgba(0,0,0,0.6)]"
        >
          <X className="w-3.5 h-3.5" />
          Exit Replay
        </button>
      </div>

      {/* Bottom Docked Telemetry & Scrubber Deck (keeps live 3D scene open above) */}
      <div
        className="pointer-events-auto w-full max-w-[1040px] mx-auto rounded-md border border-white/20 shadow-[0_-14px_44px_rgba(0,0,0,0.78)] px-3 py-2.5 sm:px-4 sm:py-3 flex flex-col gap-2 [@media(max-height:520px)]:py-2 [@media(max-height:520px)]:gap-1.5"
        style={{ backgroundColor: 'rgba(10, 14, 21, 0.94)' }}
      >
        {/* Row 1: Live Readout Chips + Transport Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
            <div className="px-2 py-1 rounded bg-white/[0.06] border border-white/10 flex items-baseline gap-1">
              <span className="font-mono-num text-sm sm:text-base font-bold text-white leading-none">
                {Math.round(activeFrame?.speedKmh ?? 0)}
              </span>
              <span className="text-[9px] font-display uppercase tracking-wider text-slate-400">KM/H</span>
            </div>
            <div className="px-2 py-1 rounded bg-white/[0.06] border border-white/10 flex items-baseline gap-1">
              <span className="text-[9px] font-display uppercase tracking-wider text-slate-400">G</span>
              <span className="font-display text-sm sm:text-base font-bold text-white leading-none">
                {activeFrame?.gear === -1 ? 'R' : activeFrame?.gear === 0 ? 'N' : activeFrame?.gear ?? 1}
              </span>
            </div>
            <div className="px-2 py-1 rounded bg-emerald-500/10 border border-emerald-400/30 flex items-baseline gap-1">
              <span className="text-[9px] font-display uppercase tracking-wider text-emerald-300">THR</span>
              <span className="font-mono-num text-xs font-bold text-emerald-200 leading-none">{thrPct}%</span>
            </div>
            <div className="px-2 py-1 rounded bg-red-500/10 border border-red-400/30 flex items-baseline gap-1">
              <span className="text-[9px] font-display uppercase tracking-wider text-red-300">BRK</span>
              <span className="font-mono-num text-xs font-bold text-red-200 leading-none">{brkPct}%</span>
            </div>
            <div
              className={`px-2 py-1 rounded border text-[9.5px] font-display font-bold uppercase tracking-wider ${
                activeFrame?.drs
                  ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                  : 'bg-white/[0.03] border-white/10 text-slate-500'
              }`}
            >
              DRS
            </div>
            <div
              className={`px-2 py-1 rounded border text-[9.5px] font-display font-bold uppercase tracking-wider ${
                activeFrame?.ers
                  ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                  : 'bg-white/[0.03] border-white/10 text-slate-500'
              }`}
            >
              ERS
            </div>
          </div>

          <div className="flex items-center gap-1.5 ml-auto">
            <button
              type="button"
              onClick={handleRestart}
              title="Restart replay"
              aria-label="Restart replay"
              className="w-8 h-7 rounded border border-white/20 bg-white/[0.06] hover:bg-white/[0.14] text-white flex items-center justify-center cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              data-replay-play="true"
              onClick={handleTogglePlay}
              className="h-7 px-3 rounded bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-display font-bold text-xs uppercase tracking-wider flex items-center gap-1 cursor-pointer"
            >
              {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-slate-950" />}
              {playing ? 'Pause' : 'Play'}
            </button>
            <div className="flex items-center rounded border border-white/15 overflow-hidden">
              {SPEED_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setSpeed(opt)}
                  className={`h-7 px-2 font-mono-num text-[10.5px] font-bold cursor-pointer ${
                    speed === opt
                      ? 'bg-white text-slate-950'
                      : 'bg-white/[0.04] text-slate-300 hover:bg-white/[0.12]'
                  }`}
                >
                  {opt}×
                </button>
              ))}
            </div>
            <button
              type="button"
              data-replay-camera="true"
              onClick={handleCycleCamera}
              className="h-7 px-2.5 rounded border border-white/20 bg-white/[0.06] hover:bg-white/[0.14] text-white font-display font-bold text-[10.5px] uppercase tracking-wider flex items-center gap-1 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 text-cyan-300" />
              {cameraMode === 'chase' ? 'Chase' : 'Orbit'}
            </button>
          </div>
        </div>

        {/* Row 2: Interactive SVG Speed / Throttle / Brake Telemetry Trace */}
        <div
          className="relative h-[68px] [@media(max-height:520px)]:h-[48px] w-full rounded border border-white/10 overflow-hidden cursor-ew-resize select-none"
          style={{ backgroundColor: 'rgba(6, 9, 14, 0.92)' }}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
            handleSeek(startMs + frac * durationMs);
          }}
        >
          <svg viewBox="0 0 1000 100" preserveAspectRatio="none" className="w-full h-full block">
            {/* Horizontal grid lines */}
            <line x1="0" y1="25" x2="1000" y2="25" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
            <line x1="0" y1="50" x2="1000" y2="50" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
            <line x1="0" y1="75" x2="1000" y2="75" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />

            {/* Lap split vertical ticks */}
            {lapMarkers.map((m) => {
              const lx = (m.pct / 100) * 1000;
              return (
                <line
                  key={`lap-${m.lap}`}
                  x1={lx}
                  y1="0"
                  x2={lx}
                  y2="100"
                  stroke="rgba(251,191,36,0.38)"
                  strokeWidth="1.5"
                  strokeDasharray="4 3"
                />
              );
            })}

            {/* Telemetry curves */}
            {throttlePath && (
              <path d={throttlePath} fill="none" stroke="rgba(52,211,153,0.75)" strokeWidth="1.6" />
            )}
            {brakePath && (
              <path d={brakePath} fill="none" stroke="rgba(248,113,113,0.85)" strokeWidth="1.6" />
            )}
            {speedPath && (
              <path d={speedPath} fill="none" stroke="#38bdf8" strokeWidth="2.4" />
            )}

            {/* Moving playhead line */}
            <line
              x1={(progressPct / 100) * 1000}
              y1="0"
              x2={(progressPct / 100) * 1000}
              y2="100"
              stroke="#ffffff"
              strokeWidth="2"
            />
          </svg>

          {/* Compact trace legend & peak speed */}
          <div className="pointer-events-none absolute top-1 left-2 flex items-center gap-2 text-[9px] font-display font-bold uppercase tracking-wider">
            <span className="text-sky-300">Speed</span>
            <span className="text-emerald-300">Throttle</span>
            <span className="text-red-300">Brake</span>
          </div>
          <div className="pointer-events-none absolute top-1 right-2 font-mono-num text-[9px] text-slate-400">
            Peak {maxSpeed} km/h
          </div>
        </div>

        {/* Row 3: Timeline Scrubber with lap ticks */}
        <div className="relative flex items-center gap-2">
          <span className="font-mono-num text-[10px] text-slate-400 w-10 shrink-0">
            {formatReplayClock(currentMs - startMs)}
          </span>
          <div className="relative flex-1 flex items-center">
            {lapMarkers.map((m) => (
              <span
                key={`lbl-${m.lap}`}
                className="pointer-events-none absolute -top-2.5 text-[8.5px] font-mono-num font-bold text-amber-300 -translate-x-1/2"
                style={{ left: `${m.pct}%` }}
              >
                L{m.lap}
              </span>
            ))}
            <input
              type="range"
              aria-label="Replay timeline scrubber"
              min={startMs}
              max={endMs}
              step={16}
              value={currentMs}
              onChange={(e) => handleSeek(Number(e.target.value))}
              className="w-full h-1.5 accent-cyan-400 cursor-pointer"
            />
          </div>
          <span className="font-mono-num text-[10px] text-slate-400 w-10 text-right shrink-0">
            {formatReplayClock(durationMs)}
          </span>
        </div>
      </div>
    </div>
  );
};
