import React, { useEffect, useRef, useState } from 'react';
import {
  Aperture,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Eye,
  EyeOff,
  Focus,
  Grid3X3,
  Move,
  Palette,
  RotateCcw,
  Sliders,
  X,
} from 'lucide-react';
import {
  formatApertureFStop,
  formatPhotoPresetString,
  getPhotoFilterDef,
  PHOTO_FILTERS,
  PhotoPresetId,
  PhotoSettings,
} from '../game/photoMode';

type PhotoTab = 'camera' | 'optics' | 'filters';

interface PhotoModeOverlayProps {
  settings: PhotoSettings;
  circuitName: string;
  speedKmh: number;
  onChange: (partial: Partial<PhotoSettings>) => void;
  onApplyPreset: (preset: PhotoPresetId) => void;
  onAutoFocus: () => void;
  onNudgeCamera: (strafe: number, vertical: number, forward: number) => void;
  onCapture: () => { dataUrl: string; filename: string } | null;
  onExit: () => void;
}

const ANGLE_PRESETS: Array<{ id: PhotoPresetId; label: string }> = [
  { id: 'front', label: 'Front' },
  { id: 'side', label: 'Side' },
  { id: 'rear', label: 'Rear' },
  { id: 'heli', label: 'Heli' },
];

export const PhotoModeOverlay: React.FC<PhotoModeOverlayProps> = ({
  settings,
  circuitName,
  speedKmh,
  onChange,
  onApplyPreset,
  onAutoFocus,
  onNudgeCamera,
  onCapture,
  onExit,
}) => {
  const [tab, setTab] = useState<PhotoTab>('optics');
  const [uiHidden, setUiHidden] = useState(false);
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [flashActive, setFlashActive] = useState(false);
  const [lastShot, setLastShot] = useState<{ dataUrl: string; filename: string } | null>(null);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copyTimerRef = useRef<number | null>(null);

  const filterDef = getPhotoFilterDef(settings.filter);

  const copyPresetString = async () => {
    const presetStr = formatPhotoPresetString(settings);
    let ok = false;

    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(presetStr);
        ok = true;
      } catch {
        ok = false;
      }
    }

    if (!ok) {
      try {
        const ta = document.createElement('textarea');
        ta.value = presetStr;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-9999px';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }

    setCopyStatus(ok ? 'copied' : 'failed');
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopyStatus('idle');
      copyTimerRef.current = null;
    }, 2000);
  };

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const triggerCapture = () => {
    const result = onCapture();
    if (!result) return;
    setFlashActive(true);
    setLastShot(result);
    window.setTimeout(() => setFlashActive(false), 220);

    // Trigger automatic PNG download inside user gesture
    try {
      const a = document.createElement('a');
      a.href = result.dataUrl;
      a.download = result.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch {
      // Fallback preview toast remains available
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyH') {
        e.preventDefault();
        setUiHidden((v) => !v);
      } else if (e.code === 'KeyR') {
        e.preventDefault();
        onApplyPreset('chase');
      } else if (e.code === 'KeyF') {
        e.preventDefault();
        onAutoFocus();
      } else if (e.code === 'Enter') {
        e.preventDefault();
        triggerCapture();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useEffect(() => {
    if (!lastShot) return;
    const t = window.setTimeout(() => setLastShot(null), 5000);
    return () => window.clearTimeout(t);
  }, [lastShot]);

  const fStopLabel = formatApertureFStop(settings.aperture);

  return (
    <div
      className="fixed inset-0 z-25 pointer-events-none select-none overflow-hidden"
      data-testid="photo-mode-overlay"
    >
      {/* Live filter tint overlay matching PNG export */}
      {filterDef.tintColor && filterDef.tintAlpha > 0 && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            backgroundColor: filterDef.tintColor,
            opacity: filterDef.tintAlpha,
          }}
        />
      )}

      {/* Live radial vignette matching PNG export */}
      {settings.vignette > 0 && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            background: `radial-gradient(ellipse at center, rgba(0,0,0,0) 42%, rgba(0,0,0,${(
              (settings.vignette / 100) *
              0.72
            ).toFixed(3)}) 100%)`,
          }}
        />
      )}

      {/* Optional 2.39:1 cinema letterbox bars */}
      {settings.letterbox && (
        <>
          <div className="fixed inset-x-0 top-0 h-[11vh] bg-[#05070a] pointer-events-none" />
          <div className="fixed inset-x-0 bottom-0 h-[11vh] bg-[#05070a] pointer-events-none" />
        </>
      )}

      {/* Subtle Rule-of-Thirds composition grid */}
      {!uiHidden && settings.grid && (
        <div className="fixed inset-0 pointer-events-none opacity-20">
          <div className="absolute inset-y-0 left-1/3 w-px bg-white" />
          <div className="absolute inset-y-0 left-2/3 w-px bg-white" />
          <div className="absolute inset-x-0 top-1/3 h-px bg-white" />
          <div className="absolute inset-x-0 top-2/3 h-px bg-white" />
        </div>
      )}

      {/* Live watermark preview */}
      {settings.watermark && uiHidden && (
        <div
          className="fixed right-5 pointer-events-none text-right"
          style={{ bottom: settings.letterbox ? 'calc(11vh + 14px)' : '16px' }}
        >
          <div className="inline-flex items-center gap-2">
            <span className="w-1 h-4 bg-[#e10600]" />
            <span className="font-display italic font-bold text-lg tracking-wider text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
              APEX CORSA
            </span>
          </div>
          <div className="font-mono-num text-[10px] tracking-wider text-slate-200/80 uppercase">
            {circuitName} · {speedKmh} KM/H · {Math.round(settings.fov)}°
            {fStopLabel !== 'OFF' ? ` · ${fStopLabel}` : ''}
          </div>
        </div>
      )}

      {/* White Shutter Flash */}
      <div
        className="fixed inset-0 bg-white pointer-events-none transition-opacity duration-200"
        style={{ opacity: flashActive ? 0.82 : 0 }}
      />

      {/* Saved Screenshot Preview Toast */}
      {lastShot && (
        <div className="fixed top-16 right-4 z-40 pointer-events-auto flex items-center gap-2.5 rounded-lg border border-emerald-400/50 bg-[#0b1018]/95 p-2 shadow-[0_12px_32px_rgba(0,0,0,0.7)]">
          <img
            src={lastShot.dataUrl}
            alt="Captured screenshot"
            className="w-20 h-12 object-cover rounded border border-white/15"
          />
          <div className="flex flex-col pr-1">
            <span className="text-[11px] font-display font-bold uppercase tracking-wider text-emerald-400">
              Shot Saved
            </span>
            <a
              href={lastShot.dataUrl}
              download={lastShot.filename}
              className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-semibold text-slate-200 hover:text-white underline underline-offset-2"
            >
              <Download className="w-3 h-3" />
              Save PNG
            </a>
          </div>
        </div>
      )}

      {/* Hide-UI floating restore button */}
      {uiHidden ? (
        <div className="fixed top-3 right-3 z-30 flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            onClick={triggerCapture}
            className="h-9 px-3.5 rounded bg-[#e10600] hover:bg-[#ff1e17] text-white font-display italic font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shadow-[0_4px_16px_rgba(225,6,0,0.5)]"
          >
            <Camera className="w-3.5 h-3.5" />
            Capture
          </button>
          <button
            type="button"
            onClick={() => setUiHidden(false)}
            className="h-9 px-3 rounded border border-white/30 bg-[#0b0f17]/88 text-white font-display font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            Show UI
          </button>
        </div>
      ) : (
        <div className="fixed inset-0 z-20 flex flex-col justify-between hud-safe-pad pointer-events-none">
          {/* TOP STUDIO BAR */}
          <div className="flex flex-wrap items-center justify-between gap-2 w-full">
            {/* Left: Exit + Orbit/Free + Quick Presets */}
            <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
              <button
                type="button"
                data-photo-exit="true"
                onClick={onExit}
                className="h-8 px-2.5 rounded border border-white/25 bg-[#0b0f17]/90 hover:border-white/55 text-white font-display font-bold text-[11px] uppercase tracking-wider flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Exit
              </button>

              <div className="h-8 rounded border border-white/20 bg-[#0b0f17]/90 p-0.5 flex items-center gap-0.5">
                {(['orbit', 'free'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onChange({ camMode: mode })}
                    className={`h-full px-2.5 rounded-[3px] text-[10px] font-display font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                      settings.camMode === mode
                        ? 'bg-white text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {mode === 'orbit' ? 'Orbit' : 'Free'}
                  </button>
                ))}
              </div>

              <div className="hidden sm:flex h-8 rounded border border-white/20 bg-[#0b0f17]/90 p-0.5 items-center gap-0.5">
                {ANGLE_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onApplyPreset(p.id)}
                    className="h-full px-2.5 rounded-[3px] text-[10px] font-display font-bold uppercase tracking-wider text-slate-200 hover:bg-white/15 hover:text-white cursor-pointer"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Right: Grid + Reset + Copy Preset + Hide UI + Capture Shutter */}
            <div className="flex items-center gap-1.5 pointer-events-auto ml-auto">
              <button
                type="button"
                title="Composition Grid"
                aria-label="Toggle composition grid"
                onClick={() => onChange({ grid: !settings.grid })}
                className={`w-8 h-8 rounded border flex items-center justify-center cursor-pointer ${
                  settings.grid
                    ? 'border-amber-400/70 bg-amber-500/20 text-amber-300'
                    : 'border-white/20 bg-[#0b0f17]/90 text-slate-300 hover:text-white'
                }`}
              >
                <Grid3X3 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                title="Reset Framing (R)"
                aria-label="Reset camera framing"
                onClick={() => onApplyPreset('chase')}
                className="w-8 h-8 rounded border border-white/20 bg-[#0b0f17]/90 hover:border-white/50 text-slate-200 flex items-center justify-center cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-photo-copy="true"
                title="Copy Photo Settings Preset"
                aria-label={
                  copyStatus === 'copied'
                    ? 'Photo settings preset copied'
                    : copyStatus === 'failed'
                      ? 'Failed to copy photo settings preset'
                      : 'Copy photo settings preset'
                }
                onClick={() => {
                  void copyPresetString();
                }}
                className={`h-8 px-2.5 rounded border text-[10px] font-display font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors ${
                  copyStatus === 'copied'
                    ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-300'
                    : copyStatus === 'failed'
                      ? 'border-rose-400/70 bg-rose-500/20 text-rose-300'
                      : 'border-white/20 bg-[#0b0f17]/90 hover:border-white/50 text-slate-200'
                }`}
              >
                {copyStatus === 'copied' ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span className="hidden md:inline">
                  {copyStatus === 'copied'
                    ? 'Copied'
                    : copyStatus === 'failed'
                      ? 'Failed'
                      : 'Copy'}
                </span>
              </button>
              <button
                type="button"
                title="Hide UI (H)"
                aria-label="Hide Photo Mode UI"
                onClick={() => setUiHidden(true)}
                className="h-8 px-2.5 rounded border border-white/20 bg-[#0b0f17]/90 hover:border-white/50 text-slate-200 text-[10px] font-display font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer"
              >
                <EyeOff className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Hide</span>
              </button>
              <button
                type="button"
                data-photo-capture="true"
                onClick={triggerCapture}
                className="h-8 px-3.5 rounded bg-[#e10600] hover:bg-[#ff1e17] text-white font-display italic font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shadow-[0_4px_16px_rgba(225,6,0,0.5)]"
              >
                <Camera className="w-3.5 h-3.5" />
                Capture
              </button>
            </div>
          </div>

          {/* BOTTOM PHOTO STUDIO DOCK */}
          <div className="w-full max-w-[920px] mx-auto pointer-events-auto">
            <div className="rounded-lg border border-white/20 bg-[#0b0f17]/92 shadow-[0_14px_40px_rgba(0,0,0,0.72)] overflow-hidden">
              {/* Dock header tabs + collapse + frozen telemetry readout */}
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 border-b border-white/10">
                <div className="flex items-center gap-1">
                  {(
                    [
                      { id: 'optics', label: 'Optics', icon: Aperture },
                      { id: 'filters', label: 'Filters', icon: Palette },
                      { id: 'camera', label: 'Camera', icon: Sliders },
                    ] as const
                  ).map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      data-photo-tab={id}
                      onClick={() => {
                        setTab(id);
                        setPanelCollapsed(false);
                      }}
                      className={`h-7 px-2.5 rounded text-[10.5px] font-display font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-colors ${
                        tab === id && !panelCollapsed
                          ? 'bg-white text-slate-950'
                          : 'text-slate-300 hover:bg-white/[0.08] hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <span className="hidden sm:inline font-mono-num text-[10px] text-slate-400">
                    {Math.round(settings.fov)}° · {fStopLabel} · {speedKmh} KM/H
                  </span>
                  <button
                    type="button"
                    aria-label={panelCollapsed ? 'Expand controls' : 'Collapse controls'}
                    onClick={() => setPanelCollapsed((c) => !c)}
                    className="w-7 h-7 rounded border border-white/15 hover:border-white/40 flex items-center justify-center text-slate-300 cursor-pointer"
                  >
                    {panelCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {!panelCollapsed && (
                <div className="px-3 py-2.5">
                  {/* OPTICS TAB: Aperture (DoF), Focus Distance + AF Car, Exposure */}
                  {tab === 'optics' && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                      <label className="flex flex-col gap-1">
                        <div className="flex justify-between text-[10px] font-semibold uppercase tracking-wider">
                          <span className="text-slate-300">Depth of Field</span>
                          <span className="font-mono-num text-amber-300">{fStopLabel}</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={1}
                          data-photo-aperture="true"
                          value={settings.aperture}
                          onChange={(e) => onChange({ aperture: Number(e.target.value) })}
                          className="accent-[#e10600] cursor-pointer h-1.5"
                        />
                      </label>

                      <div className="flex flex-col gap-1">
                        <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider">
                          <span className="text-slate-300">Focus Dist</span>
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono-num text-white">
                              {settings.focusDistance.toFixed(1)}m
                            </span>
                            <button
                              type="button"
                              onClick={onAutoFocus}
                              className="px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/50 text-sky-300 text-[9px] font-display font-bold uppercase tracking-wider flex items-center gap-0.5 cursor-pointer hover:bg-sky-500/35"
                            >
                              <Focus className="w-2.5 h-2.5" />
                              AF Car
                            </button>
                          </div>
                        </div>
                        <input
                          type="range"
                          min={2}
                          max={60}
                          step={0.5}
                          value={settings.focusDistance}
                          onChange={(e) => onChange({ focusDistance: Number(e.target.value) })}
                          className="accent-sky-400 cursor-pointer h-1.5"
                        />
                      </div>

                      <label className="flex flex-col gap-1">
                        <div className="flex justify-between text-[10px] font-semibold uppercase tracking-wider">
                          <span className="text-slate-300">Exposure</span>
                          <span className="font-mono-num text-white">
                            {settings.exposure > 0 ? `+${settings.exposure}` : settings.exposure} EV
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-35}
                          max={35}
                          step={1}
                          value={settings.exposure}
                          onChange={(e) => onChange({ exposure: Number(e.target.value) })}
                          className="accent-white cursor-pointer h-1.5"
                        />
                      </label>
                    </div>
                  )}

                  {/* FILTERS TAB: 7 Preset Chips + Vignette + Letterbox + Watermark */}
                  {tab === 'filters' && (
                    <div className="flex flex-col gap-2.5">
                      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                        {PHOTO_FILTERS.map((f) => {
                          const active = settings.filter === f.id;
                          return (
                            <button
                              key={f.id}
                              type="button"
                              data-photo-filter={f.id}
                              onClick={() =>
                                onChange({ filter: f.id, vignette: f.defaultVignette })
                              }
                              className={`shrink-0 h-9 pl-1.5 pr-2.5 rounded border flex items-center gap-2 cursor-pointer transition-all ${
                                active
                                  ? 'border-white bg-white/15 text-white'
                                  : 'border-white/15 bg-white/[0.04] text-slate-300 hover:border-white/40'
                              }`}
                            >
                              <span
                                className="w-5 h-5 rounded-sm border border-white/25"
                                style={{ background: f.swatch }}
                              />
                              <span className="text-[11px] font-display font-bold uppercase tracking-wider">
                                {f.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <label className="flex items-center gap-2.5 flex-1 min-w-[170px]">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-300 shrink-0">
                            Vignette
                          </span>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={1}
                            value={settings.vignette}
                            onChange={(e) => onChange({ vignette: Number(e.target.value) })}
                            className="accent-amber-400 cursor-pointer h-1.5 flex-1"
                          />
                          <span className="font-mono-num text-[10px] text-slate-300 w-7 text-right">
                            {settings.vignette}%
                          </span>
                        </label>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onChange({ letterbox: !settings.letterbox })}
                            className={`h-7 px-2.5 rounded border text-[10px] font-display font-bold uppercase tracking-wider cursor-pointer ${
                              settings.letterbox
                                ? 'bg-white text-slate-950 border-white'
                                : 'bg-white/[0.05] text-slate-200 border-white/20 hover:border-white/40'
                            }`}
                          >
                            2.39:1 Bars
                          </button>
                          <button
                            type="button"
                            onClick={() => onChange({ watermark: !settings.watermark })}
                            className={`h-7 px-2.5 rounded border text-[10px] font-display font-bold uppercase tracking-wider cursor-pointer ${
                              settings.watermark
                                ? 'bg-white text-slate-950 border-white'
                                : 'bg-white/[0.05] text-slate-200 border-white/20 hover:border-white/40'
                            }`}
                          >
                            Watermark
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* CAMERA TAB: FOV + Dutch Roll + Touch Nudge Pads + Mobile Presets */}
                  {tab === 'camera' && (
                    <div className="flex flex-col gap-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className="flex flex-col gap-1">
                          <div className="flex justify-between text-[10px] font-semibold uppercase tracking-wider">
                            <span className="text-slate-300">Lens FOV</span>
                            <span className="font-mono-num text-white">{Math.round(settings.fov)}°</span>
                          </div>
                          <input
                            type="range"
                            min={24}
                            max={88}
                            step={1}
                            value={settings.fov}
                            onChange={(e) => onChange({ fov: Number(e.target.value) })}
                            className="accent-white cursor-pointer h-1.5"
                          />
                        </label>

                        <label className="flex flex-col gap-1">
                          <div className="flex justify-between text-[10px] font-semibold uppercase tracking-wider">
                            <span className="text-slate-300">Dutch Roll</span>
                            <span className="font-mono-num text-white">
                              {settings.roll > 0 ? `+${settings.roll}°` : `${settings.roll}°`}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={-25}
                            max={25}
                            step={1}
                            value={settings.roll}
                            onChange={(e) => onChange({ roll: Number(e.target.value) })}
                            className="accent-[#e10600] cursor-pointer h-1.5"
                          />
                        </label>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 border-t border-white/10">
                        <div className="flex items-center gap-1 text-[10px] text-slate-400">
                          <Move className="w-3 h-3 text-slate-300" />
                          <span className="hidden sm:inline">
                            Drag look/orbit · Scroll zoom · WASD move · Q/E height
                          </span>
                          <span className="sm:hidden">Drag to orbit · Pinch zoom</span>
                        </div>

                        <div className="flex items-center gap-1">
                          {ANGLE_PRESETS.map((p) => (
                            <button
                              key={`m-${p.id}`}
                              type="button"
                              onClick={() => onApplyPreset(p.id)}
                              className="sm:hidden h-7 px-2 rounded border border-white/20 bg-white/[0.06] text-[10px] font-display font-bold uppercase text-white cursor-pointer"
                            >
                              {p.label}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => onNudgeCamera(0, 1, 0)}
                            className="h-7 px-2 rounded border border-white/15 bg-white/[0.05] hover:bg-white/15 text-[10px] font-mono-num text-white cursor-pointer"
                            title="Move Up"
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            onClick={() => onNudgeCamera(0, -1, 0)}
                            className="h-7 px-2 rounded border border-white/15 bg-white/[0.05] hover:bg-white/15 text-[10px] font-mono-num text-white cursor-pointer"
                            title="Move Down"
                          >
                            ↓
                          </button>
                          <button
                            type="button"
                            onClick={() => onNudgeCamera(0, 0, 1)}
                            className="h-7 px-2 rounded border border-white/15 bg-white/[0.05] hover:bg-white/15 text-[10px] font-mono-num text-white cursor-pointer"
                            title="Move Closer"
                          >
                            +
                          </button>
                          <button
                            type="button"
                            onClick={() => onNudgeCamera(0, 0, -1)}
                            className="h-7 px-2 rounded border border-white/15 bg-white/[0.05] hover:bg-white/15 text-[10px] font-mono-num text-white cursor-pointer"
                            title="Move Back"
                          >
                            −
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
