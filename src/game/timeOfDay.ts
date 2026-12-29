import { CircuitBiome } from './circuits';
import { TimeOfDay } from './types';

export const TIME_OF_DAY_OPTIONS: ReadonlyArray<{ id: TimeOfDay; label: string }> = [
  { id: 'sunrise', label: 'Sunrise' },
  { id: 'morning', label: 'Morning' },
  { id: 'evening', label: 'Evening' },
  { id: 'sunset', label: 'Sunset' },
  { id: 'night', label: 'Night' },
];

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
