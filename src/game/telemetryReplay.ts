export interface ReplayCarPose {
  id: string;
  x: number;
  y: number;
  z: number;
  heading: number;
}

export interface ReplayFrame {
  tMs: number;
  lap: number;
  speedKmh: number;
  gear: number;
  rpm: number;
  throttle: number;
  brake: number;
  drs: boolean;
  ers: boolean;
  steer: number;
  player: ReplayCarPose;
  cars: ReplayCarPose[];
}

export interface TelemetrySample {
  tMs: number;
  speedKmh: number;
  throttle: number;
  brake: number;
  gear: number;
  lap: number;
}

const MAX_REPLAY_FRAMES = 3600; // ~4 minutes at 15 Hz
const RECORD_INTERVAL_MS = 66;

export class ReplayRecorder {
  public frames: ReplayFrame[] = [];
  private lastRecordedMs = -Infinity;

  public reset(): void {
    this.frames = [];
    this.lastRecordedMs = -Infinity;
  }

  public record(frame: ReplayFrame): void {
    if (frame.tMs - this.lastRecordedMs < RECORD_INTERVAL_MS && this.frames.length > 0) {
      return;
    }
    this.lastRecordedMs = frame.tMs;
    this.frames.push(frame);
    if (this.frames.length > MAX_REPLAY_FRAMES) {
      this.frames.shift();
    }
  }

  public getDurationMs(): number {
    if (this.frames.length === 0) return 0;
    return Math.max(0, this.frames[this.frames.length - 1].tMs - this.frames[0].tMs);
  }
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpAngle(a: number, b: number, t: number): number {
  const diff = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + diff * t;
}

export function sampleReplayFrame(frames: ReplayFrame[], timeMs: number): ReplayFrame | null {
  const n = frames.length;
  if (n === 0) return null;
  if (n === 1 || timeMs <= frames[0].tMs) return frames[0];
  if (timeMs >= frames[n - 1].tMs) return frames[n - 1];

  // Binary search enclosing frame pair
  let lo = 0;
  let hi = n - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].tMs <= timeMs) lo = mid;
    else hi = mid;
  }

  const a = frames[lo];
  const b = frames[hi];
  const span = Math.max(1, b.tMs - a.tMs);
  const t = Math.max(0, Math.min(1, (timeMs - a.tMs) / span));

  const cars: ReplayCarPose[] = a.cars.map((poseA) => {
    const poseB = b.cars.find((c) => c.id === poseA.id);
    if (!poseB) return poseA;
    return {
      id: poseA.id,
      x: lerp(poseA.x, poseB.x, t),
      y: lerp(poseA.y, poseB.y, t),
      z: lerp(poseA.z, poseB.z, t),
      heading: lerpAngle(poseA.heading, poseB.heading, t),
    };
  });

  return {
    tMs: timeMs,
    lap: a.lap,
    speedKmh: lerp(a.speedKmh, b.speedKmh, t),
    gear: a.gear,
    rpm: lerp(a.rpm, b.rpm, t),
    throttle: lerp(a.throttle, b.throttle, t),
    brake: lerp(a.brake, b.brake, t),
    drs: a.drs,
    ers: a.ers,
    steer: lerp(a.steer, b.steer, t),
    player: {
      id: a.player.id,
      x: lerp(a.player.x, b.player.x, t),
      y: lerp(a.player.y, b.player.y, t),
      z: lerp(a.player.z, b.player.z, t),
      heading: lerpAngle(a.player.heading, b.player.heading, t),
    },
    cars,
  };
}

export function computeTelemetrySeries(frames: ReplayFrame[], maxSamples = 160): TelemetrySample[] {
  if (frames.length === 0) return [];
  if (frames.length <= maxSamples) {
    return frames.map((f) => ({
      tMs: f.tMs,
      speedKmh: Math.round(f.speedKmh),
      throttle: f.throttle,
      brake: f.brake,
      gear: f.gear,
      lap: f.lap,
    }));
  }
  const out: TelemetrySample[] = [];
  const step = (frames.length - 1) / Math.max(1, maxSamples - 1);
  for (let i = 0; i < maxSamples; i++) {
    const f = frames[Math.round(i * step)];
    out.push({
      tMs: f.tMs,
      speedKmh: Math.round(f.speedKmh),
      throttle: f.throttle,
      brake: f.brake,
      gear: f.gear,
      lap: f.lap,
    });
  }
  return out;
}
