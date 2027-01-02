export type GameState = 'title' | 'playing' | 'paused' | 'photo' | 'gameover';
export type GameMode = 'race' | 'timetrial';
export type WeatherMode = 'dry' | 'overcast' | 'wet';
export type TimeOfDay = 'sunrise' | 'morning' | 'evening' | 'sunset' | 'night';
export type AssistMode = 'standard' | 'pro';
export type DifficultyMode = 'rookie' | 'pro' | 'alien';
export type CameraMode = 'chase' | 'tcam' | 'cockpit' | 'far';
export type TireCompound = 'soft' | 'medium' | 'hard';
export type CircuitId =
  | 'monza'
  | 'monaco'
  | 'spa'
  | 'silverstone'
  | 'suzuka'
  | 'interlagos'
  | 'montreal'
  | 'singapore'
  | 'mugello'
  | 'nurburgring_gp'
  | 'nurburgring_sprint'
  | 'nurburgring_nordschleife'
  | 'nurburgring_combined'
  | 'nurburgring_sudschleife'
  | 'nurburgring_betonschleife'
  | 'nurburgring_gesamtstrecke';
export type { GraphicIntensity } from './graphicsSettings';
import type { GraphicIntensity } from './graphicsSettings';

export type PaintFinish = 'matte' | 'satin' | 'metallic' | 'gloss';
export type WheelCoverStyle = 'alloy' | 'chrome' | 'dark' | 'chevron' | 'aero';
export type AirboxStyle = 'standard' | 'duracell' | 'yellow' | 'white_band' | 'split' | 'carbon';

export interface TeamLivery {
  id: string;
  name: string;
  chassisCode?: string;
  code: string;
  primary: string;
  secondary: string;
  accent: string;
  wing: string;
  helmet: string;
  visor: string;
  number: number;
  driverName: string;
  driverCode: string;
  metallic: number;
  roughness: number;
  paintFinish?: PaintFinish;
  clearcoat?: number;
  clearcoatRoughness?: number;
  haloColor?: string;
  haloMetal?: boolean;
  rearWingAccent?: string;
  airboxBrand?: 'duracell' | 'none';
  airboxStyle?: AirboxStyle;
  wheelCoverStyle?: WheelCoverStyle;
  noseTipColor?: string;
  mirrorColor?: string;
  wingSpec?: 'modern-2026' | 'ground-effect' | 'classic-2020';
  brandName?: string;
  logoVariant?: 'audi' | 'kick-sauber';
}

