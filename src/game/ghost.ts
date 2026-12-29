import { CircuitId } from './types';

export const GHOST_SAMPLE_INTERVAL_MS = 100;
export const GHOST_STORAGE_KEY = 'apex_corsa_ghosts_v1';
const MAX_GHOST_SAMPLES = 2400; // 4 minutes @ 10Hz

export interface GhostSample {
  tMs: number;
  x: number;
  y: number;
  z: number;
  h: number;
  p: number;
  r: number;
  s: number;
  u: number;
}

export interface StoredGhostLap {
  circuitId: CircuitId;
  lapTimeMs: number;
  teamId: string;
  samples: GhostSample[];
  recordedAt: string;
}

type GhostStoreMap = Partial<Record<CircuitId, StoredGhostLap>>;

function shortestAngleLerp(a: number, b: number, alpha: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * alpha;
}

export class GhostRecorder {
  private samples: GhostSample[] = [];
  private lastRecordedMs = -GHOST_SAMPLE_INTERVAL_MS;

  public reset(): void {
    this.samples = [];
    this.lastRecordedMs = -GHOST_SAMPLE_INTERVAL_MS;
  }

  public record(sample: GhostSample): void {
    if (!Number.isFinite(sample.tMs) || sample.tMs < 0) return;
    if (this.samples.length >= MAX_GHOST_SAMPLES) return;
    if (this.samples.length > 0 && sample.tMs - this.lastRecordedMs < GHOST_SAMPLE_INTERVAL_MS) {
      return;
    }
    this.samples.push({
      tMs: Math.round(sample.tMs),
      x: Math.round(sample.x * 100) / 100,
      y: Math.round(sample.y * 100) / 100,
      z: Math.round(sample.z * 100) / 100,
      h: Math.round(sample.h * 1000) / 1000,
      p: Math.round(sample.p * 1000) / 1000,
      r: Math.round(sample.r * 1000) / 1000,
      s: Math.round(sample.s * 1000) / 1000,
      u: Math.round(sample.u * 10000) / 10000,
    });
    this.lastRecordedMs = sample.tMs;
  }

  public finalize(circuitId: CircuitId, lapTimeMs: number, teamId: string): StoredGhostLap | null {
    if (
      !Number.isFinite(lapTimeMs) ||
      lapTimeMs < 15000 ||
      lapTimeMs > 600000 ||
      this.samples.length < 10
    ) {
      return null;
    }
    return {
      circuitId,
      lapTimeMs: Math.round(lapTimeMs),
      teamId,
      samples: this.samples.slice(),
      recordedAt: new Date().toISOString(),
    };
  }
}

export function sampleGhostAtTime(samples: GhostSample[], tMs: number): GhostSample | null {
  if (!samples || samples.length === 0) return null;
  if (tMs <= samples[0].tMs) return samples[0];
  const last = samples[samples.length - 1];
  if (tMs >= last.tMs) return last;

  let lo = 0;
  let hi = samples.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].tMs <= tMs) lo = mid;
    else hi = mid;
  }
  const a = samples[lo];
  const b = samples[hi];
  const span = Math.max(1, b.tMs - a.tMs);
  const alpha = Math.max(0, Math.min(1, (tMs - a.tMs) / span));

  return {
    tMs,
    x: a.x + (b.x - a.x) * alpha,
    y: a.y + (b.y - a.y) * alpha,
    z: a.z + (b.z - a.z) * alpha,
    h: shortestAngleLerp(a.h, b.h, alpha),
    p: a.p + (b.p - a.p) * alpha,
    r: a.r + (b.r - a.r) * alpha,
    s: a.s + (b.s - a.s) * alpha,
    u: a.u + (b.u - a.u) * alpha,
  };
}

/**
 * Returns player delta vs ghost lap at the same normalized track position (u).
 * Negative means player is ahead (faster), positive means behind (slower).
 */
export function computeGhostDeltaMs(
  playerLapMs: number,
  playerTrackT: number,
  ghostSamples: GhostSample[]
): number | null {
  if (!ghostSamples || ghostSamples.length < 2) return null;
  if (!Number.isFinite(playerLapMs) || !Number.isFinite(playerTrackT)) return null;
  if (playerTrackT < 0.02 || playerTrackT > 0.98) return null;

  // Find bracketing ghost samples along normalized track progress u
  for (let i = 0; i < ghostSamples.length - 1; i++) {
    const a = ghostSamples[i];
    const b = ghostSamples[i + 1];
    if (b.u < a.u) continue; // ignore start/finish wrap
    if (playerTrackT >= a.u && playerTrackT <= b.u) {
      const span = b.u - a.u;
      const alpha = span > 1e-6 ? (playerTrackT - a.u) / span : 0;
      const ghostTimeAtU = a.tMs + (b.tMs - a.tMs) * alpha;
      return Math.round(playerLapMs - ghostTimeAtU);
    }
  }
  return null;
}

function readAllGhosts(): GhostStoreMap {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(GHOST_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as GhostStoreMap) : {};
  } catch {
    return {};
  }
}

export function loadGhostForCircuit(circuitId: CircuitId): StoredGhostLap | null {
  const map = readAllGhosts();
  const lap = map[circuitId];
  if (!lap || !Array.isArray(lap.samples) || lap.samples.length < 2) return null;
  return lap;
}

export function saveGhostIfFaster(lap: StoredGhostLap): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  const map = readAllGhosts();
  const existing = map[lap.circuitId];
  if (existing && existing.lapTimeMs <= lap.lapTimeMs) return false;
  map[lap.circuitId] = lap;
  try {
    window.localStorage.setItem(GHOST_STORAGE_KEY, JSON.stringify(map));
    return true;
  } catch {
    // Storage quota exceeded: prune other circuits and retry with just this PB
    try {
      window.localStorage.setItem(GHOST_STORAGE_KEY, JSON.stringify({ [lap.circuitId]: lap }));
      return true;
    } catch {
      return false;
    }
  }
}
