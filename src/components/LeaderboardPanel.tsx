import React, { useEffect, useState } from 'react';
import { CloudRain, Globe2, Loader2, RefreshCw, Trophy, User } from 'lucide-react';
import { CIRCUITS } from '../game/circuits';
import { fetchCircuitLeaderboard } from '../game/leaderboard';
import { formatLeaderboardGap, LeaderboardEntry } from '../game/leaderboardValidation';
import { formatLapTime } from '../game/physics';
import { CircuitId, TEAMS } from '../game/types';

interface LeaderboardPanelProps {
  initialCircuitId: CircuitId;
  currentUid: string | null;
  onSelectCircuit?: (circuitId: CircuitId) => void;
  compact?: boolean;
}

export const LeaderboardPanel: React.FC<LeaderboardPanelProps> = ({
  initialCircuitId,
  currentUid,
  onSelectCircuit,
  compact = false,
}) => {
  const [circuitId, setCircuitId] = useState<CircuitId>(initialCircuitId);
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    setCircuitId(initialCircuitId);
  }, [initialCircuitId]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetchCircuitLeaderboard(circuitId, 25)
      .then((list) => {
        if (!active) return;
        setEntries(list);
      })
      .catch(() => {
        if (!active) return;
        setError('Could not load global leaderboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [circuitId, refreshTick]);

  const handleCircuit = (cid: CircuitId) => {
    setCircuitId(cid);
    onSelectCircuit?.(cid);
  };

  const leaderMs = entries[0]?.bestLapMs ?? 0;

  return (
    <div className={`flex flex-col gap-3 ${compact ? 'text-xs' : 'text-sm'}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-white font-semibold tracking-wide">
          <Globe2 className="w-4 h-4 text-cyan-400" />
          <span>GLOBAL LEADERBOARD</span>
        </div>
        <button
          type="button"
          onClick={() => setRefreshTick((t) => t + 1)}
          disabled={loading}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded border border-white/15 bg-white/5 hover:bg-white/10 text-[11px] font-medium text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
          aria-label="Refresh leaderboard"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Circuit selector bar */}
      <div className="flex flex-wrap gap-1">
        {CIRCUITS.map((c) => {
          const active = c.id === circuitId;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => handleCircuit(c.id)}
              className={`px-2 py-1 rounded text-[11px] font-semibold tracking-wide transition-colors cursor-pointer border ${
                active
                  ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/60'
                  : 'bg-black/30 text-slate-300 border-white/10 hover:bg-white/10'
              }`}
            >
              {c.shortName}
            </button>
          );
        })}
      </div>

      {/* Rankings table */}
      <div className="rounded border border-white/12 bg-[#0d1118] overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-slate-300">
            <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />
            <span>Loading times...</span>
          </div>
        ) : error ? (
          <div className="py-6 text-center text-rose-300">{error}</div>
        ) : entries.length === 0 ? (
          <div className="py-8 px-4 text-center text-slate-400">
            <Trophy className="w-6 h-6 mx-auto mb-2 text-slate-500" />
            <div className="font-medium text-slate-300">No times posted yet</div>
            <div className="text-[11px] mt-1">Sign in and complete a lap to claim P1.</div>
          </div>
        ) : (
          <div className={`${compact ? 'max-h-36' : 'max-h-56'} overflow-y-auto divide-y divide-white/8`}>
            {entries.map((entry, idx) => {
              const rank = idx + 1;
              const isMe = currentUid !== null && entry.uid === currentUid;
              const team = TEAMS.find((t) => t.id === entry.teamId);
              return (
                <div
                  key={entry.uid}
                  className={`grid grid-cols-[2.25rem_1fr_auto_auto] items-center gap-2 px-3 py-2 ${
                    isMe ? 'bg-cyan-500/15' : idx % 2 === 0 ? 'bg-white/[0.02]' : ''
                  }`}
                >
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      rank === 1
                        ? 'text-amber-300'
                        : rank === 2
                          ? 'text-slate-200'
                          : rank === 3
                            ? 'text-amber-600'
                            : 'text-slate-400'
                    }`}
                  >
                    P{rank}
                  </span>
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: team?.primary ?? '#94a3b8' }}
                    />
                    <span className="truncate font-medium text-white flex items-center gap-1">
                      {entry.username}
                      {isMe && <User className="w-3 h-3 text-cyan-300 shrink-0" />}
                    </span>
                    <span className="text-[10px] font-semibold uppercase text-slate-400 hidden sm:inline">
                      {team?.code ?? 'F1'}
                    </span>
                    {entry.weather === 'wet' && (
                      <CloudRain className="w-3 h-3 text-sky-400 shrink-0" aria-label="Wet lap" />
                    )}
                  </div>
                  <span className="font-mono font-semibold text-white tabular-nums">
                    {formatLapTime(entry.bestLapMs)}
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-slate-400 w-16 text-right">
                    {formatLeaderboardGap(entry.bestLapMs, leaderMs)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
