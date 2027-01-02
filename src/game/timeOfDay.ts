import { CircuitBiome } from './circuits';
import { TimeOfDay, WeatherMode } from './types';

export const TIME_OF_DAY_OPTIONS: ReadonlyArray<{ id: TimeOfDay; label: string }> = [
  { id: 'sunrise', label: 'Sunrise' },
  { id: 'morning', label: 'Morning' },
  { id: 'evening', label: 'Evening' },
  { id: 'sunset', label: 'Sunset' },
  { id: 'night', label: 'Night' },
];

export interface TimeOfDayPerformance {
  id: TimeOfDay;
  label: string;
  summary: string;
  trackTempC: number;
  airTempC: number;
  gripMult: number;
  powerMult: number;
  dragMult: number;
  maxSpeedDeltaKmh: number;
  ambientTempOffset: number;
  tireHeatMult: number;
  wearMult: number;
  ersCoolingMult: number;
}

const TIME_OF_DAY_PERFORMANCE: Record<TimeOfDay, TimeOfDayPerformance> = {
  sunrise: {
    id: 'sunrise',
    label: 'Sunrise',
    summary: 'Cool Dew · Crisp Air',
    trackTempC: 22,
    airTempC: 14,
    gripMult: 0.945,
    powerMult: 1.035,
    dragMult: 1.03,
    maxSpeedDeltaKmh: 3.5,
    ambientTempOffset: -12,
    tireHeatMult: 0.88,
    wearMult: 0.86,
    ersCoolingMult: 1.07,
  },
  morning: {
    id: 'morning',
    label: 'Morning',
    summary: 'Balanced Baseline',
    trackTempC: 34,
    airTempC: 22,
    gripMult: 1.0,
    powerMult: 1.0,
    dragMult: 1.0,
    maxSpeedDeltaKmh: 0,
    ambientTempOffset: 0,
    tireHeatMult: 1.0,
    wearMult: 1.0,
    ersCoolingMult: 1.0,
  },
  evening: {
    id: 'evening',
    label: 'Evening',
    summary: 'Hot Track · Peak Grip',
    trackTempC: 43,
    airTempC: 27,
    gripMult: 1.045,
    powerMult: 0.97,
    dragMult: 0.98,
    maxSpeedDeltaKmh: -2.0,
    ambientTempOffset: 11,
    tireHeatMult: 1.18,
    wearMult: 1.24,
    ersCoolingMult: 0.92,
  },
  sunset: {
    id: 'sunset',
    label: 'Sunset',
    summary: 'Golden Sweet Spot',
    trackTempC: 30,
    airTempC: 19,
    gripMult: 1.025,
    powerMult: 1.02,
    dragMult: 1.01,
    maxSpeedDeltaKmh: 2.0,
    ambientTempOffset: -4,
    tireHeatMult: 0.96,
    wearMult: 0.92,
    ersCoolingMult: 1.06,
  },
  night: {
    id: 'night',
    label: 'Night',
    summary: 'Cold Air · Max Speed',
    trackTempC: 18,
    airTempC: 12,
    gripMult: 0.915,
    powerMult: 1.055,
    dragMult: 1.045,
    maxSpeedDeltaKmh: 6.5,
    ambientTempOffset: -18,
    tireHeatMult: 0.8,
    wearMult: 0.78,
    ersCoolingMult: 1.12,
  },
};

export function getTimeOfDayPerformance(tod: TimeOfDay | undefined): TimeOfDayPerformance {
  return TIME_OF_DAY_PERFORMANCE[tod ?? 'morning'] ?? TIME_OF_DAY_PERFORMANCE.morning;
}

export function getEffectiveTrackTempC(tod: TimeOfDay | undefined, weather: WeatherMode): number {
  const base = getTimeOfDayPerformance(tod).trackTempC;
  const weatherOffset = weather === 'wet' ? -8 : weather === 'overcast' ? -4 : 0;
  return Math.max(8, base + weatherOffset);
}

export function formatPerfDelta(multiplier: number): string {
  const pct = Math.round((multiplier - 1) * 1000) / 10;
  if (Math.abs(pct) < 0.05) return '0%';
  return `${pct > 0 ? '+' : ''}${pct}%`;
}