export const TEAMS: TeamLivery[] = [
  {
    id: 'rosso',
    name: 'Ferrari SF-26',
    chassisCode: 'SF-26',
    code: 'FER',
    primary: '#e01b22',
    secondary: '#f8fafc',
    accent: '#facc15',
    wing: '#141418',
    helmet: '#f5f5f5',
    visor: '#22d3ee',
    number: 16,
    driverName: 'L. Bellini',
    driverCode: 'BEL',
    metallic: 0.28,
    roughness: 0.16,
    paintFinish: 'gloss',
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    haloColor: '#e01b22',
    airboxStyle: 'white_band',
    wheelCoverStyle: 'aero',
  },
  {
    id: 'papaya',
    name: 'McLaren MCL40',
    chassisCode: 'MCL40',
    code: 'MCL',
    primary: '#ff7a00',
    secondary: '#151820',
    accent: '#38bdf8',
    wing: '#141820',
    helmet: '#fbbf24',
    visor: '#0ea5e9',
    number: 4,
    driverName: 'L. Carter',
    driverCode: 'CAR',
    metallic: 0.22,
    roughness: 0.34,
    paintFinish: 'satin',
    clearcoat: 0.42,
    clearcoatRoughness: 0.24,
    haloColor: '#151820',
    airboxStyle: 'carbon',
    wheelCoverStyle: 'chrome',
  },
  {
    id: 'bull',
    name: 'Red Bull RB22',
    chassisCode: 'RB22',
    code: 'RBR',
    primary: '#0a1f63',
    secondary: '#d90f2b',
    accent: '#ffb800',
    wing: '#07122e',
    rearWingAccent: '#091842',
    helmet: '#1e3a8a',
    visor: '#f59e0b',
    number: 1,
    driverName: 'M. Vermeer',
    driverCode: 'VER',
    metallic: 0.36,
    roughness: 0.22,
    paintFinish: 'gloss',
    clearcoat: 0.94,
    clearcoatRoughness: 0.08,
    haloColor: '#0a1f63',
    airboxStyle: 'yellow',
    noseTipColor: '#ffb800',
    wheelCoverStyle: 'aero',
  },
  {
    id: 'silver',
    name: 'Mercedes W17',
    chassisCode: 'W17',
    code: 'MER',
    primary: '#c8d2dc',
    secondary: '#0e1218',
    accent: '#00d2be',
    wing: '#0e1218',
    helmet: '#00d2be',
    visor: '#38bdf8',
    number: 63,
    driverName: 'G. Mercer',
    driverCode: 'MER',
    metallic: 0.9,
    roughness: 0.18,
    paintFinish: 'metallic',
    clearcoat: 0.85,
    clearcoatRoughness: 0.08,
    haloColor: '#0e1218',
    airboxStyle: 'carbon',
    wheelCoverStyle: 'dark',
  },
  {
    id: 'emerald',
    name: 'Aston Martin AMR26',
    chassisCode: 'AMR26',
    code: 'AMR',
    primary: '#005248',
    secondary: '#0b1716',
    accent: '#bef000',
    wing: '#0d1b19',
    rearWingAccent: '#0284c7',
    helmet: '#bef000',
    visor: '#14b8a6',
    number: 14,
    driverName: 'F. Navarro',
    driverCode: 'NAV',
    metallic: 0.72,
    roughness: 0.19,
    paintFinish: 'metallic',
    clearcoat: 0.9,
    clearcoatRoughness: 0.09,
    haloColor: '#005248',
    airboxStyle: 'standard',
    wheelCoverStyle: 'aero',
  },
  {
    id: 'alpine',
    name: 'Alpine A526',
    chassisCode: 'A526',
    code: 'ALP',
    primary: '#0070dd',
    secondary: '#10141c',
    accent: '#f454a8',
    wing: '#10141c',
    helmet: '#ec4899',
    visor: '#60a5fa',
    number: 10,
    driverName: 'P. Moreau',
    driverCode: 'MOR',
    metallic: 0.64,
    roughness: 0.19,
    paintFinish: 'metallic',
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
    haloColor: '#0070dd',
    mirrorColor: '#f454a8',
    airboxStyle: 'standard',
    wheelCoverStyle: 'aero',
  },
  {
    id: 'heritage',
    name: 'Williams FW48',
    chassisCode: 'FW48',
    code: 'WIL',
    primary: '#0a2f8c',
    secondary: '#08173b',
    accent: '#38bdf8',
    wing: '#08173b',
    airboxBrand: 'duracell',
    airboxStyle: 'duracell',
    helmet: '#e2e8f0',
    visor: '#3b82f6',
    number: 23,
    driverName: 'A. Brooks',
    driverCode: 'BRO',
    metallic: 0.56,
    roughness: 0.15,
    paintFinish: 'gloss',
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    haloColor: '#0a2f8c',
    wheelCoverStyle: 'aero',
  },
  {
    id: 'carbon',
    name: 'Haas VF-26',
    chassisCode: 'VF-26',
    code: 'HAS',
    primary: '#f4f6fa',
    secondary: '#14171c',
    accent: '#e11d2a',
    wing: '#14171c',
    helmet: '#e11d2a',
    visor: '#94a3b8',
    number: 87,
    driverName: 'N. Richter',
    driverCode: 'RIC',
    metallic: 0.16,
    roughness: 0.3,
    paintFinish: 'satin',
    clearcoat: 0.5,
    clearcoatRoughness: 0.2,
    haloColor: '#14171c',
    airboxStyle: 'carbon',
    wheelCoverStyle: 'dark',
  },
  {
    id: 'cobalt',
    name: 'Racing Bulls VCARB 03',
    chassisCode: 'VCARB 03',
    code: 'VRB',
    primary: '#f8fafc',
    secondary: '#0c46c4',
    accent: '#e11d2a',
    wing: '#0a2d7c',
    helmet: '#f8fafc',
    visor: '#38bdf8',
    number: 30,
    driverName: 'Y. Sato',
    driverCode: 'SAT',
    metallic: 0.44,
    roughness: 0.15,
    paintFinish: 'gloss',
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    haloColor: '#0c46c4',
    noseTipColor: '#0c46c4',
    mirrorColor: '#0c46c4',
    airboxStyle: 'standard',
    wheelCoverStyle: 'aero',
  },
  {
    id: 'volt',
    name: 'Audi R26',
    chassisCode: 'R26',
    code: 'AUD',
    primary: '#b4bcc4',
    secondary: '#111318',
    accent: '#e82c1a',
    wing: '#111318',
    helmet: '#e82c1a',
    visor: '#f8fafc',
    number: 27,
    driverName: 'V. Lindholm',
    driverCode: 'LIN',
    metallic: 0.58,
    roughness: 0.48,
    paintFinish: 'matte',
    clearcoat: 0.08,
    clearcoatRoughness: 0.55,
    haloColor: '#111318',
    airboxStyle: 'carbon',
    wheelCoverStyle: 'dark',
  },
  {
    id: 'cadillac',
    name: 'Cadillac MAC-26',
    chassisCode: 'MAC-26',
    code: 'CAD',
    primary: '#f4f6fa',
    secondary: '#101318',
    accent: '#d8e0e8',
    wing: '#101318',
    haloColor: '#e8edf2',
    haloMetal: true,
    helmet: '#f1f5f9',
    visor: '#94a3b8',
    number: 11,
    driverName: 'S. Mercer',
    driverCode: 'MRC',
    metallic: 0.38,
    roughness: 0.2,
    paintFinish: 'gloss',
    clearcoat: 0.92,
    clearcoatRoughness: 0.06,
    airboxStyle: 'split',
    wheelCoverStyle: 'chevron',
  },
  {
    id: 'valkyrie',
    name: 'Valkyrie GP',
    chassisCode: 'VLK-26',
    code: 'VLK',
    primary: '#008f47',
    secondary: '#08327a',
    accent: '#00e676',
    wing: '#071b33',
    rearWingAccent: '#062c54',
    helmet: '#00e676',
    visor: '#0284c7',
    number: 9,
    driverName: 'Rook',
    driverCode: 'ROK',
    metallic: 0.56,
    roughness: 0.24,
    paintFinish: 'metallic',
    clearcoat: 0.94,
    clearcoatRoughness: 0.06,
    haloColor: '#007a3d',
    airboxStyle: 'carbon',
    wheelCoverStyle: 'aero',
  },
];

