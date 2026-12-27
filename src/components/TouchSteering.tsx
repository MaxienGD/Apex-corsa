import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, MoveHorizontal } from 'lucide-react';

export type SteerControlMode = 'buttons' | 'slider';

const STEER_MODE_KEY = 'apex_corsa_steer_mode_v1';

export function loadSteerControlMode(): SteerControlMode {
  try {
    const saved = localStorage.getItem(STEER_MODE_KEY);
    if (saved === 'slider' || saved === 'buttons') return saved;
  } catch {
    // ignore storage failures
  }
  return 'buttons';
}

export function saveSteerControlMode(mode: SteerControlMode): void {
  try {
    localStorage.setItem(STEER_MODE_KEY, mode);
  } catch {
    // ignore storage failures
  }
}

interface TouchSteeringProps {
  compact?: boolean;
  onSteer: (value: number) => void; // continuous -1..+1
}

export const TouchSteering: React.FC<TouchSteeringProps> = ({ compact = false, onSteer }) => {
  const [mode, setMode] = useState<SteerControlMode>(loadSteerControlMode);
  const [steerVal, setSteerVal] = useState(0); // -1..+1 for crisp visual feedback
  const activePointerId = useRef<number | null>(null);
  const railRef = useRef<HTMLDivElement | null>(null);

  const applySteer = (next: number) => {
    const clamped = Math.max(-1, Math.min(1, next));
    setSteerVal(clamped);
    onSteer(clamped);
  };

  // Guaranteed reset on window blur / backgrounding / unmount
  useEffect(() => {
    const reset = () => {
      activePointerId.current = null;
      setSteerVal(0);
      onSteer(0);
    };
    const onVis = () => {
      if (document.hidden) reset();
    };
    window.addEventListener('blur', reset);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('blur', reset);
      document.removeEventListener('visibilitychange', onVis);
      onSteer(0);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleMode = (next: SteerControlMode) => {
    if (next === mode) return;
    activePointerId.current = null;
    applySteer(0);
    setMode(next);
    saveSteerControlMode(next);
  };

  const computeFromClientX = (clientX: number) => {
    const el = railRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const norm = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1; // -1..+1

    if (mode === 'buttons') {
      // Generous center slide transition with tiny deadzone so sliding Left ↔ Right feels crisp
      if (Math.abs(norm) < 0.06) {
        applySteer(0);
      } else {
        applySteer(norm < 0 ? -1 : 1);
      }
    } else {
      // Smooth proportional analog steering with small deadzone & subtle precision curve
      const dead = 0.07;
      const abs = Math.abs(norm);
      if (abs <= dead) {
        applySteer(0);
      } else {
        const scaled = Math.min(1, (abs - dead) / (1 - dead));
        const curved = Math.pow(scaled, 1.3);
        applySteer(Math.sign(norm) * curved);
      }
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (activePointerId.current !== null) return;
    activePointerId.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if unsupported
    }
    computeFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    e.preventDefault();
    computeFromClientX(e.clientX);
  };

  const handlePointerRelease = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    activePointerId.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    applySteer(0);
  };

  const leftActive = steerVal < -0.05;
  const rightActive = steerVal > 0.05;
  const fillWidthPct = Math.abs(steerVal) * 50;
  const fillLeftPct = steerVal >= 0 ? 50 : 50 - fillWidthPct;
  const thumbPct = 50 + steerVal * 42;
  const isHighLock = Math.abs(steerVal) > 0.72;

  return (
    <div className="pointer-events-auto flex flex-col items-start gap-1 shrink-0">
      {/* Compact 1-tap mode switcher: Buttons vs Analog Slider */}
      <div
        role="group"
        aria-label="Steering mode"
        className="flex items-center gap-0.5 p-0.5 rounded-md border border-white/12 bg-[rgba(10,14,20,0.88)]"
      >
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            toggleMode('buttons');
          }}
          aria-pressed={mode === 'buttons'}
          title="Left / Right steering buttons"
          className={`px-1.5 py-[2px] rounded-[4px] text-[9px] font-display font-bold uppercase tracking-wider flex items-center gap-0.5 cursor-pointer transition-colors ${
            mode === 'buttons'
              ? 'bg-[#e10600] text-white'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <ChevronLeft className="w-2.5 h-2.5" />
          <ChevronRight className="w-2.5 h-2.5 -ml-1" />
          <span>Pads</span>
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            toggleMode('slider');
          }}
          aria-pressed={mode === 'slider'}
          title="Smooth analog steering slider"
          className={`px-1.5 py-[2px] rounded-[4px] text-[9px] font-display font-bold uppercase tracking-wider flex items-center gap-0.5 cursor-pointer transition-colors ${
            mode === 'slider'
              ? 'bg-[#e10600] text-white'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <MoveHorizontal className="w-2.5 h-2.5" />
          <span>Slider</span>
        </button>
      </div>

      {/* Main Steering Control Surface */}
      {mode === 'buttons' ? (
        <div
          ref={railRef}
          role="group"
          aria-label="Steering controls"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerRelease}
          onPointerCancel={handlePointerRelease}
          className={`touch-btn grid grid-cols-2 gap-2 select-none ${
            compact ? 'w-[172px] h-[68px]' : 'w-[152px] h-[58px]'
          }`}
        >
          {/* LEFT PADDLE */}
          <div
            data-steer-dir="left"
            data-active={leftActive}
            className="touch-btn relative rounded-xl flex flex-col items-center justify-center overflow-hidden border transition-all duration-75"
            style={{
              background: leftActive
                ? 'linear-gradient(135deg, rgba(225,6,0,0.48) 0%, rgba(20,24,33,0.95) 100%)'
                : 'linear-gradient(180deg, rgba(20,25,35,0.92) 0%, rgba(11,15,22,0.94) 100%)',
              borderColor: leftActive ? 'rgba(255,107,100,0.9)' : 'rgba(255,255,255,0.18)',
              boxShadow: leftActive
                ? '0 0 18px rgba(225,6,0,0.4), inset 0 1px 0 rgba(255,255,255,0.22)'
                : '0 8px 20px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.1)',
              transform: leftActive ? 'scale(0.95)' : 'scale(1)',
            }}
          >
            {/* Outer edge active accent stripe */}
            <span
              className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r-full transition-colors"
              style={{ backgroundColor: leftActive ? '#ff4d47' : 'rgba(255,255,255,0.16)' }}
            />
            <ChevronLeft
              className={`${compact ? 'w-8 h-8' : 'w-7 h-7'} stroke-[2.6] transition-transform`}
              style={{
                color: leftActive ? '#ffffff' : '#cbd5e1',
                transform: leftActive ? 'translateX(-2px)' : 'none',
              }}
            />
            <span
              className={`text-[8px] font-display font-bold tracking-[0.2em] uppercase leading-none ${
                leftActive ? 'text-white' : 'text-slate-400'
              }`}
            >
              Left
            </span>
          </div>

          {/* RIGHT PADDLE */}
          <div
            data-steer-dir="right"
            data-active={rightActive}
            className="touch-btn relative rounded-xl flex flex-col items-center justify-center overflow-hidden border transition-all duration-75"
            style={{
              background: rightActive
                ? 'linear-gradient(225deg, rgba(225,6,0,0.48) 0%, rgba(20,24,33,0.95) 100%)'
                : 'linear-gradient(180deg, rgba(20,25,35,0.92) 0%, rgba(11,15,22,0.94) 100%)',
              borderColor: rightActive ? 'rgba(255,107,100,0.9)' : 'rgba(255,255,255,0.18)',
              boxShadow: rightActive
                ? '0 0 18px rgba(225,6,0,0.4), inset 0 1px 0 rgba(255,255,255,0.22)'
                : '0 8px 20px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.1)',
              transform: rightActive ? 'scale(0.95)' : 'scale(1)',
            }}
          >
            {/* Outer edge active accent stripe */}
            <span
              className="absolute right-0 top-2.5 bottom-2.5 w-[3px] rounded-l-full transition-colors"
              style={{ backgroundColor: rightActive ? '#ff4d47' : 'rgba(255,255,255,0.16)' }}
            />
            <ChevronRight
              className={`${compact ? 'w-8 h-8' : 'w-7 h-7'} stroke-[2.6] transition-transform`}
              style={{
                color: rightActive ? '#ffffff' : '#cbd5e1',
                transform: rightActive ? 'translateX(2px)' : 'none',
              }}
            />
            <span
              className={`text-[8px] font-display font-bold tracking-[0.2em] uppercase leading-none ${
                rightActive ? 'text-white' : 'text-slate-400'
              }`}
            >
              Right
            </span>
          </div>
        </div>
      ) : (
        /* ANALOG STEERING SLIDER RAIL */
        <div
          ref={railRef}
          role="slider"
          aria-label="Steering slider"
          aria-valuemin={-100}
          aria-valuemax={100}
          aria-valuenow={Math.round(steerVal * 100)}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerRelease}
          onPointerCancel={handlePointerRelease}
          className={`touch-btn hud-panel relative rounded-2xl flex items-center select-none overflow-hidden ${
            compact ? 'w-[186px] h-[66px]' : 'w-[162px] h-[56px]'
          }`}
        >
          {/* Subtle calibration ticks */}
          <div className="absolute inset-x-4 top-2 flex justify-between items-center pointer-events-none">
            {[0, 1, 2, 3, 4].map((t) => (
              <span
                key={t}
                className={t === 2 ? 'w-[2px] h-2 bg-white/55 rounded-full' : 'w-[1px] h-1.5 bg-white/20'}
              />
            ))}
          </div>

          {/* Left / Right subtle guide chevrons */}
          <div className="absolute inset-x-2.5 flex items-center justify-between pointer-events-none">
            <ChevronLeft className={`w-4 h-4 ${leftActive ? 'text-white' : 'text-slate-500'}`} />
            <ChevronRight className={`w-4 h-4 ${rightActive ? 'text-white' : 'text-slate-500'}`} />
          </div>

          {/* Inner track groove */}
          <div className="relative mx-4 w-full h-2 rounded-full bg-white/10 overflow-hidden pointer-events-none">
            {/* Dynamic proportional fill expanding from center */}
            <div
              className="absolute top-0 bottom-0 rounded-full transition-[background-color] duration-75"
              style={{
                left: `${fillLeftPct}%`,
                width: `${fillWidthPct}%`,
                backgroundColor: isHighLock ? '#ff3b30' : '#38bdf8',
                boxShadow: isHighLock ? '0 0 10px rgba(255,59,48,0.8)' : '0 0 8px rgba(56,189,248,0.6)',
              }}
            />
          </div>

          {/* Floating tactile steering puck */}
          <div
            className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-10 h-10 rounded-full border-2 flex items-center justify-center pointer-events-none"
            style={{
              left: `${thumbPct}%`,
              background:
                Math.abs(steerVal) > 0.05
                  ? 'linear-gradient(180deg, #ef4444 0%, #b91c1c 100%)'
                  : 'linear-gradient(180deg, #334155 0%, #1e293b 100%)',
              borderColor: Math.abs(steerVal) > 0.05 ? '#ffffff' : 'rgba(255,255,255,0.45)',
              boxShadow:
                Math.abs(steerVal) > 0.05
                  ? '0 0 14px rgba(225,6,0,0.65), 0 4px 10px rgba(0,0,0,0.5)'
                  : '0 4px 10px rgba(0,0,0,0.55)',
            }}
          >
            <span className="w-1 h-4 rounded-full bg-white/90" />
          </div>
        </div>
      )}
    </div>
  );
};