export interface TimeOfDayAtmosphere {
  id: TimeOfDay;
  label: string;
  isNight: boolean;
  skyTop: string;
  skyHorizon: string;
  fogColor: string;
  fogDensity: number;
  sunColor: string;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  rimIntensity: number;
  cloudOpacity: number;
  sunbreak: number;
}

export function resolveEffectiveTimeOfDay(
  configured: TimeOfDay | undefined,
  circuitIsNight: boolean | undefined,
  storyAtmosphere?: 'day' | 'rain' | 'night'
): TimeOfDay {
  if (configured) return configured;
  if (storyAtmosphere === 'night' || circuitIsNight) return 'night';
  return 'morning';
}

export function getTimeOfDayAtmosphere(
  tod: TimeOfDay,
  biome: CircuitBiome
): TimeOfDayAtmosphere {
  switch (tod) {
    case 'sunrise':
      return {
        id: 'sunrise',
        label: 'Sunrise',
        isNight: false,
        skyTop: '#1f3f7a',
        skyHorizon: '#ffb873',
        fogColor: '#e9ad80',
        fogDensity: Math.max(0.00095, biome.fogDensity * 1.12),
        sunColor: '#ffd39b',
        sunIntensity: 2.65,
        sunPos: [220, 38, -140],
        hemiSky: '#f7aa65',
        hemiGround: '#32263f',
        hemiIntensity: 0.72,
        rimIntensity: 0.85,
        cloudOpacity: 0.26,
        sunbreak: 0.45,
      };
    case 'evening':
      return {
        id: 'evening',
        label: 'Evening',
        isNight: false,
        skyTop: '#1c3b6e',
        skyHorizon: '#c9a68b',
        fogColor: '#9eb0c9',
        fogDensity: Math.max(0.001, biome.fogDensity * 1.15),
        sunColor: '#ffe0b2',
        sunIntensity: 2.1,
        sunPos: [-195, 62, 130],
        hemiSky: '#90b4de',
        hemiGround: '#36322f',
        hemiIntensity: 0.68,
        rimIntensity: 0.68,
        cloudOpacity: 0.22,
        sunbreak: 0.2,
      };
    case 'sunset':
      return {
        id: 'sunset',
        label: 'Sunset',
        isNight: false,
        skyTop: '#383359',
        skyHorizon: '#ff9c54',
        fogColor: '#d9814c',
        fogDensity: Math.max(0.00112, biome.fogDensity * 1.24),
        sunColor: '#ffa64c',
        sunIntensity: 2.95,
        sunPos: [-235, 32, -108],
        hemiSky: '#f7955b',
        hemiGround: '#241422',
        hemiIntensity: 0.68,
        rimIntensity: 0.96,
        cloudOpacity: 0.28,
        sunbreak: 0.55,
      };
    case 'night':
      return {
        id: 'night',
        label: 'Night',
        isNight: true,
        skyTop: '#07142b',
        skyHorizon: '#142c52',
        fogColor: '#0c1c36',
        fogDensity: 0.00135,
        sunColor: '#93c5fd',
        sunIntensity: 0.68,
        sunPos: [150, 135, 90],
        hemiSky: '#3b82f6',
        hemiGround: '#141c2b',
        hemiIntensity: 0.44,
        rimIntensity: 0.36,
        cloudOpacity: 0.1,
        sunbreak: 0,
      };
    case 'morning':
    default:
      return {
        id: 'morning',
        label: 'Morning',
        isNight: false,
        skyTop: biome.isNight ? '#1b64b3' : biome.skyTop,
        skyHorizon: biome.isNight ? '#b5dcfa' : biome.skyHorizon,
        fogColor: biome.isNight ? '#c2dff4' : biome.fogColor,
        fogDensity: biome.isNight ? 0.00085 : biome.fogDensity,
        sunColor: biome.isNight ? '#fff5dc' : biome.sunColor,
        sunIntensity: biome.isNight ? 2.55 : biome.sunIntensity,
        sunPos: biome.sunPos,
        hemiSky: biome.isNight ? '#a8d4fa' : biome.hemiSky,
        hemiGround: biome.isNight ? '#3c4a58' : biome.hemiGround,
        hemiIntensity: biome.isNight ? 0.88 : biome.hemiIntensity,
        rimIntensity: 0.62,
        cloudOpacity: 0.14,
        sunbreak: 0,
      };
  }
}