export const COMPOUND_META: Record<
  TireCompound,
  { label: string; short: string; color: string; grip: number; wearRate: number; optimalMin: number; optimalMax: number }
> = {
  soft: { label: 'Soft', short: 'S', color: '#ef4444', grip: 1.07, wearRate: 1.55, optimalMin: 82, optimalMax: 105 },
  medium: { label: 'Medium', short: 'M', color: '#facc15', grip: 1.0, wearRate: 1.0, optimalMin: 85, optimalMax: 108 },
  hard: { label: 'Hard', short: 'H', color: '#e5e7eb', grip: 0.94, wearRate: 0.65, optimalMin: 88, optimalMax: 112 },
};

export interface StoryRaceContext {
  episodeNumber: number;
  episodeTitle: string;
  chapterTitle: string;
  venueLabel: string;
  visualSceneCue: string;
  playerUsername: string;
  julianTeamId: string;
  viktorTeamId: string;
  playerGridSlot?: number;
  targetPosition?: number;
  atmosphere?: 'day' | 'rain' | 'night';
  neonTheme?: 'jeddah' | 'singapore' | 'vegas' | 'desert' | 'abudhabi';
  performanceDelta?: number; // e.g., -0.04 for slower spec in Ep 6
}

export interface RaceConfig {
  circuitId: CircuitId;
  teamId: string;
  mode: GameMode;
  weather: WeatherMode;
  assists: AssistMode;
  difficulty: DifficultyMode;
  compound: TireCompound;
  laps: number;
  opponentTeamIds?: string[];
  story?: StoryRaceContext;
  timeOfDay?: TimeOfDay;
  dynamicWeather?: boolean;
  ghostEnabled?: boolean;
  modelId?: string;
  racingLine?: boolean;
  safetyCarEnabled?: boolean;
  qualifyingMode?: boolean;
  gridSlotOverride?: number;
  graphicIntensity?: GraphicIntensity;
}

