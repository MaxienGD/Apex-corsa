import React, { useState } from 'react';
import { Award, CheckCircle2, Cloud, CloudRain, Flag, Play, RotateCcw, Sun, Trophy, X } from 'lucide-react';
import { CIRCUITS, CircuitDef } from '../game/circuits';
import {
  ChampionshipSeason,
  computeConstructorStandings,
  computeDriverStandings,
  getCompletedRoundsCount,
  getCurrentRoundIndex,
  isSeasonComplete,
} from '../game/championship';
import { CustomLiveriesMap, resolveTeamLivery } from '../game/livery';
import { formatLapTime } from '../game/physics';
import { TEAMS, WeatherMode } from '../game/types';
import { countSeasonPlayerWins, V10_SEASON_WINS_TARGET, V12_SEASON_WINS_TARGET } from '../game/audioSettings';

function buildCircuitSvgPath(circuit: CircuitDef): string {
  const pts = circuit.waypoints;
  if (pts.length === 0) return '';
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  const spanX = Math.max(1, maxX - minX);
  const spanZ = Math.max(1, maxZ - minZ);
  const scale = 76 / Math.max(spanX, spanZ);
  const ox = (100 - spanX * scale) / 2;
  const oz = (100 - spanZ * scale) / 2;
  return (
    pts
      .map((p, i) => {
        const x = (ox + (p.x - minX) * scale).toFixed(1);
        const y = (oz + (p.z - minZ) * scale).toFixed(1);
        return `${i === 0 ? 'M' : 'L'} ${x} ${y}`;
      })
      .join(' ') + ' Z'
  );
}

function WeatherGlyph({ weather }: { weather: WeatherMode }) {
  if (weather === 'wet') return <CloudRain className="w-3 h-3 text-sky-300" />;
  if (weather === 'overcast') return <Cloud className="w-3 h-3 text-slate-300" />;
  return <Sun className="w-3 h-3 text-amber-300" />;
}

interface ChampionshipModalProps {
  season: ChampionshipSeason;
  customLiveries: CustomLiveriesMap;
  onClose: () => void;
  onRaceRound?: (roundIndex: number) => void;
  onStartNewSeason?: () => void;
  onResetSeason?: () => void;
  primaryCtaLabel?: string;
}

