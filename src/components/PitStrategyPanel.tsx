import React from 'react';
import { Minus, Plus, Timer, Wrench, X } from 'lucide-react';
import {
  computeAeroEffects,
  computeAverageTireWear,
  formatStopTime,
  getCompoundStrategyNote,
  MAX_WING_LEVEL,
  MIN_WING_LEVEL,
} from '../game/pitStrategy';
import { COMPOUND_META, HudSnapshot, TireCompound } from '../game/types';

interface PitStrategyPanelProps {
  hud: HudSnapshot;
  compact?: boolean;
  onChangeStrategy: (partial: { compound?: TireCompound; frontWing?: number; rearWing?: number }) => void;
  onToggleBox: () => void;
  onClose: () => void;
}

const TIRE_ORDER = ['FL', 'FR', 'RL', 'RR'] as const;
const COMPOUNDS: TireCompound[] = ['soft', 'medium', 'hard'];

function wearColor(pct: number): string {
  if (pct >= 72) return '#22c55e';
  if (pct >= 45) return '#facc15';
  return '#ef4444';
}

const WingRow: React.FC<{
  label: string;
  subLabel: string;
  value: number;
  currentValue: number;
  decTestId: string;
  incTestId: string;
  onChange: (next: number) => void;
}> = ({ label, subLabel, value, currentValue, decTestId, incTestId, onChange }) => {
  const delta = value - currentValue;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between text-[10px] leading-none">
        <div className="flex items-center gap-1.5">
          <span className="font-display font-bold uppercase tracking-wider text-slate-200">{label}</span>
          <span className="text-[9px] text-slate-400 uppercase tracking-wide">{subLabel}</span>
        </div>
        <div className="flex items-center gap-1 font-mono-num">
          <span className="font-bold text-white">{value}</span>
          {delta !== 0 && (
            <span className={delta > 0 ? 'text-sky-300 text-[9.5px]' : 'text-amber-300 text-[9.5px]'}>
              ({delta > 0 ? `+${delta}` : delta})
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          data-pit-btn={decTestId}
          disabled={value <= MIN_WING_LEVEL}
          aria-label={`Decrease ${label}`}
          onClick={() => onChange(Math.max(MIN_WING_LEVEL, value - 1))}
          className="w-7 h-6 rounded border border-white/20 bg-white/[0.06] hover:bg-white/[0.15] disabled:opacity-35 flex items-center justify-center text-white cursor-pointer disabled:cursor-default shrink-0"
        >
          <Minus className="w-3 h-3" />
        </button>

        <div className="grid grid-cols-10 gap-[2px] flex-1">
          {Array.from({ length: 10 }).map((_, idx) => {
            const level = idx + 1;
            const active = level <= value;
            const isCurrentMark = level === currentValue;
            return (
              <button
                key={level}
                type="button"
                aria-label={`Set ${label} to ${level}`}
                onClick={() => onChange(level)}
                className="h-3.5 rounded-[1.5px] cursor-pointer transition-colors relative"
                style={{
                  backgroundColor: active ? (delta !== 0 ? '#38bdf8' : '#e2e8f0') : 'rgba(255,255,255,0.12)',
                }}
              >
                {isCurrentMark && !active && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] bg-amber-300/80" />
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          data-pit-btn={incTestId}
          disabled={value >= MAX_WING_LEVEL}
          aria-label={`Increase ${label}`}
          onClick={() => onChange(Math.min(MAX_WING_LEVEL, value + 1))}
          className="w-7 h-6 rounded border border-white/20 bg-white/[0.06] hover:bg-white/[0.15] disabled:opacity-35 flex items-center justify-center text-white cursor-pointer disabled:cursor-default shrink-0"
        >
          <Plus className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
};

export const PitStrategyPanel: React.FC<PitStrategyPanelProps> = ({
  hud,
  compact = false,
  onChangeStrategy,
  onToggleBox,
  onClose,
}) => {
  const servicing = hud.pitPhase === 'servicing';
  const avgWear = computeAverageTireWear(hud.tireWear);
  const queuedAero = computeAeroEffects({
    frontWing: hud.queuedFrontWing,
    rearWing: hud.queuedRearWing,
  });

  const statusText = servicing
    ? 'SERVICING'
    : hud.pitWindowOpen
    ? 'WINDOW OPEN'
    : hud.boxQueued
    ? 'BOX QUEUED'
    : 'ON TRACK';

  const statusClasses = servicing
    ? 'border-sky-400/70 bg-sky-500/20 text-sky-200'
    : hud.pitWindowOpen
    ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200'
    : hud.boxQueued
    ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
    : 'border-white/20 bg-white/[0.06] text-slate-300';

  const actionLabel = servicing
    ? `Servicing · ${hud.pitElapsedSec.toFixed(1)}s / ${hud.pitDurationSec.toFixed(2)}s`
    : hud.pitWindowOpen
    ? `Box Now (${formatStopTime(hud.pitDurationSec)})`
    : hud.boxQueued
    ? 'Cancel Box This Lap'
    : `Box This Lap (${formatStopTime(hud.pitDurationSec)})`;

  const actionClasses = servicing
    ? 'bg-sky-500/25 border-sky-400/70 text-sky-100 cursor-default'
    : hud.pitWindowOpen
    ? 'bg-emerald-500 hover:bg-emerald-400 border-emerald-300 text-slate-950 cursor-pointer shadow-[0_0_20px_rgba(34,197,94,0.4)]'
    : hud.boxQueued
    ? 'bg-red-500/20 hover:bg-red-500/35 border-red-400/70 text-red-200 cursor-pointer'
    : 'bg-amber-400 hover:bg-amber-300 border-amber-200 text-slate-950 cursor-pointer';

  const servicePct = Math.round(hud.pitProgress * 100);
  const serviceStage =
    hud.pitProgress < 0.25 ? 'Car on Jacks' : hud.pitProgress < 0.78 ? 'Changing Tires & Wing' : 'Ready to Release';

  return (
    <div
      data-pit-panel="true"
      className={`pointer-events-auto rounded border border-white/25 shadow-[0_18px_48px_rgba(0,0,0,0.72)] overflow-hidden flex flex-col ${
        compact ? 'w-[calc(100vw-1.5rem)] max-w-[360px]' : 'w-[324px]'
      }`}
      style={{ backgroundColor: 'rgba(11, 15, 22, 0.94)' }}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-white/12 bg-white/[0.03]">
        <div className="flex items-center gap-2 min-w-0">
          <Wrench className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <span className="font-display italic font-bold text-xs uppercase tracking-[0.12em] text-white">
            Pit Strategy
          </span>
          <span className={`px-1.5 py-[2px] rounded border font-display font-bold text-[8.5px] uppercase tracking-wider shrink-0 ${statusClasses}`}>
            {statusText}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="font-mono-num text-[10px] text-slate-400" title="Completed pit stops">
            {hud.pitStops}S
          </span>
          <button
            type="button"
            data-close-pit="true"
            disabled={servicing}
            onClick={onClose}
            aria-label="Close pit strategy menu"
            className="w-6 h-6 rounded border border-white/15 hover:border-white/45 disabled:opacity-35 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer disabled:cursor-default"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="p-2.5 flex flex-col gap-2.5">
        {/* Live Service Progress Bar during active pit stop */}
        {servicing && (
          <div className="rounded border border-sky-400/50 bg-sky-500/10 px-2.5 py-2 flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-display font-bold uppercase tracking-wider text-sky-200">
                {serviceStage}
              </span>
              <span className="font-mono-num font-bold text-white">
                {hud.pitElapsedSec.toFixed(2)}s / {hud.pitDurationSec.toFixed(2)}s
              </span>
            </div>
            <div className="h-2 rounded-full bg-white/12 overflow-hidden">
              <div
                className="h-full transition-all duration-75 rounded-full"
                style={{
                  width: `${servicePct}%`,
                  background: 'linear-gradient(90deg, #0ea5e9 0%, #22d3ee 60%, #4ade80 100%)',
                }}
              />
            </div>
          </div>
        )}

        {/* Current Tire Wear Strip */}
        <div className="flex items-center gap-2 px-2 py-1.5 rounded border border-white/10 bg-white/[0.03]">
          <div className="flex items-center gap-1.5 shrink-0 pr-2 border-r border-white/10">
            <span
              className="w-4 h-4 rounded-full flex items-center justify-center font-display font-bold text-[9px] bg-[#0b0f16]"
              style={{
                border: `1.5px solid ${COMPOUND_META[hud.compound].color}`,
                color: COMPOUND_META[hud.compound].color,
              }}
            >
              {COMPOUND_META[hud.compound].short}
            </span>
            <div className="leading-tight">
              <div className="text-[9px] uppercase tracking-wider text-slate-400">Life</div>
              <div className="font-mono-num text-[11px] font-bold" style={{ color: wearColor(avgWear) }}>
                {avgWear}%
              </div>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1.5 flex-1">
            {hud.tireWear.map((w, idx) => {
              const pct = Math.round(w);
              return (
                <div key={TIRE_ORDER[idx]} className="flex flex-col gap-0.5">
                  <div className="flex items-center justify-between text-[8.5px] font-mono-num leading-none">
                    <span className="text-slate-400">{TIRE_ORDER[idx]}</span>
                    <span className="text-slate-100 font-bold">{pct}</span>
                  </div>
                  <div className="h-[4px] rounded-[1px] bg-white/12 overflow-hidden">
                    <div
                      className="h-full"
                      style={{ width: `${pct}%`, backgroundColor: wearColor(pct) }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Next Tire Compound Selector */}
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-[10px]">
            <span className="font-display font-bold uppercase tracking-wider text-slate-300">
              Next Tire Compound
            </span>
            <span className="text-[9px] text-slate-400">{getCompoundStrategyNote(hud.selectedCompound)}</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {COMPOUNDS.map((c) => {
              const meta = COMPOUND_META[c];
              const selected = hud.selectedCompound === c;
              const mounted = hud.compound === c;
              return (
                <button
                  key={c}
                  type="button"
                  data-pit-compound={c}
                  onClick={() => onChangeStrategy({ compound: c })}
                  className={`rounded border px-2 py-1.5 flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    selected
                      ? 'bg-white text-slate-950 border-white'
                      : 'bg-white/[0.04] text-slate-200 border-white/15 hover:border-white/40'
                  }`}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full flex items-center justify-center font-display font-bold text-[8.5px] shrink-0"
                    style={{
                      backgroundColor: selected ? '#0f172a' : 'transparent',
                      border: `1.5px solid ${meta.color}`,
                      color: meta.color,
                    }}
                  >
                    {meta.short}
                  </span>
                  <div className="text-left leading-none">
                    <div className="text-[11px] font-display font-bold uppercase tracking-wide">{meta.label}</div>
                    {mounted && (
                      <div className={`text-[8px] uppercase ${selected ? 'text-slate-600' : 'text-slate-400'}`}>
                        Now
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Front / Rear Wing Aero Adjustments */}
        <div className="flex flex-col gap-2 pt-1.5 border-t border-white/10">
          <WingRow
            label="Front Wing"
            subLabel="Turn-In"
            value={hud.queuedFrontWing}
            currentValue={hud.currentFrontWing}
            decTestId="fw-dec"
            incTestId="fw-inc"
            onChange={(next) => onChangeStrategy({ frontWing: next })}
          />
          <WingRow
            label="Rear Wing"
            subLabel="Grip / Drag"
            value={hud.queuedRearWing}
            currentValue={hud.currentRearWing}
            decTestId="rw-dec"
            incTestId="rw-inc"
            onChange={(next) => onChangeStrategy({ rearWing: next })}
          />

          {/* Compact Aero Readout Strip */}
          <div className="grid grid-cols-3 gap-1 pt-0.5 text-center">
            <div className="rounded bg-white/[0.04] border border-white/10 py-1 px-1">
              <div className="text-[8px] uppercase tracking-wider text-slate-400">Top Speed</div>
              <div
                className={`font-mono-num text-[11px] font-bold ${
                  queuedAero.topSpeedDeltaKmh > 0
                    ? 'text-emerald-300'
                    : queuedAero.topSpeedDeltaKmh < 0
                    ? 'text-amber-300'
                    : 'text-slate-100'
                }`}
              >
                {queuedAero.topSpeedDeltaKmh > 0 ? `+${queuedAero.topSpeedDeltaKmh}` : queuedAero.topSpeedDeltaKmh} km/h
              </div>
            </div>
            <div className="rounded bg-white/[0.04] border border-white/10 py-1 px-1">
              <div className="text-[8px] uppercase tracking-wider text-slate-400">Balance</div>
              <div className="font-display text-[10.5px] font-bold uppercase text-white">
                {queuedAero.balanceLabel}
              </div>
            </div>
            <div className="rounded bg-white/[0.04] border border-white/10 py-1 px-1">
              <div className="text-[8px] uppercase tracking-wider text-slate-400">Est. Stop</div>
              <div className="font-mono-num text-[11px] font-bold text-sky-300 flex items-center justify-center gap-0.5">
                <Timer className="w-2.5 h-2.5" />
                {formatStopTime(hud.pitDurationSec)}
              </div>
            </div>
          </div>
        </div>

        {/* Confirm / Box Now / Cancel */}
        <button
          type="button"
          data-pit-action="true"
          disabled={servicing}
          onClick={onToggleBox}
          className={`w-full h-9 rounded border font-display italic font-bold text-xs uppercase tracking-[0.12em] transition-colors ${actionClasses}`}
        >
          {actionLabel}
        </button>
      </div>
    </div>
  );
};
