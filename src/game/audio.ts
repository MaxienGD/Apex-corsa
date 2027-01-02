// Procedural Web Audio API 2026 F1 V6 Hybrid Turbo synthesizer & SFX engine
// Features dedicated Mercedes-AMG W17 (M17 E Performance) acoustic profile:
// raw un-baffled turbo whistle (no MGU-H), soaring 350 kW MGU-K electric whine,
// regenerative braking drone, ignition-cut upshift cracks, raspy rev-matched
// downshift barks, lift-off wastegate flutter/chirps, and overrun exhaust pops.

import {
  AudioSettings,
  clampAudioSettings,
  DEFAULT_AUDIO_SETTINGS,
  EngineType,
  TurboConfig,
} from './audioSettings';

export const BG_MUSIC_URL = '/assets/aistudio/ikoliks_aj-upbeat-upbeat-music-628248_3831190f.mp3';

export type EngineProfile = 'w17' | 'standard';

interface EngineAcousticSpec {
  baseIdle: number;
  baseRange: number;
  osc2Ratio: number;
  osc3Ratio: number;
  filterBase: number;
  filterRange: number;
  filterQ: number;
  raspBase: number;
  raspMult: number;
  iceGainScale: number;
  mgukScale: number;
  regenScale: number;
  shiftBaseFreq: number;
  shiftPopScale: number;
  downshiftBaseFreq: number;
  downshiftPeakFreq: number;
  popRateMin: number;
}

const ENGINE_SPECS: Record<EngineType, EngineAcousticSpec> = {
  v6: {
    baseIdle: 78,
    baseRange: 295,
    osc2Ratio: 1.995,
    osc3Ratio: 1.498,
    filterBase: 420,
    filterRange: 1850,
    filterQ: 3.2,
    raspBase: 0.14,
    raspMult: 1.0,
    iceGainScale: 1.0,
    mgukScale: 1.0,
    regenScale: 1.0,
    shiftBaseFreq: 210,
    shiftPopScale: 1.0,
    downshiftBaseFreq: 120,
    downshiftPeakFreq: 240,
    popRateMin: 0.16,
  },
  v8: {
    baseIdle: 108,
    baseRange: 425,
    osc2Ratio: 2.002,
    osc3Ratio: 2.501,
    filterBase: 640,
    filterRange: 2550,
    filterQ: 4.1,
    raspBase: 0.24,
    raspMult: 1.25,
    iceGainScale: 1.04,
    mgukScale: 0.35,
    regenScale: 0.4,
    shiftBaseFreq: 255,
    shiftPopScale: 1.15,
    downshiftBaseFreq: 165,
    downshiftPeakFreq: 355,
    popRateMin: 0.14,
  },
  v10: {
    baseIdle: 138,
    baseRange: 545,
    osc2Ratio: 1.5,
    osc3Ratio: 2.004,
    filterBase: 860,
    filterRange: 3250,
    filterQ: 4.8,
    raspBase: 0.31,
    raspMult: 1.42,
    iceGainScale: 1.1,
    mgukScale: 0.18,
    regenScale: 0.22,
    shiftBaseFreq: 310,
    shiftPopScale: 1.28,
    downshiftBaseFreq: 205,
    downshiftPeakFreq: 445,
    popRateMin: 0.11,
  },
  v12: {
    baseIdle: 166,
    baseRange: 640,
    osc2Ratio: 1.503,
    osc3Ratio: 3.002,
    filterBase: 980,
    filterRange: 3650,
    filterQ: 3.9,
    raspBase: 0.34,
    raspMult: 1.55,
    iceGainScale: 1.12,
    mgukScale: 0.1,
    regenScale: 0.12,
    shiftBaseFreq: 355,
    shiftPopScale: 1.35,
    downshiftBaseFreq: 235,
    downshiftPeakFreq: 520,
    popRateMin: 0.1,
  },
};

const TURBO_COUNT_MAP: Record<TurboConfig, 1 | 2 | 3 | 4> = {
  single: 1,
  double: 2,
  triple: 3,
  quad: 4,
};

