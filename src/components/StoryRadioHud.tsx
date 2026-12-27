import React, { useEffect } from 'react';
import { Radio } from 'lucide-react';
import { StoryChoiceKey, StoryChoiceOption, StorySpeaker } from '../game/storyMode';

export interface ActiveRadioPopup {
  speaker: StorySpeaker;
  role: string;
  text: string;
  keyId: string;
}

export interface ActiveStoryChoicePrompt {
  episodeNumber: number;
  prompt: string;
  trigger: string;
  options: [StoryChoiceOption, StoryChoiceOption];
}

interface StoryRadioHudProps {
  radio: ActiveRadioPopup | null;
  choicePrompt: ActiveStoryChoicePrompt | null;
  onSelectChoice: (key: StoryChoiceKey) => void;
}

const SPEAKER_STYLES: Record<StorySpeaker, { color: string; bg: string; label: string }> = {
  MARCUS: {
    color: '#00e5ff',
    bg: 'rgba(0, 229, 255, 0.14)',
    label: 'MARCUS · ENGINEER',
  },
  JULIAN: {
    color: '#f59e0b',
    bg: 'rgba(245, 158, 11, 0.14)',
    label: 'JULIAN VANCE · #18',
  },
  VIKTOR: {
    color: '#ef4444',
    bg: 'rgba(239, 68, 68, 0.14)',
    label: 'VIKTOR KROLL · APX',
  },
};

export const StoryRadioHud: React.FC<StoryRadioHudProps> = ({
  radio,
  choicePrompt,
  onSelectChoice,
}) => {
  // Allow fast keyboard selection [1] / [2] while racing
  useEffect(() => {
    if (!choicePrompt) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '1') {
        e.preventDefault();
        onSelectChoice('A');
      } else if (e.key === '2') {
        e.preventDefault();
        onSelectChoice('B');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [choicePrompt, onSelectChoice]);

  return (
    <>
      {/* Compact F1 Team Radio Pop-up (< 16 words, clear of track sightline & timing tower) */}
      {radio && (
        <div
          key={radio.keyId}
          className="fixed left-3 sm:left-4 bottom-[106px] sm:bottom-[116px] [@media(max-height:520px)]:bottom-[76px] z-20 pointer-events-none max-w-[270px] sm:max-w-[300px] anim-broadcast-in"
          role="status"
          aria-live="polite"
        >
          <div
            className="rounded border overflow-hidden shadow-[0_10px_28px_rgba(0,0,0,0.65)]"
            style={{
              backgroundColor: 'rgba(10, 14, 20, 0.92)',
              borderColor: SPEAKER_STYLES[radio.speaker].color,
            }}
          >
            <div
              className="px-2.5 py-1 flex items-center justify-between gap-2 border-b border-white/10"
              style={{ backgroundColor: SPEAKER_STYLES[radio.speaker].bg }}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <Radio
                  className="w-3 h-3 shrink-0"
                  style={{ color: SPEAKER_STYLES[radio.speaker].color }}
                />
                <span
                  className="font-display italic font-bold text-[10px] tracking-[0.14em] uppercase truncate"
                  style={{ color: SPEAKER_STYLES[radio.speaker].color }}
                >
                  {SPEAKER_STYLES[radio.speaker].label}
                </span>
              </div>
              <span className="flex items-end gap-[2px] h-2.5 shrink-0" aria-hidden="true">
                {[0.55, 1, 0.45, 0.85, 0.6].map((h, i) => (
                  <span
                    key={i}
                    className="w-[2px] rounded-full animate-pulse"
                    style={{
                      height: `${Math.round(h * 10)}px`,
                      backgroundColor: SPEAKER_STYLES[radio.speaker].color,
                      animationDelay: `${i * 90}ms`,
                    }}
                  />
                ))}
              </span>
            </div>
            <div className="px-2.5 py-2 font-display font-semibold text-[12px] sm:text-[12.5px] leading-snug text-white">
              “{radio.text}”
            </div>
          </div>
        </div>
      )}

      {/* Compact Two-Option Tactical Choice Prompt during key story moments */}
      {choicePrompt && (
        <div
          className="fixed right-3 sm:right-4 bottom-[106px] sm:bottom-[116px] [@media(max-height:520px)]:bottom-[76px] z-30 pointer-events-auto w-[285px] sm:w-[325px] max-w-[92vw] anim-broadcast-in"
          role="dialog"
          aria-label="Tactical Story Choice"
        >
          <div
            className="rounded border border-[#00e5ff]/75 overflow-hidden shadow-[0_14px_34px_rgba(0,0,0,0.78)]"
            style={{ backgroundColor: 'rgba(10, 14, 21, 0.96)' }}
          >
            <div className="px-3 py-1.5 border-b border-white/10 bg-[#00e5ff]/12 flex items-center justify-between gap-2">
              <span className="font-display italic font-bold text-[10px] tracking-[0.16em] uppercase text-[#00e5ff]">
                Radio Call · Ep {choicePrompt.episodeNumber}
              </span>
              <span className="font-mono-num text-[9px] text-slate-300 uppercase">
                Keys 1 / 2
              </span>
            </div>

            <div className="px-3 py-2 flex flex-col gap-2">
              <p className="text-[11.5px] leading-snug text-slate-100 font-medium">
                {choicePrompt.prompt}
              </p>

              <div className="flex flex-col gap-1.5">
                {choicePrompt.options.map((opt, idx) => (
                  <button
                    key={opt.key}
                    type="button"
                    data-story-choice={opt.key}
                    onClick={() => onSelectChoice(opt.key)}
                    className={`w-full text-left px-2.5 py-2 rounded border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                      opt.key === 'A'
                        ? 'border-[#00e5ff]/45 bg-[#00e5ff]/10 hover:bg-[#00e5ff]/22 text-white'
                        : 'border-amber-400/45 bg-amber-500/10 hover:bg-amber-500/22 text-white'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-display italic font-bold text-xs tracking-wide uppercase truncate">
                        [{opt.key}] {opt.label}
                      </div>
                      <div className="text-[10px] text-slate-300 leading-tight truncate">
                        {opt.detail}
                      </div>
                    </div>
                    <span className="font-mono-num text-[10px] font-bold text-slate-400 shrink-0">
                      {idx + 1}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
