import React, { useEffect, useState } from 'react';

interface LoadingScreenProps {
  progress: number; // 0..100
  statusLabel: string;
  circuitName: string;
  visible: boolean;
  onExited?: () => void;
}

const RACE_TIPS = [
  'Optimal tire grip sits between 85°C and 105°C — warm them smoothly on lap 1.',
  'Open DRS (Space) on long straights to shed rear drag and gain up to 18 km/h.',
  'Deploy ERS (Shift / E) out of slow hairpins for instant electric acceleration.',
  'Follow close in a rival’s slipstream to pull out and overtake before braking.',
  'Wet conditions cut tire grip — brake earlier and stay smooth on throttle.',
  'Use the racing line color cues: green flat-out, amber lift, red heavy braking.',
];

export const LoadingScreen: React.FC<LoadingScreenProps> = ({
  progress,
  statusLabel,
  circuitName,
  visible,
  onExited,
}) => {
  const [rendered, setRendered] = useState(true);
  const [tipIndex] = useState(() => Math.floor(Math.random() * RACE_TIPS.length));

  useEffect(() => {
    if (!visible) {
      const timer = window.setTimeout(() => {
        setRendered(false);
        onExited?.();
      }, 720);
      return () => window.clearTimeout(timer);
    }
    setRendered(true);
  }, [visible, onExited]);

  if (!rendered) return null;

  const clamped = Math.max(0, Math.min(100, Math.round(progress)));
  const litLights = clamped >= 100 ? 0 : Math.min(5, Math.ceil((clamped / 100) * 5));
  const lightsOut = clamped >= 100;
  const exiting = !visible;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`Loading Apex Corsa: ${clamped}%`}
      data-testid="loading-screen"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-between overflow-hidden select-none hud-safe-pad ${
        exiting ? 'pointer-events-none' : ''
      }`}
    >
      {/* Parting Top & Bottom Carbon Curtains for smooth reveal into sunset menu */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[51%] origin-top will-change-transform"
        style={{
          backgroundColor: '#070a0f',
          backgroundImage:
            'radial-gradient(ellipse 80% 100% at 50% 88%, rgba(225,6,0,0.16) 0%, rgba(11,15,24,0.0) 68%), repeating-linear-gradient(135deg, rgba(255,255,255,0.022) 0px, rgba(255,255,255,0.022) 2px, transparent 2px, transparent 10px)',
          borderBottom: exiting ? '1px solid rgba(255, 196, 88, 0.45)' : '1px solid transparent',
          transform: exiting ? 'scaleY(0)' : 'scaleY(1)',
          transition: 'transform 640ms cubic-bezier(0.22, 1, 0.36, 1) 60ms',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[51%] origin-bottom will-change-transform"
        style={{
          backgroundColor: '#070a0f',
          backgroundImage:
            'radial-gradient(ellipse 80% 100% at 50% 12%, rgba(225,6,0,0.14) 0%, rgba(11,15,24,0.0) 68%), repeating-linear-gradient(135deg, rgba(255,255,255,0.022) 0px, rgba(255,255,255,0.022) 2px, transparent 2px, transparent 10px)',
          borderTop: exiting ? '1px solid rgba(255, 196, 88, 0.45)' : '1px solid transparent',
          transform: exiting ? 'scaleY(0)' : 'scaleY(1)',
          transition: 'transform 640ms cubic-bezier(0.22, 1, 0.36, 1) 60ms',
        }}
      />

      {/* Golden-crimson ignition sweep along the parting seam */}
      {exiting && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
        >
          <div
            className="h-[2.5px] w-[78%] max-w-[680px] anim-reveal-laser"
            style={{
              background:
                'linear-gradient(90deg, transparent 0%, #e10600 22%, #fbbf24 50%, #e10600 78%, transparent 100%)',
              boxShadow: '0 0 26px rgba(251, 191, 36, 0.9), 0 0 10px #e10600',
            }}
          />
        </div>
      )}

      {/* Inner content wrapper fades & lifts cleanly as curtains part */}
      <div
        className={`relative z-10 w-full h-full flex flex-col items-center justify-between ${
          exiting ? 'anim-loading-content-exit' : ''
        }`}
      >
      {/* Top broadcast crimson accent rail */}
      <div className="w-full flex items-center justify-between max-w-[1160px] pt-1 [@media(max-height:520px)]:pt-0">
        <div className="flex items-center gap-2 text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-400">
          <span className="w-4 h-[2px] bg-[#e10600] inline-block" />
          <span>Championship Session</span>
        </div>
        <div className="text-[10px] sm:text-[11px] font-display italic font-bold uppercase tracking-[0.18em] text-slate-300">
          {circuitName}
        </div>
      </div>

      {/* Subtle frame corner brackets */}
      <div className="pointer-events-none absolute top-4 left-4 w-5 h-5 border-t-2 border-l-2 border-white/15 [@media(max-height:520px)]:hidden" />
      <div className="pointer-events-none absolute top-4 right-4 w-5 h-5 border-t-2 border-r-2 border-white/15 [@media(max-height:520px)]:hidden" />
      <div className="pointer-events-none absolute bottom-4 left-4 w-5 h-5 border-b-2 border-l-2 border-white/15 [@media(max-height:520px)]:hidden" />
      <div className="pointer-events-none absolute bottom-4 right-4 w-5 h-5 border-b-2 border-r-2 border-white/15 [@media(max-height:520px)]:hidden" />

      {/* Center Hero Lockup */}
      <div className="flex flex-col items-center gap-6 [@media(max-height:520px)]:gap-3 w-full max-w-[520px] px-4">
        {/* Stylized Winged Motorsport Wordmark & F1 Car Speed Profile */}
        <div className="flex flex-col items-center gap-2 [@media(max-height:520px)]:gap-1">
          <svg
            viewBox="0 0 380 76"
            className="w-[290px] sm:w-[360px] [@media(max-height:520px)]:w-[240px] h-auto drop-shadow-[0_6px_24px_rgba(225,6,0,0.28)]"
            aria-label="Apex Corsa"
            role="img"
          >
            {/* Dynamic red apex chevron wing */}
            <path d="M12 58 L42 14 L64 14 L34 58 Z" fill="#e10600" />
            <path d="M43 58 L61 30 L74 30 L56 58 Z" fill="#f8fafc" />
            <text
              x="84"
              y="42"
              fill="#f8fafc"
              fontFamily="'Chakra Petch', sans-serif"
              fontWeight="700"
              fontStyle="italic"
              fontSize="40"
              letterSpacing="2"
            >
              APEX CORSA
            </text>
            <rect x="85" y="51" width="142" height="3.5" fill="#e10600" />
            <text
              x="237"
              y="58"
              fill="#cbd5e1"
              fontFamily="'Plus Jakarta Sans', sans-serif"
              fontWeight="600"
              fontSize="12"
              letterSpacing="3.4"
            >
              GRAND PRIX
            </text>
          </svg>

          {/* Subtle stylized open-wheel silhouette sweeping under crest */}
          <svg
            viewBox="0 0 360 36"
            className="w-[230px] sm:w-[280px] [@media(max-height:520px)]:w-[185px] h-auto opacity-85"
            aria-hidden="true"
          >
            {/* Speed lines */}
            <line x1="8" y1="22" x2="72" y2="22" stroke="#e10600" strokeWidth="1.5" strokeLinecap="round" opacity="0.7" />
            <line x1="28" y1="15" x2="88" y2="15" stroke="#94a3b8" strokeWidth="1" strokeLinecap="round" opacity="0.45" />
            <line x1="18" y1="28" x2="64" y2="28" stroke="#94a3b8" strokeWidth="1" strokeLinecap="round" opacity="0.35" />
            {/* Sleek F1 side profile */}
            <path
              d="M95 10 L108 10 L114 21 L145 20 L166 13 L188 12 L198 18 L244 19 L276 24 L298 25 L298 28 L94 28 L95 22 L100 22 Z"
              fill="#1e293b"
              stroke="rgba(248,250,252,0.5)"
              strokeWidth="1.1"
              strokeLinejoin="round"
            />
            {/* Halo arch */}
            <path d="M188 12 Q204 7 218 17" fill="none" stroke="#cbd5e1" strokeWidth="1.6" />
            {/* Red racing livery stripe */}
            <path d="M116 22 L272 25" stroke="#e10600" strokeWidth="2.2" strokeLinecap="round" />
            {/* Rear & Front wheels */}
            <circle cx="122" cy="26" r="7.5" fill="#0b0e14" stroke="#64748b" strokeWidth="2" />
            <circle cx="122" cy="26" r="3" fill="#e10600" />
            <circle cx="268" cy="26" r="7" fill="#0b0e14" stroke="#64748b" strokeWidth="2" />
            <circle cx="268" cy="26" r="2.7" fill="#e10600" />
          </svg>
        </div>

        {/* 5-Red-Light F1 Start Gantry Synced to Load Progress */}
        <div
          className="rounded-lg px-5 py-3 [@media(max-height:520px)]:px-4 [@media(max-height:520px)]:py-2 flex items-center gap-3 [@media(max-height:520px)]:gap-2.5 border border-white/15"
          style={{
            background: 'linear-gradient(180deg, rgba(20,25,35,0.95) 0%, rgba(10,13,19,0.98) 100%)',
            boxShadow: '0 12px 30px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.08)',
          }}
        >
          {[0, 1, 2, 3, 4].map((idx) => {
            const on = !lightsOut && idx < litLights;
            return (
              <div
                key={idx}
                className="w-7 h-7 sm:w-8 sm:h-8 [@media(max-height:520px)]:w-6 [@media(max-height:520px)]:h-6 rounded-full border-2 border-slate-700/90 transition-all duration-200"
                style={{
                  background: lightsOut
                    ? 'radial-gradient(circle at 35% 32%, #86efac 0%, #22c55e 52%, #15803d 100%)'
                    : on
                    ? 'radial-gradient(circle at 35% 32%, #ff8a8a 0%, #ff1414 48%, #8f0000 100%)'
                    : 'radial-gradient(circle at 35% 32%, #291a1a 0%, #110909 78%)',
                  boxShadow: lightsOut
                    ? '0 0 16px rgba(34,197,94,0.75)'
                    : on
                    ? '0 0 18px rgba(255,24,24,0.9)'
                    : 'inset 0 2px 5px rgba(0,0,0,0.85)',
                }}
              />
            );
          })}
        </div>

        {/* Telemetry Progress Bar & Live Status */}
        <div className="w-full flex flex-col gap-2 [@media(max-height:520px)]:gap-1.5">
          <div className="flex items-baseline justify-between gap-3">
            <span
              data-testid="loading-status"
              className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.16em] text-slate-300 truncate"
            >
              {statusLabel}
            </span>
            <span className="font-mono-num font-bold text-sm sm:text-base text-white shrink-0">
              {clamped}%
            </span>
          </div>

          {/* Track bar with animated diagonal sheen */}
          <div className="relative h-2.5 [@media(max-height:520px)]:h-2 w-full rounded-[3px] bg-white/[0.08] border border-white/10 overflow-hidden">
            <div
              className="loading-bar-fill h-full rounded-[2px] transition-[width] duration-250 ease-out relative"
              style={{
                width: `${clamped}%`,
                background: lightsOut
                  ? 'linear-gradient(90deg, #16a34a 0%, #22c55e 75%, #86efac 100%)'
                  : 'linear-gradient(90deg, #990400 0%, #e10600 68%, #ff4d47 100%)',
                boxShadow: lightsOut
                  ? '0 0 14px rgba(34,197,94,0.65)'
                  : '0 0 14px rgba(225,6,0,0.7)',
              }}
            />
          </div>

          {/* Subtle tick marks beneath bar */}
          <div className="flex justify-between text-[9px] font-mono-num text-slate-500 px-0.5">
            <span>00</span>
            <span>25</span>
            <span>50</span>
            <span>75</span>
            <span>100</span>
          </div>
        </div>
      </div>

      {/* Bottom Trackside Tip */}
      <div className="w-full max-w-[680px] text-center pb-2 [@media(max-height:520px)]:pb-0.5 flex flex-col items-center gap-1.5">
        <div className="flex items-center gap-2 text-[10px] sm:text-xs text-slate-400">
          <span className="font-display italic font-bold uppercase tracking-widest text-[#e10600]">Tip</span>
          <span className="text-slate-300/90">{RACE_TIPS[tipIndex]}</span>
        </div>
      </div>
      </div>
    </div>
  );
};