export const ChampionshipModal: React.FC<ChampionshipModalProps> = ({
  season,
  customLiveries,
  onClose,
  onRaceRound,
  onStartNewSeason,
  onResetSeason,
  primaryCtaLabel,
}) => {
  const [view, setView] = useState<'drivers' | 'constructors'>('drivers');
  const [confirmReset, setConfirmReset] = useState(false);

  const driverRows = computeDriverStandings(season);
  const constructorRows = computeConstructorStandings(season);
  const currentRoundIdx = getCurrentRoundIndex(season);
  const completedCount = getCompletedRoundsCount(season);
  const complete = isSeasonComplete(season);

  const resolveColors = (teamId: string) => {
    const base = TEAMS.find((t) => t.id === teamId) ?? TEAMS[0];
    return resolveTeamLivery(base, customLiveries[base.id]);
  };

  const championDriver = complete ? driverRows[0] : null;
  const championTeam = complete ? constructorRows[0] : null;
  const activeRound = currentRoundIdx >= 0 ? season.rounds[currentRoundIdx] : null;
  const activeCircuit = activeRound ? CIRCUITS.find((c) => c.id === activeRound.circuitId) : null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-3 [@media(max-height:520px)]:p-1.5">
      <div
        data-championship-modal="true"
        className="hud-panel hud-panel-accent rounded-lg w-full max-w-[780px] max-h-[92vh] [@media(max-height:520px)]:max-h-[96vh] overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3 [@media(max-height:520px)]:px-3 [@media(max-height:520px)]:py-2 border-b border-white/10">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-widest text-amber-300">
              <Trophy className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Apex Corsa Championship · {completedCount}/{season.rounds.length} Rounds</span>
            </div>
            <h2 className="font-display italic font-bold text-2xl sm:text-[26px] [@media(max-height:520px)]:text-lg text-white tracking-wide mt-0.5 uppercase">
              {complete ? 'Season Final Standings' : 'Championship Standings'}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close standings"
            onClick={onClose}
            className="w-8 h-8 [@media(max-height:520px)]:w-7 [@media(max-height:520px)]:h-7 rounded border border-white/15 bg-white/[0.05] hover:bg-white/[0.14] flex items-center justify-center text-slate-200 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-3.5 [@media(max-height:520px)]:px-3 [@media(max-height:520px)]:py-2 flex flex-col gap-3.5 [@media(max-height:520px)]:gap-2">
          {/* Season Power Unit Unlock Goals */}
          {(() => {
            const wins = countSeasonPlayerWins(season);
            const v10Done = wins >= V10_SEASON_WINS_TARGET;
            const v12Done = wins >= V12_SEASON_WINS_TARGET;
            return (
              <div className="grid grid-cols-2 gap-2">
                <div className={`rounded border px-2.5 py-1.5 flex items-center justify-between gap-2 text-[10.5px] ${v10Done ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200' : 'border-amber-400/30 bg-amber-500/[0.06] text-amber-100'}`}>
                  <span className="font-display font-bold uppercase tracking-wider truncate">
                    V10 · Win {V10_SEASON_WINS_TARGET} Race
                  </span>
                  <span className="font-mono-num font-bold shrink-0">
                    {v10Done ? 'UNLOCKED' : `${wins}/${V10_SEASON_WINS_TARGET}`}
                  </span>
                </div>
                <div className={`rounded border px-2.5 py-1.5 flex items-center justify-between gap-2 text-[10.5px] ${v12Done ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200' : 'border-purple-400/30 bg-purple-500/[0.06] text-purple-100'}`}>
                  <span className="font-display font-bold uppercase tracking-wider truncate">
                    V12 · Win {V12_SEASON_WINS_TARGET} Races
                  </span>
                  <span className="font-mono-num font-bold shrink-0">
                    {v12Done ? 'UNLOCKED' : `${wins}/${V12_SEASON_WINS_TARGET}`}
                  </span>
                </div>
              </div>
            );
          })()}
          {/* Champion Crown Banner */}
          {complete && championDriver && championTeam && (
            <div
              className="rounded-md border border-amber-300/45 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
              style={{
                background:
                  'linear-gradient(95deg, rgba(251,191,36,0.18) 0%, rgba(15,23,42,0.85) 55%, rgba(225,6,0,0.18) 100%)',
              }}
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-md bg-amber-400/20 border border-amber-300/50 flex items-center justify-center shrink-0">
                  <Award className="w-5 h-5 text-amber-300" />
                </div>
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-widest text-amber-200">
                    {championDriver.isPlayer ? 'World Champion — Congratulations!' : 'Championship Winner'}
                  </div>
                  <div className="font-display italic font-bold text-lg text-white leading-tight">
                    {championDriver.driverName} · {championDriver.points} pts
                  </div>
                  <div className="text-[11px] text-slate-300">
                    Constructors&apos; Title: <strong className="text-white">{championTeam.teamName}</strong>
                  </div>
                </div>
              </div>
              {onStartNewSeason && (
                <button
                  type="button"
                  onClick={onStartNewSeason}
                  className="h-9 px-4 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 font-display italic font-bold text-xs uppercase tracking-wider cursor-pointer"
                >
                  New Season
                </button>
              )}
            </div>
          )}

          {/* Calendar Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 [@media(max-height:520px)]:grid-cols-3 gap-2 [@media(max-height:520px)]:gap-1.5">
            {season.rounds.map((round, idx) => {
              const circuit = CIRCUITS.find((c) => c.id === round.circuitId) ?? CIRCUITS[0];
              const isNext = idx === currentRoundIdx;
              const playerRes = round.results.find((r) => r.isPlayer || r.teamId === season.playerTeamId);
              const winner = round.results.find((r) => r.position === 1);
              return (
                <div
                  key={round.circuitId}
                  className={`rounded border px-2.5 py-2 flex flex-col gap-1 ${
                    isNext
                      ? 'border-[#e10600] bg-[#e10600]/15'
                      : round.completed
                        ? 'border-emerald-400/35 bg-emerald-500/[0.06]'
                        : 'border-white/10 bg-white/[0.025]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono-num text-[9.5px] font-bold uppercase tracking-wider text-slate-300">
                      R{round.roundNumber}
                    </span>
                    <span className="flex items-center gap-1 text-[9.5px] text-slate-300 capitalize">
                      <WeatherGlyph weather={round.weather} />
                      {round.weather === 'overcast' ? 'Cloud' : round.weather}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <div className="min-w-0">
                      <div className="font-display italic font-bold text-xs text-white truncate">
                        {circuit.shortName}
                      </div>
                      <div className="text-[10px] truncate mt-0.5">
                        {round.completed && playerRes ? (
                          <span className="text-emerald-300 font-semibold">
                            P{playerRes.position} · +{playerRes.points} pts
                            {playerRes.fastestLap ? ' FL' : ''}
                          </span>
                        ) : isNext ? (
                          <span className="text-amber-300 font-semibold">Up Next</span>
                        ) : (
                          <span className="text-slate-500">{circuit.countryCode}</span>
                        )}
                      </div>
                    </div>
                    <svg viewBox="0 0 100 100" className="w-8 h-8 shrink-0">
                      <path
                        d={buildCircuitSvgPath(circuit)}
                        fill="none"
                        stroke={
                          isNext
                            ? '#ff5a52'
                            : round.completed
                              ? 'rgba(52,211,153,0.85)'
                              : 'rgba(148,163,184,0.45)'
                        }
                        strokeWidth="6.5"
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>
                  {round.completed && winner && (
                    <div className="flex items-center justify-between text-[9.5px] text-slate-400 border-t border-white/10 pt-1">
                      <span className="flex items-center gap-1 truncate">
                        <CheckCircle2 className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
                        W: {winner.driverCode}
                      </span>
                      {round.fastestLapMs !== null && (
                        <span className="font-mono-num text-purple-300">{formatLapTime(round.fastestLapMs)}</span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Drivers / Constructors Switch */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-0.5 rounded bg-white/[0.06] border border-white/10">
              <button
                type="button"
                data-standings-tab="drivers"
                onClick={() => setView('drivers')}
                className={`px-3.5 py-1.5 rounded text-[11px] font-display font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                  view === 'drivers' ? 'bg-white text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                Drivers
              </button>
              <button
                type="button"
                data-standings-tab="constructors"
                onClick={() => setView('constructors')}
                className={`px-3.5 py-1.5 rounded text-[11px] font-display font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                  view === 'constructors' ? 'bg-white text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                Constructors
              </button>
            </div>
            <div className="hidden sm:flex items-center gap-3 text-[10px] text-slate-400">
              <span>Points: 25–18–15–12–10–8–6–4</span>
              <span className="text-purple-300 font-semibold">+1 Fastest Lap</span>
            </div>
          </div>

          {/* Standings Table */}
          <div className="rounded border border-white/10 overflow-x-auto bg-black/25">
            {view === 'drivers' ? (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-[9.5px] uppercase tracking-wider text-slate-400 bg-white/[0.03]">
                    <th className="py-2 pl-3 pr-1 w-8">Pos</th>
                    <th className="py-2 px-2">Driver</th>
                    <th className="py-2 px-2 hidden sm:table-cell text-center">R1</th>
                    <th className="py-2 px-2 hidden sm:table-cell text-center">R2</th>
                    <th className="py-2 px-2 hidden sm:table-cell text-center">R3</th>
                    <th className="py-2 px-2 hidden sm:table-cell text-center">R4</th>
                    <th className="py-2 px-2 text-center">W</th>
                    <th className="py-2 px-2 text-center hidden sm:table-cell">Pod</th>
                    <th className="py-2 px-2 text-center hidden sm:table-cell">FL</th>
                    <th className="py-2 px-2 text-right">Gap</th>
                    <th className="py-2 pl-2 pr-3 text-right">Pts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {driverRows.map((row) => {
                    const liveTeam = resolveColors(row.teamId);
                    return (
                      <tr
                        key={row.teamId}
                        className={row.isPlayer ? 'bg-white/[0.12] text-white' : 'text-slate-200'}
                      >
                        <td className="py-2 pl-3 pr-1 font-mono-num font-bold text-slate-300">{row.rank}</td>
                        <td className="py-2 px-2">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-1 h-5 rounded-sm shrink-0"
                              style={{ backgroundColor: liveTeam.primary }}
                            />
                            <div className="min-w-0 leading-tight">
                              <div className="font-semibold flex items-center gap-1.5">
                                <span className="truncate">{row.driverName}</span>
                                {row.isPlayer && (
                                  <span className="text-[9px] font-display font-bold uppercase text-amber-300">
                                    You
                                  </span>
                                )}
                              </div>
                              <div className="text-[9.5px] text-slate-400">
                                #{row.number} {row.teamCode} · {row.teamName}
                              </div>
                            </div>
                          </div>
                        </td>
                        {row.roundResults.map((rr, ri) => (
                          <td key={ri} className="py-2 px-1.5 hidden sm:table-cell text-center">
                            {rr ? (
                              <span
                                className={`inline-flex items-center justify-center w-7 h-5 rounded font-mono-num text-[10px] font-bold border ${
                                  rr.position === 1
                                    ? 'bg-amber-400/20 text-amber-200 border-amber-300/50'
                                    : rr.position === 2
                                      ? 'bg-slate-200/15 text-slate-100 border-slate-300/40'
                                      : rr.position === 3
                                        ? 'bg-orange-400/20 text-orange-200 border-orange-300/45'
                                        : 'bg-white/[0.04] text-slate-300 border-white/10'
                                } ${rr.fastestLap ? 'ring-1 ring-purple-400' : ''}`}
                              >
                                P{rr.position}
                              </span>
                            ) : (
                              <span className="text-slate-600">—</span>
                            )}
                          </td>
                        ))}
                        <td className="py-2 px-2 text-center font-mono-num">{row.wins}</td>
                        <td className="py-2 px-2 text-center font-mono-num hidden sm:table-cell">{row.podiums}</td>
                        <td className="py-2 px-2 text-center font-mono-num hidden sm:table-cell text-purple-300">
                          {row.fastestLaps}
                        </td>
                        <td className="py-2 px-2 text-right font-mono-num text-[11px] text-slate-400">
                          {row.gapToLeader === 0 ? '—' : `-${row.gapToLeader}`}
                        </td>
                        <td className="py-2 pl-2 pr-3 text-right font-display italic font-bold text-sm text-white tabular-nums">
                          {row.points}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-[9.5px] uppercase tracking-wider text-slate-400 bg-white/[0.03]">
                    <th className="py-2 pl-3 pr-1 w-8">Pos</th>
                    <th className="py-2 px-2">Constructor</th>
                    <th className="py-2 px-2 text-center">W</th>
                    <th className="py-2 px-2 text-center">Pod</th>
                    <th className="py-2 px-2 text-center">FL</th>
                    <th className="py-2 px-2 text-right">Gap</th>
                    <th className="py-2 pl-2 pr-3 text-right">Pts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {constructorRows.map((row) => {
                    const liveTeam = resolveColors(row.teamId);
                    return (
                      <tr
                        key={row.teamId}
                        className={row.isPlayer ? 'bg-white/[0.12] text-white' : 'text-slate-200'}
                      >
                        <td className="py-2.5 pl-3 pr-1 font-mono-num font-bold text-slate-300">{row.rank}</td>
                        <td className="py-2.5 px-2">
                          <div className="flex items-center gap-2.5">
                            <span className="flex w-2.5 h-5 rounded-sm overflow-hidden shrink-0 border border-white/25">
                              <span className="flex-1" style={{ backgroundColor: liveTeam.primary }} />
                              <span className="w-1" style={{ backgroundColor: liveTeam.accent }} />
                            </span>
                            <div className="leading-tight">
                              <div className="font-display italic font-bold text-sm tracking-wide flex items-center gap-1.5">
                                {row.teamName}
                                {row.isPlayer && (
                                  <span className="text-[9px] not-italic font-bold uppercase text-amber-300">
                                    You
                                  </span>
                                )}
                              </div>
                              <div className="text-[9.5px] text-slate-400">
                                {row.teamCode} · Lead car {row.driverCode}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono-num">{row.wins}</td>
                        <td className="py-2.5 px-2 text-center font-mono-num">{row.podiums}</td>
                        <td className="py-2.5 px-2 text-center font-mono-num text-purple-300">{row.fastestLaps}</td>
                        <td className="py-2.5 px-2 text-right font-mono-num text-[11px] text-slate-400">
                          {row.gapToLeader === 0 ? '—' : `-${row.gapToLeader}`}
                        </td>
                        <td className="py-2.5 pl-2 pr-3 text-right font-display italic font-bold text-sm text-white tabular-nums">
                          {row.points}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-t border-white/10 bg-black/30">
          <div>
            {onResetSeason && !confirmReset && (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="h-9 px-3 rounded border border-white/15 hover:border-red-400/50 text-slate-300 hover:text-red-300 text-[11px] font-display font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Season
              </button>
            )}
            {onResetSeason && confirmReset && (
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-red-300 font-semibold">Clear progress?</span>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmReset(false);
                    onResetSeason();
                  }}
                  className="h-8 px-2.5 rounded bg-red-600 hover:bg-red-500 text-white text-[10.5px] font-display font-bold uppercase cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="h-8 px-2.5 rounded border border-white/20 text-slate-300 text-[10.5px] font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded border border-white/20 bg-white/[0.05] hover:bg-white/[0.12] text-slate-200 text-xs font-display font-bold uppercase tracking-wider cursor-pointer"
            >
              Close
            </button>
            {!complete && activeRound && activeCircuit && onRaceRound && (
              <button
                type="button"
                data-race-championship-round="true"
                onClick={() => {
                  onClose();
                  onRaceRound(currentRoundIdx);
                }}
                className="h-9 px-4 rounded bg-[#e10600] hover:bg-[#ff1e17] text-white font-display italic font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shadow-[0_4px_16px_rgba(225,6,0,0.4)]"
              >
                <Play className="w-3.5 h-3.5 fill-white" />
                {primaryCtaLabel ?? `Race R${activeRound.roundNumber} · ${activeCircuit.shortName}`}
              </button>
            )}
            {complete && onStartNewSeason && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onStartNewSeason();
                }}
                className="h-9 px-4 rounded bg-[#e10600] hover:bg-[#ff1e17] text-white font-display italic font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
              >
                <Flag className="w-3.5 h-3.5" />
                Start New Season
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