export interface StandingEntry {
  id: string;
  name: string;
  surname: string;
  code: string;
  teamCode: string;
  color: string;
  compound: TireCompound;
  position: number;
  isPlayer: boolean;
  gapText: string;
  relativeGapText: string; // relative to player: "-0.538", "—/—", "+1.138"
  lap: number;
  progress: number;
  bestLapMs: number | null;
  totalTimeMs: number;
  finished: boolean;
  mapX: number;
  mapZ: number;
}

export interface SectorFlash {
  sector: 1 | 2 | 3;
  timeMs: number;
  deltaMs: number | null;
  status: 'purple' | 'green' | 'yellow';
  expiresAt: number;
}

export interface HudSnapshot {
  speedKmh: number;
  gear: number; // 0 = N, -1 = R, 1..8
  rpm: number; // 0..1
  throttle: number; // 0..1
  brake: number; // 0..1
  ers: number; // 0..1
  ersActive: boolean;
  drsAvailable: boolean;
  drsActive: boolean;
  slipstream: boolean;
  offTrack: boolean;
  wrongWay: boolean;
  tireTemp: [number, number, number, number]; // FL, FR, RL, RR
  tireWear: [number, number, number, number]; // 0..100 remaining
  lap: number;
  totalLaps: number;
  position: number;
  totalCars: number;
  currentLapMs: number;
  lastLapMs: number | null;
  bestLapMs: number | null;
  personalBestMs: number | null;
  raceTimeMs: number;
  countdownStage: number; // 0..5 red lights, -1 = go flash, -2 = racing
  preRacePhase: 'none' | 'map' | 'grid' | 'count3' | 'count2' | 'count1' | 'go';
  countdownNumber: 3 | 2 | 1 | null;
  assists: AssistMode;
  cameraMode: CameraMode;
  muted: boolean;
  musicMuted: boolean;
  sectorFlash: SectorFlash | null;
  sectorTimes: [number | null, number | null, number | null];
  sectorStatuses: Array<'pending' | 'purple' | 'green' | 'yellow'>;
  currentSector: 1 | 2 | 3;
  standings: StandingEntry[];
  minimapPoints: Array<{ x: number; z: number }>;
  playerMapPos: { x: number; z: number; heading: number };
  finishReason: 'finished' | 'aborted' | null;
  compound: TireCompound;
  isNewRecord: boolean;
  // Mid-race pit stop strategy
  pitOpen: boolean;
  pitWindowOpen: boolean;
  pitPhase: PitPhase;
  pitProgress: number; // 0..1 during servicing
  pitElapsedSec: number;
  pitDurationSec: number;
  pitStops: number;
  lastPitStopSec: number | null;
  lastPitCompound: TireCompound | null;
  boxQueued: boolean;
  selectedCompound: TireCompound;
  currentFrontWing: number;
  currentRearWing: number;
  queuedFrontWing: number;
  queuedRearWing: number;
  // Wet-weather visor & telemetry feedback
  weather: WeatherMode;
  steerAngle: number;
  rainIntensity: number;
  inSpray: number;
  playerLockup: boolean;
  // Dynamic mid-race weather & live ghost car telemetry
  dynamicWeather?: boolean;
  weatherLabel?: string;
  forecastLabel?: string;
  wetness?: number;
  ghostActive?: boolean;
  ghostDeltaMs?: number | null;
  ghostLapMs?: number | null;
  timeOfDay?: TimeOfDay;
  isNight?: boolean;
  trackTempC?: number;
  airTempC?: number;
  // Race control, qualifying, dynamic racing line & replay
  racingLineEnabled?: boolean;
  raceControlFlag?: 'green' | 'vsc' | 'sc' | 'ending';
  raceControlReason?: string;
  raceControlRemainingSec?: number;
  raceControlTargetKmh?: number;
  raceControlOverDelta?: boolean;
  isQualifying?: boolean;
  qualifyingTargetMs?: number | null;
  qualifyingPlayerPosition?: number | null;
  qualifyingStandings?: Array<{
    id: string;
    name: string;
    code: string;
    color: string;
    isPlayer: boolean;
    lapTimeMs: number;
    position: number;
    gapToPoleText: string;
  }>;
  replayFrameCount?: number;
}

export type PitPhase = 'none' | 'servicing' | 'released';

export interface BestRecord {
  bestLapMs: number;
  teamId: string;
  weather: WeatherMode;
  date: string;
}

export type RecordsMap = Partial<Record<CircuitId, BestRecord>>;
