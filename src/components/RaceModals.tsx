import React, { useState } from 'react';
import { formatLapTime } from '../game/physics';
import { HudSnapshot } from '../game/types';
import {
  DEFAULT_GRAPHIC_INTENSITY,
  getGraphicIntensityProfile,
  GRAPHIC_INTENSITY_LIST,
  GraphicIntensity,
} from '../game/graphicsSettings';
import {
  AudioSettings,
  EngineUnlocksMap,
} from '../game/audioSettings';
import { AudioSettingsPanel } from './AudioSettingsPanel';

interface PauseModalProps {
  graphicIntensity?: GraphicIntensity;
  onChangeGraphicIntensity?: (level: GraphicIntensity) => void;
  audioSettings?: AudioSettings;
  engineUnlocks?: EngineUnlocksMap;
  sfxMuted?: boolean;
  musicMuted?: boolean;
  onChangeAudioSettings?: (partial: Partial<AudioSettings>) => void;
  onToggleMute?: () => void;
  onToggleMusic?: () => void;
  onPreviewAudioRev?: () => void;
  onResetAudioSettings?: () => void;
  onResume: () => void;
  onPhotoMode: () => void;
  onOpenReplay?: () => void;
  replayAvailable?: boolean;
  onRestart: () => void;
  onTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  graphicIntensity = DEFAULT_GRAPHIC_INTENSITY,
  onChangeGraphicIntensity,
  audioSettings,
  engineUnlocks,
  sfxMuted = false,
  musicMuted = false,
  onChangeAudioSettings,
  onToggleMute,
  onToggleMusic,
  onPreviewAudioRev,
  onResetAudioSettings,
  onResume,
  onPhotoMode,
  onOpenReplay,
  replayAvailable = false,
  onRestart,
  onTitle,
}) => {
  const [audioOpen, setAudioOpen] = useState(false);
  const giProfile = getGraphicIntensityProfile(graphicIntensity);
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/55 p-3">
      <div className="hud-panel hud-panel-accent rounded-lg w-full max-w-[380px] max-h-[92vh] overflow-y-auto p-6 [@media(max-height:520px)]:p-4 flex flex-col gap-3.5 [@media(max-height:520px)]:gap-2.5">
        <div className="flex flex-col gap-1 border-b border-white/10 pb-3 [@media(max-height:520px)]:pb-2">
          <h2 className="font-display italic font-bold text-2xl [@media(max-height:520px)]:text-xl tracking-wider text-white uppercase">
            Paused
          </h2>
          <p className="text-xs text-slate-400">Simulation halted. Press Esc or Resume to continue.</p>
        </div>
        {onChangeGraphicIntensity && (
          <div className="flex flex-col gap-1.5 rounded border border-white/12 bg-white/[0.03] px-2.5 py-2">
            <div className="flex items-center justify-between text-[10px] uppercase tracking-wider">
              <span className="text-slate-400">Graphic Intensity</span>
              <span className="font-display font-bold text-amber-300">
                {giProfile.code} · {giProfile.label}
              </span>
            </div>
            <div role="radiogroup" aria-label="Graphic Intensity" className="grid grid-cols-5 gap-1">
              {GRAPHIC_INTENSITY_LIST.map((preset) => {
                const active = graphicIntensity === preset.level;
                return (
                  <button
                    key={preset.code}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    data-pause-gi={preset.code}
                    onClick={() => onChangeGraphicIntensity(preset.level)}
                    className={`h-7 rounded border font-display font-bold text-[10px] uppercase tracking-wider cursor-pointer ${
                      active
                        ? 'bg-[#e10600] border-[#ff3b30] text-white'
                        : 'bg-white/[0.04] border-white/15 text-slate-300 hover:border-white/35 hover:text-white'
                    }`}
                  >
                    {preset.code}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {audioSettings && engineUnlocks && onChangeAudioSettings && (
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              data-pause-audio-toggle="true"
              onClick={() => setAudioOpen((v) => !v)}
              className="h-9 px-3 rounded border border-white/15 bg-white/[0.04] hover:bg-white/[0.09] text-slate-200 font-display font-bold text-[11px] uppercase tracking-wider flex items-center justify-between cursor-pointer"
            >
              <span>Audio Settings · {audioSettings.engineType.toUpperCase()} · {audioSettings.turboConfig.toUpperCase()}</span>
              <span className="text-amber-300">{audioOpen ? 'Hide' : 'Tune'}</span>
            </button>
            {audioOpen && (
              <AudioSettingsPanel
                settings={audioSettings}
                unlocks={engineUnlocks}
                sfxMuted={sfxMuted}
                musicMuted={musicMuted}
                compact
                onChange={onChangeAudioSettings}
                onToggleMute={onToggleMute}
                onToggleMusic={onToggleMusic}
                onPreviewRev={onPreviewAudioRev}
                onReset={onResetAudioSettings}
              />
            )}
          </div>
        )}
        <div className="flex flex-col gap-2 [@media(max-height:520px)]:gap-1.5">
          <button
            type="button"
            onClick={onResume}
            className="h-11 [@media(max-height:520px)]:h-9 rounded bg-[#e10600] hover:bg-[#ff1e17] text-white font-display font-bold uppercase tracking-wider text-sm cursor-pointer"
          >
            Resume
          </button>
          <button
            type="button"
            data-pause-photo="true"
            onClick={onPhotoMode}
            className="h-10 [@media(max-height:520px)]:h-9 rounded border border-sky-400/40 bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 font-display font-bold uppercase tracking-wider text-xs cursor-pointer"
          >
            Photo Mode
          </button>
          {onOpenReplay && replayAvailable && (
            <button
              type="button"
              data-pause-replay="true"
              onClick={onOpenReplay}
              className="h-10 [@media(max-height:520px)]:h-9 rounded border border-cyan-400/40 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 font-display font-bold uppercase tracking-wider text-xs cursor-pointer"
            >
              Telemetry & Replay
            </button>
          )}
          <button
            type="button"
            onClick={onRestart}
            className="h-10 [@media(max-height:520px)]:h-9 rounded border border-white/20 bg-white/5 hover:bg-white/10 text-white font-semibold text-sm cursor-pointer"
          >
            Restart Race
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="h-10 [@media(max-height:520px)]:h-9 rounded border border-white/10 hover:bg-white/5 text-slate-300 font-semibold text-sm cursor-pointer"
          >
            Back to Menu
          </button>
        </div>
      </div>
    </div>
  );
};

export interface FinishChampionshipSummary {
  roundNumber: number;
  totalRounds: number;
  isSeasonComplete: boolean;
  playerPointsEarned: number;
  playerGotFastestLap: boolean;
  playerSeasonRank: number;
  playerSeasonPoints: number;
  pointsByTeamCode: Record<string, { points: number; fastestLap: boolean }>;
  nextCircuitName: string | null;
}

export interface FinishStorySummary {
  episodeNumber: number;
  episodeTitle: string;
  targetPosition: number;
  targetMet: boolean;
  choiceKey: 'A' | 'B' | null;
  loyalty: number;
  respect: number;
  loyaltyDelta: number;
  respectDelta: number;
  hasNextEpisode: boolean;
}

interface FinishModalProps {
  hud: HudSnapshot;
  circuitName: string;
  hasNextCircuit: boolean;
  championshipSummary?: FinishChampionshipSummary | null;
  storySummary?: FinishStorySummary | null;
  replayAvailable?: boolean;
  onOpenReplay?: () => void;
  onStartFromQualifying?: () => void;
  onOpenStandings?: () => void;
  onOpenStory?: () => void;
  onReplay: () => void;
  onNextCircuit: () => void;
  onTitle: () => void;
}

export const FinishModal: React.FC<FinishModalProps> = ({
  hud,
  circuitName,
  hasNextCircuit,
  championshipSummary,
  storySummary,
  replayAvailable = false,
  onOpenReplay,
  onStartFromQualifying,
  onOpenStandings,
  onOpenStory,
  onReplay,
  onNextCircuit,
  onTitle,
}) => {
  const isQualifyingResult = Boolean(hud.isQualifying && hud.qualifyingStandings && hud.qualifyingStandings.length > 0);
  const qualiPos = hud.qualifyingPlayerPosition ?? hud.position;
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/65 p-3">
      <div className="hud-panel hud-panel-accent rounded-lg w-full max-w-[510px] max-h-[92vh] overflow-y-auto p-6 [@media(max-height:520px)]:p-3.5 flex flex-col gap-4 [@media(max-height:520px)]:gap-2">
        <div className="flex items-end justify-between border-b border-white/10 pb-3 [@media(max-height:520px)]:pb-2">
          <div>
            <div className="text-[11px] [@media(max-height:520px)]:text-[10px] font-semibold uppercase tracking-widest text-slate-400">
              {isQualifyingResult
                ? `${circuitName} · Qualifying Classification`
                : storySummary
                  ? `Apex & Ashes · Episode ${storySummary.episodeNumber}`
                  : championshipSummary
                    ? `Championship R${championshipSummary.roundNumber}/${championshipSummary.totalRounds} · ${circuitName}`
                    : `${circuitName} · Race Classification`}
            </div>
            <h2 className="font-display italic font-bold text-3xl [@media(max-height:520px)]:text-2xl text-white tracking-wide mt-0.5">
              {isQualifyingResult
                ? qualiPos === 1
                  ? 'Pole Position!'
                  : `Qualified P${qualiPos}`
                : hud.position === 1
                  ? 'Victory!'
                  : `Finished P${hud.position}`}
            </h2>
          </div>
          <div className="flex flex-col items-end gap-0.5">
            {storySummary && (
              <span
                className={`font-display italic font-bold text-xs uppercase tracking-wider ${
                  storySummary.targetMet ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                {storySummary.targetMet
                  ? `Target P${storySummary.targetPosition}+ Met`
                  : `Target P${storySummary.targetPosition}+ Missed`}
              </span>
            )}
            {championshipSummary && (
              <span className="font-display italic font-bold text-xs uppercase tracking-wider text-amber-300">
                +{championshipSummary.playerPointsEarned} PTS
                {championshipSummary.playerGotFastestLap ? ' · FL' : ''}
              </span>
            )}
            {hud.isNewRecord && (
              <span className="font-display italic font-bold text-[11px] uppercase tracking-wider text-purple-300">
                New Best Lap
              </span>
            )}
          </div>
        </div>

        {/* Summary Stats */}
        <div className={`grid ${championshipSummary || storySummary ? 'grid-cols-4' : 'grid-cols-3'} gap-2`}>
          <div className="bg-white/5 rounded p-2.5 [@media(max-height:520px)]:p-2 flex flex-col">
            <span className="text-[10px] uppercase tracking-wider text-slate-400">
              {isQualifyingResult ? 'Grid Slot' : 'Position'}
            </span>
            <span className="font-display font-bold text-xl [@media(max-height:520px)]:text-lg text-white tabular-nums">
              {isQualifyingResult
                ? `P${qualiPos}/${hud.qualifyingStandings?.length ?? hud.totalCars}`
                : `P${hud.position}/${hud.totalCars}`}
            </span>
          </div>
          {storySummary && (
            <div
              className="bg-[#00e5ff]/10 border border-[#00e5ff]/35 rounded p-2.5 [@media(max-height:520px)]:p-2 flex flex-col"
              data-story-finish-stats="true"
            >
              <span className="text-[10px] uppercase tracking-wider text-[#00e5ff]">Loy / Rsp</span>
              <span className="font-mono-num font-bold text-sm text-white mt-0.5 leading-tight">
                {storySummary.loyalty} / {storySummary.respect}
              </span>
              {(storySummary.loyaltyDelta !== 0 || storySummary.respectDelta !== 0) && (
                <div className="flex items-center gap-1.5 mt-0.5 font-mono-num text-[10px] font-bold">
                  <span className={storySummary.loyaltyDelta >= 0 ? 'text-emerald-300' : 'text-amber-300'}>
                    {storySummary.loyaltyDelta >= 0 ? `+${storySummary.loyaltyDelta}` : storySummary.loyaltyDelta}L
                  </span>
                  <span className={storySummary.respectDelta >= 0 ? 'text-emerald-300' : 'text-amber-300'}>
                    {storySummary.respectDelta >= 0 ? `+${storySummary.respectDelta}` : storySummary.respectDelta}R
                  </span>
                </div>
              )}
            </div>
          )}
          {!storySummary && championshipSummary && (
            <div className="bg-amber-400/10 border border-amber-300/30 rounded p-2.5 [@media(max-height:520px)]:p-2 flex flex-col">
              <span className="text-[10px] uppercase tracking-wider text-amber-200">Season</span>
              <span className="font-display font-bold text-base text-white mt-0.5 tabular-nums">
                P{championshipSummary.playerSeasonRank} · {championshipSummary.playerSeasonPoints}
              </span>
            </div>
          )}
          <div className="bg-white/5 rounded p-2.5 [@media(max-height:520px)]:p-2 flex flex-col">
            <span className="text-[10px] uppercase tracking-wider text-slate-400">Best Lap</span>
            <span className="font-mono-num font-bold text-sm text-emerald-300 mt-0.5">
              {formatLapTime(hud.bestLapMs)}
            </span>
          </div>
          <div className="bg-white/5 rounded p-2.5 [@media(max-height:520px)]:p-2 flex flex-col">
            <span className="text-[10px] uppercase tracking-wider text-slate-400">Total Time</span>
            <span className="font-mono-num font-bold text-sm text-white mt-0.5">
              {formatLapTime(hud.raceTimeMs)}
            </span>
          </div>
        </div>

        {/* Classification Table */}
        <div className="rounded border border-white/10 overflow-hidden divide-y divide-white/5 max-h-[220px] [@media(max-height:520px)]:max-h-[128px] overflow-y-auto">
          {isQualifyingResult && hud.qualifyingStandings
            ? hud.qualifyingStandings.map((q) => (
                <div
                  key={q.id}
                  className={`flex items-center justify-between px-3 py-1.5 [@media(max-height:520px)]:py-1 text-xs ${
                    q.isPlayer ? 'bg-cyan-500/20 text-white font-semibold' : 'text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono-num w-4 text-slate-400">{q.position}</span>
                    <span className="w-1 h-3.5 rounded-sm shrink-0" style={{ backgroundColor: q.color }} />
                    <span className="truncate">{q.name}</span>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="font-mono-num text-[11px] text-white/90">
                      {formatLapTime(q.lapTimeMs)}
                    </span>
                    <span
                      className={`font-mono-num text-[10.5px] w-14 text-right ${
                        q.position === 1 ? 'text-cyan-300 font-bold' : 'text-slate-400'
                      }`}
                    >
                      {q.gapToPoleText}
                    </span>
                  </div>
                </div>
              ))
            : hud.standings.map((s) => {
                const award = championshipSummary?.pointsByTeamCode[s.teamCode];
                return (
                  <div
                    key={s.id}
                    className={`flex items-center justify-between px-3 py-1.5 [@media(max-height:520px)]:py-1 text-xs ${
                      s.isPlayer ? 'bg-white/15 text-white font-semibold' : 'text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono-num w-4 text-slate-400">{s.position}</span>
                      <span className="w-1 h-3.5 rounded-sm shrink-0" style={{ backgroundColor: s.color }} />
                      <span className="truncate">{s.name}</span>
                      {award?.fastestLap && (
                        <span className="text-[9px] font-display font-bold uppercase text-purple-300 shrink-0">
                          FL
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="font-mono-num text-[11px] text-slate-400">
                        {s.position === 1 ? 'WINNER' : s.gapText}
                      </span>
                      {award && (
                        <span className="font-mono-num text-[11px] font-bold text-amber-300 w-9 text-right">
                          +{award.points}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1 [@media(max-height:520px)]:pt-0">
          {isQualifyingResult && onStartFromQualifying ? (
            <>
              <button
                type="button"
                data-start-from-qualifying="true"
                onClick={onStartFromQualifying}
                className="flex-1 h-11 [@media(max-height:520px)]:h-9 rounded bg-[#e10600] hover:bg-[#ff1e17] text-white font-display font-bold uppercase tracking-wider text-sm cursor-pointer"
              >
                Start Race (P{qualiPos})
              </button>
              <button
                type="button"
                onClick={onReplay}
                className="h-11 [@media(max-height:520px)]:h-9 px-3 rounded border border-white/25 bg-white/10 hover:bg-white/20 text-white font-display font-bold uppercase tracking-wider text-xs cursor-pointer"
              >
                Retry Lap
              </button>
            </>
          ) : storySummary && onOpenStory ? (
            <>
              {storySummary.hasNextEpisode && (
                <button
                  type="button"
                  data-start="true"
                  onClick={onNextCircuit}
                  className="flex-1 h-11 [@media(max-height:520px)]:h-9 rounded bg-[#00e5ff] hover:bg-[#38ecff] text-slate-950 font-display italic font-bold uppercase tracking-wider text-sm cursor-pointer"
                >
                  Next: Ep {storySummary.episodeNumber + 1}
                </button>
              )}
              <button
                type="button"
                onClick={onOpenStory}
                className={`${
                  storySummary.hasNextEpisode
                    ? 'border border-[#00e5ff]/45 bg-[#00e5ff]/15 hover:bg-[#00e5ff]/25 text-[#00e5ff] px-4'
                    : 'flex-1 bg-[#00e5ff] hover:bg-[#38ecff] text-slate-950'
                } h-11 [@media(max-height:520px)]:h-9 rounded font-display font-bold uppercase tracking-wider text-sm cursor-pointer`}
              >
                {storySummary.hasNextEpisode ? 'Story Hub' : 'Story Ending'}
              </button>
            </>
          ) : championshipSummary && onOpenStandings ? (
            <>
              {!championshipSummary.isSeasonComplete && (
                <button
                  type="button"
                  data-start="true"
                  onClick={onNextCircuit}
                  className="flex-1 h-11 [@media(max-height:520px)]:h-9 rounded bg-[#e10600] hover:bg-[#ff1e17] text-white font-display font-bold uppercase tracking-wider text-sm cursor-pointer"
                >
                  {championshipSummary.nextCircuitName
                    ? `Next: ${championshipSummary.nextCircuitName}`
                    : 'Next Round'}
                </button>
              )}
              <button
                type="button"
                data-finish-standings="true"
                onClick={onOpenStandings}
                className={`${
                  championshipSummary.isSeasonComplete
                    ? 'flex-1 bg-amber-400 hover:bg-amber-300 text-slate-950'
                    : 'border border-amber-300/45 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 px-4'
                } h-11 [@media(max-height:520px)]:h-9 rounded font-display font-bold uppercase tracking-wider text-sm cursor-pointer`}
              >
                {championshipSummary.isSeasonComplete ? 'Final Standings' : 'Standings'}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                data-start="true"
                onClick={onReplay}
                className="flex-1 h-11 [@media(max-height:520px)]:h-9 rounded bg-[#e10600] hover:bg-[#ff1e17] text-white font-display font-bold uppercase tracking-wider text-sm cursor-pointer"
              >
                Race Again
              </button>
              {hasNextCircuit && (
                <button
                  type="button"
                  onClick={onNextCircuit}
                  className="flex-1 h-11 [@media(max-height:520px)]:h-9 rounded border border-white/25 bg-white/10 hover:bg-white/20 text-white font-display font-bold uppercase tracking-wider text-sm cursor-pointer"
                >
                  Next Circuit
                </button>
              )}
            </>
          )}
          {onOpenReplay && replayAvailable && (
            <button
              type="button"
              data-finish-replay="true"
              onClick={onOpenReplay}
              className="h-11 [@media(max-height:520px)]:h-9 px-3 rounded border border-cyan-400/45 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 font-display font-bold uppercase tracking-wider text-xs cursor-pointer"
            >
              Telemetry & Replay
            </button>
          )}
          <button
            type="button"
            data-finish-garage="true"
            onClick={onTitle}
            className="h-11 [@media(max-height:520px)]:h-9 px-4 rounded border border-white/25 bg-white/10 hover:bg-white/20 text-white font-display font-bold uppercase tracking-wider text-xs cursor-pointer"
          >
            Back to Garage
          </button>
        </div>
      </div>
    </div>
  );
};