export class F1AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  // Core ICE V6 layers
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineOsc3: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineRaspFilter: BiquadFilterNode | null = null;
  private engineRaspGain: GainNode | null = null;
  private engineDrive: WaveShaperNode | null = null;
  private engineGain: GainNode | null = null;
  private shiftCutGain: GainNode | null = null;

  // Free-spinning turbocharger layers (supports Single / Double / Triple / Quad spool harmonics)
  private turboOsc: OscillatorNode | null = null;
  private turboOsc2: OscillatorNode | null = null;
  private turboOsc3: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;
  private turboGain2: GainNode | null = null;
  private turboGain3: GainNode | null = null;
  private turboNoise: AudioBufferSourceNode | null = null;
  private turboNoiseFilter: BiquadFilterNode | null = null;
  private turboNoiseGain: GainNode | null = null;

  // 350 kW MGU-K electric motor (acceleration whine + braking regen drone)
  private mgukOsc1: OscillatorNode | null = null;
  private mgukOsc2: OscillatorNode | null = null;
  private mgukGain: GainNode | null = null;
  private regenOsc: OscillatorNode | null = null;
  private regenGain: GainNode | null = null;

  // Tire scrub / kerb / wind
  private screechNoise: AudioBufferSourceNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;
  private screechGain: GainNode | null = null;

  // Wet-weather spray hiss & carbon floor/undertray water slap
  private wetHissNoise: AudioBufferSourceNode | null = null;
  private wetHissFilter: BiquadFilterNode | null = null;
  private wetHissGain: GainNode | null = null;
  private undertrayNoise: AudioBufferSourceNode | null = null;
  private undertrayFilter: BiquadFilterNode | null = null;
  private undertrayGain: GainNode | null = null;
  private slapPhase = 0;

  // State tracking for transient lift-off chirps & overrun pops
  private profile: EngineProfile = 'standard';
  private settings: AudioSettings = { ...DEFAULT_AUDIO_SETTINGS };
  private prevThrottle = 0;
  private prevBrake = 0;
  private boostState = 0;
  private lastFlutterTime = 0;
  private lastPopTime = 0;
  private lastShiftTime = 0;

  private bgMusic: HTMLAudioElement | null = null;
  private muted = false;
  private musicMuted = false;
  private musicMode: 'title' | 'playing' | 'paused' | 'gameover' = 'title';
  private initialized = false;
  private launchRevStop: (() => void) | null = null;

  constructor() {
    if (typeof document !== 'undefined' && typeof Audio !== 'undefined') {
      const music = new Audio(BG_MUSIC_URL);
      music.loop = true;
      music.preload = 'auto';
      music.volume = 0.34;
      music.setAttribute('playsinline', 'true');
      music.dataset.bgMusic = 'true';
      music.style.display = 'none';
      document.body.appendChild(music);
      this.bgMusic = music;
    }
  }

  public setTeamProfile(teamId: string): void {
    this.profile = teamId === 'silver' ? 'w17' : 'standard';
  }

  public getTeamProfile(): EngineProfile {
    return this.profile;
  }

  public setAudioSettings(partial: Partial<AudioSettings>): void {
    this.settings = clampAudioSettings(partial, this.settings);
  }

  public getAudioSettings(): AudioSettings {
    return { ...this.settings };
  }

  private createDriveCurve(amount: number): Float32Array<ArrayBuffer> {
    const n = 512;
    const curve = new Float32Array(new ArrayBuffer(n * 4));
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = ((3 + amount) * x * Math.PI * 0.25) / (Math.PI * 0.5 + amount * Math.abs(x));
    }
    return curve;
  }

  public unlock(): void {
    this.startMusicIfAllowed();
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.34;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Shared white noise buffer for turbo air, overrun pops, tire scrub & shifts
      const bufSize = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;

      // Dedicated ignition-cut gate so upshifts snap crisply
      const shiftCutGain = ctx.createGain();
      shiftCutGain.gain.value = 1.0;
      shiftCutGain.connect(master);
      this.shiftCutGain = shiftCutGain;

      // === V6 ICE Multi-Harmonic Grit Synth ===
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 650;
      engineFilter.Q.value = 3.4;

      const engineDrive = ctx.createWaveShaper();
      engineDrive.curve = this.createDriveCurve(16);
      engineDrive.oversample = '2x';

      const engineGain = ctx.createGain();
      engineGain.gain.value = 0.0;

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 110;

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 220;

      // Fifth-order / odd firing harmonic adds raw 1.6L V6 metallic rasp
      const osc3 = ctx.createOscillator();
      osc3.type = 'sawtooth';
      osc3.frequency.value = 165;

      const raspFilter = ctx.createBiquadFilter();
      raspFilter.type = 'bandpass';
      raspFilter.frequency.value = 980;
      raspFilter.Q.value = 2.6;

      const raspGain = ctx.createGain();
      raspGain.gain.value = 0.35;

      osc1.connect(engineDrive);
      osc2.connect(engineDrive);
      engineDrive.connect(engineFilter);
      engineFilter.connect(engineGain);

      osc3.connect(raspFilter);
      raspFilter.connect(raspGain);
      raspGain.connect(engineGain);

      engineGain.connect(shiftCutGain);

      osc1.start();
      osc2.start();
      osc3.start();

      this.engineOsc1 = osc1;
      this.engineOsc2 = osc2;
      this.engineOsc3 = osc3;
      this.engineFilter = engineFilter;
      this.engineRaspFilter = raspFilter;
      this.engineRaspGain = raspGain;
      this.engineDrive = engineDrive;
      this.engineGain = engineGain;

      // === Free-Spinning Turbocharger Bank (Single / Double / Triple / Quad Whistle + Spool Rush) ===
      const turboOsc = ctx.createOscillator();
      turboOsc.type = 'sine';
      turboOsc.frequency.value = 1600;
      const turboGain = ctx.createGain();
      turboGain.gain.value = 0;
      turboOsc.connect(turboGain);
      turboGain.connect(master);
      turboOsc.start();
      this.turboOsc = turboOsc;
      this.turboGain = turboGain;

      const turboOsc2 = ctx.createOscillator();
      turboOsc2.type = 'triangle';
      turboOsc2.frequency.value = 2100;
      const turboGain2 = ctx.createGain();
      turboGain2.gain.value = 0;
      turboOsc2.connect(turboGain2);
      turboGain2.connect(master);
      turboOsc2.start();
      this.turboOsc2 = turboOsc2;
      this.turboGain2 = turboGain2;

      const turboOsc3 = ctx.createOscillator();
      turboOsc3.type = 'sine';
      turboOsc3.frequency.value = 2800;
      const turboGain3 = ctx.createGain();
      turboGain3.gain.value = 0;
      turboOsc3.connect(turboGain3);
      turboGain3.connect(master);
      turboOsc3.start();
      this.turboOsc3 = turboOsc3;
      this.turboGain3 = turboGain3;

      const turboNoise = ctx.createBufferSource();
      turboNoise.buffer = buf;
      turboNoise.loop = true;
      const turboNoiseFilter = ctx.createBiquadFilter();
      turboNoiseFilter.type = 'bandpass';
      turboNoiseFilter.frequency.value = 2600;
      turboNoiseFilter.Q.value = 3.2;
      const turboNoiseGain = ctx.createGain();
      turboNoiseGain.gain.value = 0;
      turboNoise.connect(turboNoiseFilter);
      turboNoiseFilter.connect(turboNoiseGain);
      turboNoiseGain.connect(master);
      turboNoise.start();
      this.turboNoise = turboNoise;
      this.turboNoiseFilter = turboNoiseFilter;
      this.turboNoiseGain = turboNoiseGain;

      // === 350 kW MGU-K Electric Whine & Braking Regen Drone ===
      const mgukOsc1 = ctx.createOscillator();
      mgukOsc1.type = 'sine';
      mgukOsc1.frequency.value = 480;
      const mgukOsc2 = ctx.createOscillator();
      mgukOsc2.type = 'triangle';
      mgukOsc2.frequency.value = 960;
      const mgukGain = ctx.createGain();
      mgukGain.gain.value = 0;
      mgukOsc1.connect(mgukGain);
      mgukOsc2.connect(mgukGain);
      mgukGain.connect(master);
      mgukOsc1.start();
      mgukOsc2.start();
      this.mgukOsc1 = mgukOsc1;
      this.mgukOsc2 = mgukOsc2;
      this.mgukGain = mgukGain;

      const regenOsc = ctx.createOscillator();
      regenOsc.type = 'triangle';
      regenOsc.frequency.value = 220;
      const regenFilter = ctx.createBiquadFilter();
      regenFilter.type = 'lowpass';
      regenFilter.frequency.value = 620;
      const regenGain = ctx.createGain();
      regenGain.gain.value = 0;
      regenOsc.connect(regenFilter);
      regenFilter.connect(regenGain);
      regenGain.connect(master);
      regenOsc.start();
      this.regenOsc = regenOsc;
      this.regenGain = regenGain;

      // === Tire scrub / gravel / kerb noise loop ===
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      noise.loop = true;

      const screechFilter = ctx.createBiquadFilter();
      screechFilter.type = 'bandpass';
      screechFilter.frequency.value = 1400;
      screechFilter.Q.value = 4.5;

      const screechGain = ctx.createGain();
      screechGain.gain.value = 0;

      noise.connect(screechFilter);
      screechFilter.connect(screechGain);
      screechGain.connect(master);
      noise.start();

      this.screechNoise = noise;
      this.screechFilter = screechFilter;
      this.screechGain = screechGain;

      // === Wet asphalt tire hiss (high-mid roaring water spray + wake surge) ===
      const wetHiss = ctx.createBufferSource();
      wetHiss.buffer = buf;
      wetHiss.loop = true;
      const wetHissFilter = ctx.createBiquadFilter();
      wetHissFilter.type = 'bandpass';
      wetHissFilter.frequency.value = 2600;
      wetHissFilter.Q.value = 0.85;
      const wetHissGain = ctx.createGain();
      wetHissGain.gain.value = 0;
      wetHiss.connect(wetHissFilter);
      wetHissFilter.connect(wetHissGain);
      wetHissGain.connect(master);
      wetHiss.start();
      this.wetHissNoise = wetHiss;
      this.wetHissFilter = wetHissFilter;
      this.wetHissGain = wetHissGain;

      // === Undertray / floor water slap (low-mid hollow watery rush over puddles) ===
      const undertray = ctx.createBufferSource();
      undertray.buffer = buf;
      undertray.loop = true;
      const undertrayFilter = ctx.createBiquadFilter();
      undertrayFilter.type = 'bandpass';
      undertrayFilter.frequency.value = 460;
      undertrayFilter.Q.value = 1.6;
      const undertrayGain = ctx.createGain();
      undertrayGain.gain.value = 0;
      undertray.connect(undertrayFilter);
      undertrayFilter.connect(undertrayGain);
      undertrayGain.connect(master);
      undertray.start();
      this.undertrayNoise = undertray;
      this.undertrayFilter = undertrayFilter;
      this.undertrayGain = undertrayGain;

      this.initialized = true;
    } catch {
      // Ignore blocked audio contexts gracefully
    }
  }

  private getTargetMusicVolume(): number {
    if (this.muted || this.musicMuted) return 0;
    if (this.musicMode === 'title') return 0.36;
    if (this.musicMode === 'playing') return 0.24;
    if (this.musicMode === 'paused') return 0.14;
    return 0.3;
  }

  private applyMusicVolume(): void {
    if (!this.bgMusic) return;
    this.bgMusic.muted = this.muted || this.musicMuted;
    this.bgMusic.volume = this.getTargetMusicVolume();
  }

  private startMusicIfAllowed(): void {
    if (!this.bgMusic) return;
    this.applyMusicVolume();
    if (this.muted || this.musicMuted) return;
    if (this.bgMusic.paused) {
      const p = this.bgMusic.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          // Autoplay blocked until direct user interaction — ignore silently
        });
      }
    }
  }

  public setMusicMode(mode: 'title' | 'playing' | 'paused' | 'gameover'): void {
    this.musicMode = mode;
    this.applyMusicVolume();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.34, this.ctx.currentTime, 0.04);
    }
    this.applyMusicVolume();
    if (!muted && !this.musicMuted) {
      this.startMusicIfAllowed();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMusicMuted(muted: boolean): void {
    this.musicMuted = muted;
    this.applyMusicVolume();
    if (!muted && !this.muted) {
      this.startMusicIfAllowed();
    }
  }

  public isMusicMuted(): boolean {
    return this.musicMuted;
  }

  private silenceContinuousLayers(now: number, tc: number): void {
    const gains = [
      this.engineGain,
      this.turboGain,
      this.turboGain2,
      this.turboGain3,
      this.turboNoiseGain,
      this.mgukGain,
      this.regenGain,
      this.screechGain,
      this.wetHissGain,
      this.undertrayGain,
    ];
    for (const g of gains) {
      if (g) {
        g.gain.cancelScheduledValues(now);
        g.gain.setTargetAtTime(0, now, tc);
      }
    }
    if (this.shiftCutGain) {
      this.shiftCutGain.gain.cancelScheduledValues(now);
      this.shiftCutGain.gain.setTargetAtTime(1, now, 0.02);
    }
  }

  public updateTelemetry(
    rpm: number,
    throttle: number,
    slip: number,
    onKerb: boolean,
    active: boolean,
    brake = 0,
    speedRatio = 0,
    ersActive = false,
    wetIntensity = 0,
    inSpray = 0
  ): void {
    if (
      !this.initialized ||
      !this.ctx ||
      !this.engineOsc1 ||
      !this.engineOsc2 ||
      !this.engineOsc3 ||
      !this.engineGain ||
      !this.engineFilter
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    if (!active) {
      this.silenceContinuousLayers(now, 0.05);
      this.prevThrottle = 0;
      this.prevBrake = 0;
      this.boostState = 0;
      return;
    }

    const isW17 = this.profile === 'w17';
    const spec = ENGINE_SPECS[this.settings.engineType];
    const pitchMult = this.settings.exhaustPitch;
    const turboCount = TURBO_COUNT_MAP[this.settings.turboConfig];
    const turboScale = 1 + (turboCount - 1) * 0.42;
    const clampedRpm = Math.max(0, Math.min(1.08, rpm));
    const clampedThr = Math.max(0, Math.min(1, throttle));
    const clampedBrk = Math.max(0, Math.min(1, brake));
    const clampedSpd = Math.max(0, Math.min(1.15, speedRatio));

    // Smooth free-spinning turbo boost spool (multi-turbo spools faster and screams louder)
    const targetBoost = clampedThr * (0.45 + clampedRpm * 0.65);
    const spoolUp = 0.14 + (turboCount - 1) * 0.035;
    const spoolRate = targetBoost > this.boostState ? spoolUp : 0.05;
    this.boostState += (targetBoost - this.boostState) * spoolRate;

    // Detect sharp lift-off or braking entry for authentic un-baffled wastegate flutter chirp
    const throttleDrop = this.prevThrottle - clampedThr;
    const hardLift = throttleDrop > 0.34 && this.boostState > 0.32;
    const brakeEntry = clampedBrk > 0.35 && this.prevBrake < 0.2 && clampedSpd > 0.22;
    if ((hardLift || brakeEntry) && now - this.lastFlutterTime > 0.38) {
      this.playWastegateFlutter(Math.min(1.3, (this.boostState + clampedBrk * 0.35) * (0.85 + turboCount * 0.15)));
      this.lastFlutterTime = now;
    }

    // Random raspy exhaust overrun pops while braking / stopping / lifting off at mid-high RPM
    const overrun = (clampedBrk > 0.22 || (clampedThr < 0.08 && clampedSpd > 0.18)) && clampedRpm > 0.28;
    const popIntervalBase = isW17 ? spec.popRateMin * 0.72 : spec.popRateMin;
    if (overrun && now - this.lastPopTime > popIntervalBase + Math.random() * 0.16) {
      this.playOverrunPop((0.32 + clampedBrk * 0.5 + clampedRpm * 0.28) * spec.shiftPopScale);
      this.lastPopTime = now;
    }

    this.prevThrottle = clampedThr;
    this.prevBrake = clampedBrk;

    // === 1. ICE Pitch & Raw Rasp (V6 / V8 / V10 / V12 scaled by Exhaust Pitch setting) ===
    const w17PitchBoost = isW17 ? 1.1 : 1.0;
    const baseFreq = (spec.baseIdle + clampedRpm * spec.baseRange) * w17PitchBoost * pitchMult;
    this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.024);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * spec.osc2Ratio, now, 0.024);
    this.engineOsc3.frequency.setTargetAtTime(baseFreq * spec.osc3Ratio, now, 0.026);

    const wet = Math.max(0, Math.min(1, wetIntensity));
    const wakeSpray = Math.max(0, Math.min(1, inSpray));
    // Dampen harsh upper exhaust bark slightly under heavy rain so wet acoustics feel thick & muffled
    const wetMuffle = 1 - wet * 0.38;

    const filterCutoff =
      (spec.filterBase + clampedRpm * spec.filterRange + clampedThr * (isW17 ? 880 : 580) - clampedBrk * 240) *
      (0.85 + pitchMult * 0.18) *
      wetMuffle;
    this.engineFilter.frequency.setTargetAtTime(Math.max(240, filterCutoff), now, 0.032);
    this.engineFilter.Q.setTargetAtTime((isW17 ? spec.filterQ + 0.8 : spec.filterQ) * (1 - wet * 0.25), now, 0.04);

    if (this.engineRaspFilter && this.engineRaspGain) {
      this.engineRaspFilter.frequency.setTargetAtTime(
        (680 + clampedRpm * 2200) * (0.8 + pitchMult * 0.22) * (1 - wet * 0.2),
        now,
        0.03
      );
      const raspLevel =
        ((isW17 ? spec.raspBase + 0.12 : spec.raspBase) +
          clampedThr * (isW17 ? 0.2 : 0.11) * spec.raspMult +
          clampedBrk * (isW17 ? 0.14 : 0.07)) *
        (1 - wet * 0.32);
      this.engineRaspGain.gain.setTargetAtTime(Math.min(0.65, raspLevel), now, 0.03);
    }

    const iceGain =
      ((isW17 ? 0.13 : 0.11) +
        clampedThr * (isW17 ? 0.16 : 0.14) +
        clampedRpm * (isW17 ? 0.095 : 0.08) +
        clampedBrk * 0.045) *
      spec.iceGainScale *
      (1 - wet * 0.14);
    this.engineGain.gain.setTargetAtTime(iceGain, now, 0.032);

    // === 2. Free-Spinning Multi-Turbo Whistle & Air Spool (Single / Double / Triple / Quad) ===
    const turboBaseFreq = ((isW17 ? 1550 : 1280) + this.boostState * (isW17 ? 3250 : 2100) + clampedRpm * 750) * (0.82 + pitchMult * 0.22);
    const baseTurboVol = (isW17 ? 0.085 : 0.036) * this.boostState * (0.35 + clampedRpm * 0.65) * Math.min(1.5, turboScale * 0.85);
    if (this.turboOsc && this.turboGain) {
      this.turboOsc.frequency.setTargetAtTime(turboBaseFreq, now, 0.038);
      this.turboGain.gain.setTargetAtTime(baseTurboVol, now, 0.04);
    }
    if (this.turboOsc2 && this.turboGain2) {
      const twinActive = turboCount >= 2;
      const freq2 = turboCount >= 4 ? turboBaseFreq * 1.185 : turboBaseFreq * 1.045;
      const vol2 = twinActive ? baseTurboVol * (turboCount === 2 ? 0.68 : 0.78) : 0;
      this.turboOsc2.frequency.setTargetAtTime(freq2, now, 0.036);
      this.turboGain2.gain.setTargetAtTime(vol2, now, 0.04);
    }
    if (this.turboOsc3 && this.turboGain3) {
      const triActive = turboCount >= 3;
      const freq3 = turboCount >= 4 ? turboBaseFreq * 1.49 : turboBaseFreq * 1.26;
      const vol3 = triActive ? baseTurboVol * (turboCount === 3 ? 0.56 : 0.74) : 0;
      this.turboOsc3.frequency.setTargetAtTime(freq3, now, 0.034);
      this.turboGain3.gain.setTargetAtTime(vol3, now, 0.04);
    }
    if (this.turboNoiseFilter && this.turboNoiseGain) {
      const rushFreq = ((isW17 ? 2200 : 1750) + this.boostState * (2800 + (turboCount - 1) * 420)) * (0.85 + pitchMult * 0.16);
      const rushVol = (isW17 ? 0.075 : 0.028) * this.boostState * (0.25 + clampedThr * 0.75) * turboScale;
      this.turboNoiseFilter.frequency.setTargetAtTime(rushFreq, now, 0.045);
      this.turboNoiseFilter.Q.setTargetAtTime(3.2 + (turboCount - 1) * 0.75, now, 0.05);
      this.turboNoiseGain.gain.setTargetAtTime(Math.min(0.18, rushVol), now, 0.045);
    }

    // === 3. 350 kW MGU-K Electric Whine (Acceleration) & Regen Drone (Braking/Stopping) ===
    if (this.mgukOsc1 && this.mgukOsc2 && this.mgukGain) {
      const eFreq = (isW17 ? 340 : 290) + clampedSpd * (isW17 ? 1680 : 1120) + (ersActive ? 280 : 0);
      const deployAmt = clampedThr * (0.28 + clampedSpd * 0.72) + (ersActive ? 0.52 : 0);
      const eVol = Math.min(isW17 ? 0.11 : 0.045, deployAmt * (isW17 ? 0.075 : 0.032)) * spec.mgukScale;
      this.mgukOsc1.frequency.setTargetAtTime(eFreq, now, 0.035);
      this.mgukOsc2.frequency.setTargetAtTime(eFreq * 2.02, now, 0.035);
      this.mgukGain.gain.setTargetAtTime(eVol, now, 0.04);
    }

    if (this.regenOsc && this.regenGain) {
      const regenActive = Math.max(clampedBrk, clampedThr < 0.06 && clampedSpd > 0.12 ? 0.45 : 0);
      const rFreq = 135 + clampedSpd * (isW17 ? 420 : 290);
      const rVol = regenActive * clampedSpd * (isW17 ? 0.14 : 0.06) * spec.regenScale;
      this.regenOsc.frequency.setTargetAtTime(rFreq, now, 0.04);
      this.regenGain.gain.setTargetAtTime(rVol, now, 0.045);
    }

    // === 4. Tire Scrub / Braking Lock / Kerb Rumble (scaled by Tire Squeal Intensity) ===
    if (this.screechGain && this.screechFilter) {
      const brakeScrub = clampedBrk * clampedSpd * (wet > 0.2 ? 0.04 : 0.065);
      const rawNoise = Math.min(0.2, slip * (wet > 0.2 ? 0.08 : 0.14) + brakeScrub + (onKerb ? 0.095 : 0));
      const squealScale = this.settings.tireSquealIntensity;
      this.screechFilter.frequency.setTargetAtTime(
        onKerb ? 235 : 1420 + slip * 480 + brakeScrub * 1800,
        now,
        0.04
      );
      this.screechGain.gain.setTargetAtTime(Math.min(0.32, rawNoise * squealScale), now, 0.04);
    }

    // === 5. Wet Tire Hiss & Rival Wake Spray Roar ===
    if (this.wetHissGain && this.wetHissFilter) {
      const hissVol = wet * (0.045 + clampedSpd * 0.24 + wakeSpray * 0.18 + slip * 0.09);
      const hissFreq = 1950 + clampedSpd * 1850 + wakeSpray * 650;
      this.wetHissFilter.frequency.setTargetAtTime(hissFreq, now, 0.05);
      this.wetHissGain.gain.setTargetAtTime(Math.min(0.38, hissVol), now, 0.05);
    }

    // === 6. Undertray / Carbon Floor Water Slap & Puddle Surges ===
    if (this.undertrayGain && this.undertrayFilter) {
      this.slapPhase += 0.16 + clampedSpd * 0.42;
      const puddlePulse = 0.65 + 0.35 * Math.sin(this.slapPhase) * Math.sin(this.slapPhase * 0.37);
      const slapVol = wet * clampedSpd * (0.14 + wakeSpray * 0.08 + slip * 0.1) * puddlePulse;
      const slapFreq = 320 + clampedSpd * 340 + puddlePulse * 140;
      this.undertrayFilter.frequency.setTargetAtTime(slapFreq, now, 0.04);
      this.undertrayGain.gain.setTargetAtTime(Math.min(0.26, slapVol), now, 0.045);
    }
  }

  public stopLaunchRev(): void {
    if (this.launchRevStop) {
      const fn = this.launchRevStop;
      this.launchRevStop = null;
      fn();
    }
  }

  public stopEngineAudio(immediate = false): void {
    this.stopLaunchRev();
    if (!this.initialized || !this.ctx) return;
    this.silenceContinuousLayers(this.ctx.currentTime, immediate ? 0.015 : 0.05);
    this.boostState = 0;
    this.prevThrottle = 0;
    this.prevBrake = 0;
  }

  private playWastegateFlutter(intensity: number): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted || !this.noiseBuffer) return;
    try {
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const isW17 = this.profile === 'w17';
      const turboCount = TURBO_COUNT_MAP[this.settings.turboConfig];
      const pulses = (isW17 ? 3 : 1) + turboCount;
      for (let i = 0; i < pulses; i++) {
        const t = now + i * (isW17 ? 0.044 : 0.052);
        const amp = Math.min(0.22, intensity * (isW17 ? 0.13 : 0.065) * (0.85 + turboCount * 0.14) * Math.pow(0.72, i));

        // Airy turbo flutter chirp
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.value = isW17 ? 6.2 : 4.2;
        bp.frequency.setValueAtTime(((isW17 ? 3100 : 2300) + (turboCount - 1) * 280) - i * 240, t);
        bp.frequency.exponentialRampToValueAtTime(((isW17 ? 1850 : 1500) + (turboCount - 1) * 180) - i * 160, t + 0.045);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(amp, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);

        src.connect(bp);
        bp.connect(g);
        g.connect(this.masterGain);
        src.start(t);
        src.stop(t + 0.065);
      }
    } catch {
      // ignore flutter synthesis error
    }
  }

  private playOverrunPop(intensity: number): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted || !this.noiseBuffer) return;
    const popVol = this.settings.shiftPopVolume;
    if (popVol <= 0.01) return;
    try {
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const isW17 = this.profile === 'w17';

      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(
        (isW17 ? 720 + Math.random() * 520 : 560 + Math.random() * 380) * (0.85 + this.settings.exhaustPitch * 0.18),
        now
      );
      bp.Q.value = 1.9;

      const g = ctx.createGain();
      const vol = Math.min(0.36, intensity * (isW17 ? 0.16 : 0.09) * popVol);
      g.gain.setValueAtTime(Math.max(0.001, vol), now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.058);

      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.068);
    } catch {
      // ignore pop error
    }
  }

  public playUpshift(_gear?: number): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastShiftTime < 0.07) return;
    this.lastShiftTime = now;
    const isW17 = this.profile === 'w17';
    const spec = ENGINE_SPECS[this.settings.engineType];
    const popVol = this.settings.shiftPopVolume;

    // Crisp 35ms ignition cut on the continuous engine voice
    if (this.shiftCutGain) {
      this.shiftCutGain.gain.cancelScheduledValues(now);
      this.shiftCutGain.gain.setValueAtTime(0.18, now);
      this.shiftCutGain.gain.linearRampToValueAtTime(1.0, now + (isW17 ? 0.055 : 0.045));
    }

    if (popVol <= 0.01) return;

    // Mechanical snap / titanium exhaust bang
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(
      (isW17 ? spec.shiftBaseFreq * 1.24 : spec.shiftBaseFreq) * this.settings.exhaustPitch,
      now
    );
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.082);
    g.gain.setValueAtTime(Math.min(0.45, (isW17 ? 0.27 : 0.17) * spec.shiftPopScale * popVol), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.088);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.095);

    // High-pressure noise crack
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime((isW17 ? 1720 : 1280) * (0.85 + this.settings.exhaustPitch * 0.2), now);
      bp.Q.value = 1.45;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(Math.min(0.44, (isW17 ? 0.26 : 0.14) * spec.shiftPopScale * popVol), now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.068);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.075);
    }
  }

  public playDownshift(gear?: number): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastShiftTime < 0.06) return;
    this.lastShiftTime = now;
    const isW17 = this.profile === 'w17';
    const spec = ENGINE_SPECS[this.settings.engineType];
    const popVol = this.settings.shiftPopVolume;
    if (popVol <= 0.01) return;
    const gBoost = (gear ? Math.max(0.8, 1.32 - gear * 0.07) : 1.0) * this.settings.exhaustPitch;

    // Raspy rev-matched downshift growl / throat blip
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const bp = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    osc1.type = 'sawtooth';
    osc2.type = 'square';
    const startF = (isW17 ? spec.downshiftBaseFreq * 1.15 : spec.downshiftBaseFreq) * gBoost;
    const peakF = (isW17 ? spec.downshiftPeakFreq * 1.25 : spec.downshiftPeakFreq) * gBoost;
    const endF = Math.max(40, startF * 0.65);

    osc1.frequency.setValueAtTime(startF, now);
    osc1.frequency.exponentialRampToValueAtTime(peakF, now + 0.038);
    osc1.frequency.exponentialRampToValueAtTime(endF, now + 0.145);

    osc2.frequency.setValueAtTime(startF * spec.osc3Ratio, now);
    osc2.frequency.exponentialRampToValueAtTime(peakF * spec.osc3Ratio, now + 0.038);
    osc2.frequency.exponentialRampToValueAtTime(endF * spec.osc3Ratio, now + 0.145);

    bp.type = 'bandpass';
    bp.Q.value = isW17 ? 3.8 : 2.6;
    bp.frequency.setValueAtTime(420, now);
    bp.frequency.exponentialRampToValueAtTime(isW17 ? 1450 : 980, now + 0.042);
    bp.frequency.exponentialRampToValueAtTime(340, now + 0.15);

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(Math.min(0.46, (isW17 ? 0.34 : 0.18) * spec.shiftPopScale * popVol), now + 0.022);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc1.connect(bp);
    osc2.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.17);
    osc2.stop(now + 0.17);

    // Exhaust bark crack + subtle turbo chirp on downshift
    this.playOverrunPop((isW17 ? 0.95 : 0.55) * spec.shiftPopScale);
  }

  public playShiftPop(): void {
    this.playUpshift();
  }

  public playCountdownBeep(isGo: boolean): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = isGo ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(isGo ? 880 : 440, now);
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (isGo ? 0.55 : 0.22));
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + (isGo ? 0.58 : 0.24));
  }

  public playImpact(strength: number): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(95, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.16);
    g.gain.setValueAtTime(Math.min(0.32, strength * 0.28), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playFanfare(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const now = this.ctx!.currentTime + idx * 0.1;
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.2, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now);
      osc.stop(now + 0.48);
    });
  }

  public playTransitionWhoosh(toRace = false): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      const duration = toRace ? 0.52 : 0.4;
      const sampleRate = this.ctx.sampleRate;
      const bufferLen = Math.floor(sampleRate * duration);
      const buffer = this.ctx.createBuffer(1, bufferLen, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferLen; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const src = this.ctx.createBufferSource();
      src.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = toRace ? 2.1 : 1.6;
      filter.frequency.setValueAtTime(toRace ? 220 : 280, now);
      filter.frequency.exponentialRampToValueAtTime(toRace ? 1900 : 1200, now + duration * 0.55);
      filter.frequency.exponentialRampToValueAtTime(320, now + duration);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(toRace ? 0.22 : 0.14, now + duration * 0.25);
      g.gain.exponentialRampToValueAtTime(0.001, now + duration);

      src.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      src.start(now);
      src.stop(now + duration + 0.04);
    } catch {
      // ignore audio transition error
    }
  }

  public playLaunchRevSequence(): void {
    this.unlock();
    this.stopLaunchRev();
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    try {
      const ctx = this.ctx;
      const master = this.masterGain;
      const now = ctx.currentTime + 0.02;
      const isW17 = this.profile === 'w17';

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = isW17 ? 4.4 : 3.8;
      filter.frequency.setValueAtTime(520, now);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.001, now);

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      const osc3 = ctx.createOscillator();
      osc3.type = 'sawtooth';
      const raspG = ctx.createGain();
      raspG.gain.value = isW17 ? 0.28 : 0.12;

      const turboOsc = ctx.createOscillator();
      turboOsc.type = 'sine';
      const turboGain = ctx.createGain();
      turboGain.gain.setValueAtTime(0.0, now);

      const mgukOsc = ctx.createOscillator();
      mgukOsc.type = 'sine';
      const mgukGain = ctx.createGain();
      mgukGain.gain.setValueAtTime(0.0, now);

      const spec = ENGINE_SPECS[this.settings.engineType];
      const pitchMult = this.settings.exhaustPitch;
      const turboCount = TURBO_COUNT_MAP[this.settings.turboConfig];
      const turboScale = 1 + (turboCount - 1) * 0.35;
      const popVol = this.settings.shiftPopVolume;

      const setPair = (freq: number, t: number) => {
        const pf = freq * pitchMult;
        osc1.frequency.exponentialRampToValueAtTime(pf, t);
        osc2.frequency.exponentialRampToValueAtTime(pf * spec.osc2Ratio, t);
        osc3.frequency.exponentialRampToValueAtTime(pf * spec.osc3Ratio, t);
        turboOsc.frequency.exponentialRampToValueAtTime(pf * (isW17 ? 9.4 : 4.2 + (turboCount - 1) * 1.15), t);
        mgukOsc.frequency.exponentialRampToValueAtTime(pf * (isW17 ? 3.8 : 2.5), t);
      };

      const startBase = (isW17 ? spec.baseIdle * 1.25 : spec.baseIdle * 1.18) * pitchMult;
      osc1.frequency.setValueAtTime(startBase, now);
      osc2.frequency.setValueAtTime(startBase * spec.osc2Ratio, now);
      osc3.frequency.setValueAtTime(startBase * spec.osc3Ratio, now);
      turboOsc.frequency.setValueAtTime((isW17 ? 1250 : 420) * pitchMult, now);
      mgukOsc.frequency.setValueAtTime(isW17 ? 360 : 280, now);

      // Blip 1
      env.gain.linearRampToValueAtTime(isW17 ? 0.34 : 0.32, now + 0.14);
      filter.frequency.exponentialRampToValueAtTime(Math.max(500, spec.filterBase + spec.filterRange * 0.72), now + 0.16);
      setPair(spec.baseIdle + spec.baseRange * 0.65, now + 0.18);
      turboGain.gain.linearRampToValueAtTime(Math.min(0.22, (isW17 ? 0.085 : 0.045) * turboScale), now + 0.18);
      mgukGain.gain.linearRampToValueAtTime((isW17 ? 0.055 : 0.02) * spec.mgukScale, now + 0.18);
      env.gain.linearRampToValueAtTime(0.09, now + 0.36);
      filter.frequency.exponentialRampToValueAtTime(760, now + 0.36);
      setPair(spec.baseIdle + spec.baseRange * 0.25, now + 0.38);

      // Blip 2
      env.gain.linearRampToValueAtTime(isW17 ? 0.42 : 0.38, now + 0.54);
      filter.frequency.exponentialRampToValueAtTime(Math.max(600, spec.filterBase + spec.filterRange * 0.96), now + 0.56);
      setPair(spec.baseIdle + spec.baseRange * 0.88, now + 0.6);
      turboGain.gain.linearRampToValueAtTime(Math.min(0.26, (isW17 ? 0.12 : 0.075) * turboScale), now + 0.6);
      mgukGain.gain.linearRampToValueAtTime((isW17 ? 0.078 : 0.03) * spec.mgukScale, now + 0.6);
      env.gain.linearRampToValueAtTime(0.11, now + 0.78);
      filter.frequency.exponentialRampToValueAtTime(980, now + 0.78);
      setPair(spec.baseIdle + spec.baseRange * 0.38, now + 0.8);

      // Final screaming launch hold
      env.gain.linearRampToValueAtTime(isW17 ? 0.48 : 0.44, now + 1.04);
      filter.frequency.exponentialRampToValueAtTime(Math.max(800, spec.filterBase + spec.filterRange * 1.15), now + 1.15);
      setPair(spec.baseIdle + spec.baseRange * 1.08, now + 1.38);
      turboGain.gain.linearRampToValueAtTime(Math.min(0.3, (isW17 ? 0.15 : 0.11) * turboScale), now + 1.38);
      mgukGain.gain.linearRampToValueAtTime((isW17 ? 0.1 : 0.045) * spec.mgukScale, now + 1.38);
      env.gain.exponentialRampToValueAtTime(0.001, now + 1.56);
      turboGain.gain.exponentialRampToValueAtTime(0.001, now + 1.56);
      mgukGain.gain.exponentialRampToValueAtTime(0.001, now + 1.56);

      // Exhaust crackle / turbo chirp synced to blip lift-offs
      const crackleLen = Math.floor(ctx.sampleRate * 0.52);
      const crackleBuf = ctx.createBuffer(1, crackleLen, ctx.sampleRate);
      const cd = crackleBuf.getChannelData(0);
      for (let i = 0; i < crackleLen; i++) {
        cd[i] = (Math.random() * 2 - 1) * (1 - i / crackleLen);
      }
      const crackleSrc = ctx.createBufferSource();
      crackleSrc.buffer = crackleBuf;
      const crackleBand = ctx.createBiquadFilter();
      crackleBand.type = 'bandpass';
      crackleBand.frequency.value = isW17 ? 1550 : 1150;
      crackleBand.Q.value = isW17 ? 2.4 : 1.6;
      const crackleGain = ctx.createGain();
      crackleGain.gain.setValueAtTime(0.001, now);
      crackleGain.gain.setValueAtTime(Math.max(0.001, (isW17 ? 0.24 : 0.16) * popVol), now + 0.35);
      crackleGain.gain.exponentialRampToValueAtTime(0.001, now + 0.49);
      crackleGain.gain.setValueAtTime(Math.max(0.001, (isW17 ? 0.28 : 0.2) * popVol), now + 0.77);
      crackleGain.gain.exponentialRampToValueAtTime(0.001, now + 1.16);

      osc1.connect(filter);
      osc2.connect(filter);
      osc3.connect(raspG);
      raspG.connect(filter);
      filter.connect(env);
      env.connect(master);

      turboOsc.connect(turboGain);
      turboGain.connect(master);
      mgukOsc.connect(mgukGain);
      mgukGain.connect(master);

      crackleSrc.connect(crackleBand);
      crackleBand.connect(crackleGain);
      crackleGain.connect(master);

      osc1.start(now);
      osc2.start(now);
      osc3.start(now);
      turboOsc.start(now);
      mgukOsc.start(now);
      crackleSrc.start(now);

      osc1.stop(now + 1.6);
      osc2.stop(now + 1.6);
      osc3.stop(now + 1.6);
      turboOsc.stop(now + 1.6);
      mgukOsc.stop(now + 1.6);
      crackleSrc.stop(now + 1.25);

      this.launchRevStop = () => {
        try {
          const t = ctx.currentTime;
          env.gain.cancelScheduledValues(t);
          env.gain.setTargetAtTime(0.0001, t, 0.015);
          turboGain.gain.cancelScheduledValues(t);
          turboGain.gain.setTargetAtTime(0.0001, t, 0.015);
          mgukGain.gain.cancelScheduledValues(t);
          mgukGain.gain.setTargetAtTime(0.0001, t, 0.015);
          crackleGain.gain.cancelScheduledValues(t);
          crackleGain.gain.setTargetAtTime(0.0001, t, 0.015);
          osc1.stop(t + 0.06);
          osc2.stop(t + 0.06);
          osc3.stop(t + 0.06);
          turboOsc.stop(t + 0.06);
          mgukOsc.stop(t + 0.06);
          crackleSrc.stop(t + 0.06);
        } catch {
          // already stopped
        }
      };
    } catch {
      // ignore launch rev synthesis error
    }
  }

  public playShutterClick(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      const sampleRate = this.ctx.sampleRate;
      const len = Math.floor(sampleRate * 0.085);
      const buf = this.ctx.createBuffer(1, len, sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const env = Math.exp(-i / (sampleRate * 0.012));
        data[i] = (Math.random() * 2 - 1) * env;
      }

      const click1 = this.ctx.createBufferSource();
      click1.buffer = buf;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 1800;
      const g1 = this.ctx.createGain();
      g1.gain.setValueAtTime(0.45, now);
      click1.connect(hp);
      hp.connect(g1);
      g1.connect(this.masterGain);
      click1.start(now);

      const click2 = this.ctx.createBufferSource();
      click2.buffer = buf;
      const g2 = this.ctx.createGain();
      g2.gain.setValueAtTime(0.28, now + 0.055);
      click2.connect(hp);
      hp.connect(g2);
      g2.connect(this.masterGain);
      click2.start(now + 0.055);
    } catch {
      // ignore shutter sound error
    }
  }

  public playWheelGun(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      const bursts = [0, 0.26, 0.56, 0.84];
      for (const offset of bursts) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        const t = now + offset;
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(1020 + Math.random() * 140, t);
        osc.frequency.exponentialRampToValueAtTime(1480, t + 0.09);
        osc.frequency.exponentialRampToValueAtTime(780, t + 0.16);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.09, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.19);
      }
    } catch {
      // ignore wheel gun error
    }
  }

  public previewRevBlip(): void {
    this.unlock();
    this.playLaunchRevSequence();
    if (this.initialized && this.ctx && !this.muted && this.settings.shiftPopVolume > 0.01) {
      const ctx = this.ctx;
      const delayMs = 360;
      window.setTimeout(() => {
        if (this.initialized && !this.muted && ctx.state === 'running') {
          this.playUpshift(3);
          this.playWastegateFlutter(0.75);
        }
      }, delayMs);
    }
  }

  public dispose(): void {
    this.stopLaunchRev();
    try {
      this.engineOsc1?.stop();
      this.engineOsc2?.stop();
      this.engineOsc3?.stop();
      this.turboOsc?.stop();
      this.turboOsc2?.stop();
      this.turboOsc3?.stop();
      this.turboNoise?.stop();
      this.mgukOsc1?.stop();
      this.mgukOsc2?.stop();
      this.regenOsc?.stop();
      this.screechNoise?.stop();
      this.wetHissNoise?.stop();
      this.undertrayNoise?.stop();
      void this.ctx?.close();
    } catch {
      // ignore
    }
    if (this.bgMusic) {
      try {
        this.bgMusic.pause();
        this.bgMusic.removeAttribute('src');
        this.bgMusic.load();
        this.bgMusic.remove();
      } catch {
        // ignore
      }
      this.bgMusic = null;
    }
    this.initialized = false;
  }
}
