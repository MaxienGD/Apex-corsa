import React from 'react';
import {
  CheckCircle2,
  Gauge,
  Lock,
  Music,
  Play,
  RotateCcw,
  Sliders,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import {
  AudioSettings,
  DEFAULT_AUDIO_SETTINGS,
  ENGINE_TYPE_LIST,
  ENGINE_TYPE_META,
  EngineType,
  EngineUnlocksMap,
  EXHAUST_PITCH_MAX,
  EXHAUST_PITCH_MIN,
  isDefaultAudioSettings,
  TURBO_CONFIG_LIST,
  TURBO_CONFIG_META,
  VOLUME_MAX,
  VOLUME_MIN,
} from '../game/audioSettings';

interface AudioSettingsPanelProps {
  settings: AudioSettings;
  unlocks: EngineUnlocksMap;
  sfxMuted?: boolean;
  musicMuted?: boolean;
  compact?: boolean;
  onChange: (partial: Partial<AudioSettings>) => void;
  onToggleMute?: () => void;
  onToggleMusic?: () => void;
  onPreviewRev?: () => void;
  onReset?: () => void;
}

export const AudioSettingsPanel: React.FC<AudioSettingsPanelProps> = ({
  settings,
  unlocks,
  sfxMuted = false,
  musicMuted = false,
  compact = false,
  onChange,
  onToggleMute,
  onToggleMusic,
  onPreviewRev,
  onReset,
}) => {
  const activeEngineMeta = ENGINE_TYPE_META[settings.engineType];
  const activeTurboMeta = TURBO_CONFIG_META[settings.turboConfig];
  const isDefault = isDefaultAudioSettings(settings);
  const v10Unlock = unlocks.v10;
  const v12Unlock = unlocks.v12;
  const [focusedLockedEngine, setFocusedLockedEngine] = React.useState<'v10' | 'v12' | null>(null);

  const handleEngineClick = (id: EngineType) => {
    const status = unlocks[id];
    if (!status?.unlocked) {
      if (id === 'v10' || id === 'v12') {
        setFocusedLockedEngine((prev) => (prev === id ? null : id));
      }
      return;
    }
    setFocusedLockedEngine(null);
    onChange({ engineType: id });
  };

  return (
    <div
      data-audio-settings-panel="true"
      className={`rounded border border-white/15 bg-white/[0.04] ${
        compact ? 'px-2.5 py-2 flex flex-col gap-2' : 'px-3 py-2.5 flex flex-col gap-2.5'
      }`}
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-white/10 pb-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <Sliders className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
            Audio Tuning
          </span>
          <span
            className="font-display font-bold text-[10.5px] uppercase tracking-wider truncate"
            style={{ color: activeEngineMeta.accentHex }}
          >
            {activeEngineMeta.code} · {activeTurboMeta.code}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {onToggleMusic && (
            <button
              type="button"
              data-audio-toggle-music="true"
              onClick={onToggleMusic}
              className={`h-6 px-2 rounded border text-[10px] font-semibold flex items-center gap-1 cursor-pointer ${
                !musicMuted
                  ? 'bg-white text-slate-950 border-white'
                  : 'bg-white/[0.04] text-slate-300 border-white/15 hover:border-white/35'
              }`}
            >
              <Music className="w-3 h-3 shrink-0" />
              <span className={compact ? 'hidden sm:inline' : ''}>
                {musicMuted ? 'Off' : 'Music'}
              </span>
            </button>
          )}
          {onToggleMute && (
            <button
              type="button"
              data-audio-toggle-sfx="true"
              onClick={onToggleMute}
              className={`h-6 px-2 rounded border text-[10px] font-semibold flex items-center gap-1 cursor-pointer ${
                !sfxMuted
                  ? 'bg-white text-slate-950 border-white'
                  : 'bg-white/[0.04] text-slate-300 border-white/15 hover:border-white/35'
              }`}
            >
              {sfxMuted ? (
                <VolumeX className="w-3 h-3 text-red-400 shrink-0" />
              ) : (
                <Volume2 className="w-3 h-3 shrink-0" />
              )}
              <span className={compact ? 'hidden sm:inline' : ''}>
                {sfxMuted ? 'Muted' : 'SFX'}
              </span>
            </button>
          )}
          {onPreviewRev && (
            <button
              type="button"
              data-audio-preview-rev="true"
              onClick={onPreviewRev}
              className="h-6 px-2 rounded border border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 text-[10px] font-display font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Play className="w-2.5 h-2.5 fill-current shrink-0" />
              Rev
            </button>
          )}
          {!isDefault && (
            <button
              type="button"
              data-audio-reset="true"
              title="Reset audio settings to default"
              onClick={() => {
                setFocusedLockedEngine(null);
                if (onReset) onReset();
                else onChange(DEFAULT_AUDIO_SETTINGS);
              }}
              className="h-6 w-6 rounded border border-white/15 bg-white/[0.04] hover:bg-white/[0.12] text-slate-300 flex items-center justify-center cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* 3 Precision Sliders */}
      <div className={`grid ${compact ? 'grid-cols-1 gap-2' : 'grid-cols-1 sm:grid-cols-3 gap-2.5'}`}>
        <label className="flex flex-col gap-1 min-w-0">
          <div className="flex items-center justify-between gap-2 text-[10.5px]">
            <span className="text-slate-300 font-medium truncate">
              {settings.engineType === 'v6'
                ? 'V6 Hybrid Turbo Exhaust Pitch'
                : `${activeEngineMeta.code} Turbo Exhaust Pitch`}
            </span>
            <span className="font-mono-num font-bold text-amber-300 shrink-0">
              {Math.round(settings.exhaustPitch * 100)}%
            </span>
          </div>
          <input
            type="range"
            data-audio-slider="exhaustPitch"
            aria-label={
              settings.engineType === 'v6'
                ? 'V6 hybrid turbo exhaust pitch'
                : `${activeEngineMeta.code} turbo exhaust pitch`
            }
            min={EXHAUST_PITCH_MIN}
            max={EXHAUST_PITCH_MAX}
            step={0.01}
            value={settings.exhaustPitch}
            onChange={(e) => onChange({ exhaustPitch: parseFloat(e.target.value) })}
            className="w-full h-1.5 rounded-lg appearance-none bg-white/15 accent-[#e10600] cursor-pointer"
          />
        </label>

        <label className="flex flex-col gap-1 min-w-0">
          <div className="flex items-center justify-between gap-2 text-[10.5px]">
            <span className="text-slate-300 font-medium truncate">Gear Shift Pop Volume</span>
            <span className="font-mono-num font-bold text-amber-300 shrink-0">
              {Math.round(settings.shiftPopVolume * 100)}%
            </span>
          </div>
          <input
            type="range"
            data-audio-slider="shiftPopVolume"
            aria-label="Gear shift pop volume"
            min={VOLUME_MIN}
            max={VOLUME_MAX}
            step={0.05}
            value={settings.shiftPopVolume}
            onChange={(e) => onChange({ shiftPopVolume: parseFloat(e.target.value) })}
            className="w-full h-1.5 rounded-lg appearance-none bg-white/15 accent-[#f59e0b] cursor-pointer"
          />
        </label>

        <label className="flex flex-col gap-1 min-w-0">
          <div className="flex items-center justify-between gap-2 text-[10.5px]">
            <span className="text-slate-300 font-medium truncate">Tire Squeal Intensity</span>
            <span className="font-mono-num font-bold text-amber-300 shrink-0">
              {Math.round(settings.tireSquealIntensity * 100)}%
            </span>
          </div>
          <input
            type="range"
            data-audio-slider="tireSquealIntensity"
            aria-label="Tire squeal intensity"
            min={VOLUME_MIN}
            max={VOLUME_MAX}
            step={0.05}
            value={settings.tireSquealIntensity}
            onChange={(e) => onChange({ tireSquealIntensity: parseFloat(e.target.value) })}
            className="w-full h-1.5 rounded-lg appearance-none bg-white/15 accent-[#38bdf8] cursor-pointer"
          />
        </label>
      </div>

      {/* Engine Architecture & Turbo Count Selectors */}
      <div className={`grid ${compact ? 'grid-cols-1 gap-2' : 'grid-cols-1 sm:grid-cols-2 gap-2.5'}`}>
        {/* Power Unit: V6 / V8 / V10 / V12 */}
        <div className="flex flex-col gap-1 min-w-0">
          <div className="flex items-center justify-between gap-1 text-[10px] uppercase tracking-wider text-slate-400">
            <span className="flex items-center gap-1">
              <Gauge className="w-3 h-3 shrink-0" />
              Engine Unit
            </span>
            <span className="text-[9.5px] normal-case text-slate-400 truncate">
              {activeEngineMeta.spec}
            </span>
          </div>
          <div role="radiogroup" aria-label="Engine Type" className="grid grid-cols-4 gap-1">
            {ENGINE_TYPE_LIST.map((eng) => {
              const status = unlocks[eng.id];
              const unlocked = status?.unlocked ?? true;
              const active = settings.engineType === eng.id;
              return (
                <button
                  key={eng.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  aria-disabled={!unlocked}
                  data-engine-option={eng.id}
                  onClick={() => handleEngineClick(eng.id)}
                  title={
                    unlocked
                      ? `${eng.label} — ${eng.summary}`
                      : `Locked · ${status.seasonGoal?.label} OR ${status.storyGoal?.label}`
                  }
                  className={`h-8 px-1.5 rounded border font-display font-bold text-[11px] uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                    active
                      ? 'text-white border-white shadow-[0_0_12px_rgba(255,255,255,0.18)]'
                      : unlocked
                        ? 'bg-white/[0.05] border-white/15 text-slate-200 hover:border-white/40 hover:text-white'
                        : 'bg-white/[0.02] border-white/10 text-slate-500 hover:border-amber-400/40 hover:text-slate-300'
                  }`}
                  style={
                    active
                      ? { backgroundColor: eng.accentHex, borderColor: eng.accentHex }
                      : undefined
                  }
                >
                  {!unlocked && <Lock className="w-2.5 h-2.5 text-amber-400/80 shrink-0" />}
                  <span>{eng.code}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Turbocharger: Single / Double / Triple / Quad */}
        <div className="flex flex-col gap-1 min-w-0">
          <div className="flex items-center justify-between gap-1 text-[10px] uppercase tracking-wider text-slate-400">
            <span className="flex items-center gap-1">
              <Wind className="w-3 h-3 shrink-0" />
              Turbochargers
            </span>
            <span className="text-[9.5px] normal-case text-slate-400 truncate">
              {activeTurboMeta.label}
            </span>
          </div>
          <div role="radiogroup" aria-label="Turbo Configuration" className="grid grid-cols-4 gap-1">
            {TURBO_CONFIG_LIST.map((t) => {
              const active = settings.turboConfig === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  data-turbo-option={t.id}
                  onClick={() => onChange({ turboConfig: t.id })}
                  title={`${t.label} — ${t.summary}`}
                  className={`h-8 px-1 rounded border font-display font-bold text-[10.5px] uppercase tracking-wide flex flex-col items-center justify-center leading-none gap-0.5 cursor-pointer transition-colors ${
                    active
                      ? 'bg-cyan-500/25 border-cyan-400 text-cyan-100'
                      : 'bg-white/[0.05] border-white/15 text-slate-300 hover:border-white/40 hover:text-white'
                  }`}
                >
                  <span>{t.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Compact V10 & V12 Unlock Goals Progress Strip */}
      {(!v10Unlock.unlocked || !v12Unlock.unlocked || focusedLockedEngine) && (
        <div className={`grid ${compact ? 'grid-cols-1 gap-1' : 'grid-cols-1 sm:grid-cols-2 gap-1.5'} pt-0.5`}>
          {([v10Unlock, v12Unlock] as const).map((status) => {
            const meta = ENGINE_TYPE_META[status.engineType];
            const isHighlighted = focusedLockedEngine === status.engineType;
            return (
              <div
                key={status.engineType}
                data-engine-goal-card={status.engineType}
                className={`rounded border px-2 py-1.5 flex flex-col gap-1 ${
                  status.unlocked
                    ? 'border-emerald-400/30 bg-emerald-500/10'
                    : isHighlighted
                      ? 'border-amber-400/65 bg-amber-500/10'
                      : 'border-white/10 bg-black/25'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span
                    className="font-display font-bold uppercase tracking-wider flex items-center gap-1"
                    style={{ color: status.unlocked ? '#6ee7b7' : meta.accentHex }}
                  >
                    {status.unlocked ? (
                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                    ) : (
                      <Lock className="w-2.5 h-2.5 shrink-0" />
                    )}
                    {meta.code} Unlock Goal
                  </span>
                  <span className="text-[9.5px] font-semibold uppercase tracking-wider text-slate-400">
                    {status.unlocked ? 'Unlocked' : 'Season OR Story'}
                  </span>
                </div>
                {!status.unlocked && (
                  <div className="flex flex-col gap-0.5 text-[10px] text-slate-300">
                    {status.seasonGoal && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-amber-200/90">
                          Season: {status.seasonGoal.label}
                        </span>
                        <span className="font-mono-num font-bold shrink-0 text-white">
                          {status.seasonGoal.current}/{status.seasonGoal.target}
                        </span>
                      </div>
                    )}
                    {status.storyGoal && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-cyan-200/90">
                          Story: {status.storyGoal.label}
                        </span>
                        <span className="font-mono-num font-bold shrink-0 text-white">
                          {status.storyGoal.current}/{status.storyGoal.target}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
