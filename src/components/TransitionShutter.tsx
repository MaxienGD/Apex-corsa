import React from 'react';

export type ScreenTransitionPhase =
  | 'idle'
  | 'menu-arrive'
  | 'to-garage-out'
  | 'to-garage-in'
  | 'to-menu-out'
  | 'to-menu-in'
  | 'to-race-out'
  | 'to-race-in'
  | 'to-tt-out'
  | 'to-tt-in';

interface TransitionShutterProps {
  phase: ScreenTransitionPhase;
  accentColor: string;
  circuitName: string;
}

export const TransitionShutter: React.FC<TransitionShutterProps> = ({
  phase,
  accentColor,
  circuitName,
}) => {
  const isClosing =
    phase === 'to-garage-out' ||
    phase === 'to-menu-out' ||
    phase === 'to-race-out' ||
    phase === 'to-tt-out';

  const isOpening =
    phase === 'to-garage-in' ||
    phase === 'to-menu-in' ||
    phase === 'to-race-in' ||
    phase === 'to-tt-in';

  const isActive = isClosing || isOpening;

  const isRace = phase === 'to-race-out' || phase === 'to-race-in';
  const isTimeTrial = phase === 'to-tt-out' || phase === 'to-tt-in';
  const isGarage = phase === 'to-garage-out' || phase === 'to-garage-in';

  const transitionKey = isRace
    ? 'to-race'
    : isTimeTrial
      ? 'to-tt'
      : isGarage
        ? 'to-garage'
        : 'to-menu';

  const title = isRace
    ? 'Heading to the Grid'
    : isTimeTrial
      ? 'Leaving Pit Lane'
      : isGarage
        ? 'Entering Pit Garage'
        : 'Returning to Circuit';

  const subtitle = isRace || isTimeTrial ? circuitName : null;

  const beamColor = accentColor;

  return (
    <div
      className="fixed inset-0 z-40 pointer-events-none overflow-hidden"
      aria-hidden="true"
      data-transition-phase={phase}
    >
      {/* Top Carbon Pit-Lane Shutter */}
      <div
        className="absolute inset-x-0 top-0 h-[51%] origin-top will-change-transform"
        style={{
          background:
            'linear-gradient(180deg, #05070c 0%, #0d121b 100%), repeating-linear-gradient(135deg, rgba(255,255,255,0.018) 0px, rgba(255,255,255,0.018) 2px, transparent 2px, transparent 10px)',
          borderBottom: isActive ? `1px solid ${beamColor}44` : '1px solid transparent',
          transform: isClosing ? 'scaleY(1)' : 'scaleY(0)',
          transition: isClosing
            ? 'transform 350ms cubic-bezier(0.65, 0, 0.85, 0.35)'
            : 'transform 560ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      />
      {/* Bottom Carbon Pit-Lane Shutter */}
      <div
        className="absolute inset-x-0 bottom-0 h-[51%] origin-bottom will-change-transform"
        style={{
          background:
            'linear-gradient(0deg, #05070c 0%, #0d121b 100%), repeating-linear-gradient(135deg, rgba(255,255,255,0.018) 0px, rgba(255,255,255,0.018) 2px, transparent 2px, transparent 10px)',
          borderTop: isActive ? `1px solid ${beamColor}44` : '1px solid transparent',
          transform: isClosing ? 'scaleY(1)' : 'scaleY(0)',
          transition: isClosing
            ? 'transform 350ms cubic-bezier(0.65, 0, 0.85, 0.35)'
            : 'transform 560ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      />

      {/* Soft Cinema Crossfade Layer */}
      <div
        className="absolute inset-0 bg-[#06090f]"
        style={{
          opacity: isClosing ? 0.9 : 0,
          transition: isClosing ? 'opacity 320ms ease-in' : 'opacity 480ms ease-out',
        }}
      />

      {/* Centered Broadcast Cue & Laser Seam Sweep */}
      {isActive && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 px-4">
          <div
            key={`label-${transitionKey}`}
            className="flex flex-col items-center gap-1 anim-curtain-label"
          >
            <span className="font-display italic font-bold text-sm sm:text-base uppercase text-white text-center drop-shadow-[0_2px_12px_rgba(0,0,0,0.92)]">
              {title}
            </span>
            {subtitle && (
              <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.26em] text-amber-300/95">
                {subtitle}
              </span>
            )}
          </div>
          <div
            key={`laser-${transitionKey}`}
            className="h-[2px] w-[66%] max-w-[460px] anim-laser-sweep"
            style={{
              background: `linear-gradient(90deg, transparent 0%, ${beamColor} 28%, #ffffff 50%, ${beamColor} 72%, transparent 100%)`,
              boxShadow: `0 0 24px ${beamColor}, 0 0 8px #ffffff`,
            }}
          />
        </div>
      )}
    </div>
  );
};
