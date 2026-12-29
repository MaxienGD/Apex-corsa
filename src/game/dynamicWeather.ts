import { WeatherMode } from './types';

export interface WeatherKeyframe {
  progress: number; // normalized race progress [0..1]
  mode: WeatherMode;
  wetness: number; // 0 (bone dry) .. 1 (soaked)
  cloudCover: number; // 0 (clear) .. 1 (dense storm)
  rainIntensity: number; // 0 (none) .. 1 (downpour)
}

export interface EvaluatedWeather {
  mode: WeatherMode;
  wetness: number;
  cloudCover: number;
  rainIntensity: number;
  weatherLabel: string;
  forecastLabel: string;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function buildWeatherTimeline(
  startWeather: WeatherMode,
  seed: number,
  dynamic: boolean
): WeatherKeyframe[] {
  if (!dynamic) {
    const wetness = startWeather === 'wet' ? 0.92 : startWeather === 'overcast' ? 0.1 : 0;
    const cloudCover = startWeather === 'wet' ? 0.92 : startWeather === 'overcast' ? 0.65 : 0.14;
    const rainIntensity = startWeather === 'wet' ? 0.85 : 0;
    return [
      { progress: 0, mode: startWeather, wetness, cloudCover, rainIntensity },
      { progress: 1, mode: startWeather, wetness, cloudCover, rainIntensity },
    ];
  }

  const variant = Math.abs(Math.floor(seed)) % 3;

  if (startWeather === 'dry') {
    if (variant === 0) {
      // Clear start -> building clouds -> mid-race shower -> drying finish
      return [
        { progress: 0.0, mode: 'dry', wetness: 0.0, cloudCover: 0.14, rainIntensity: 0.0 },
        { progress: 0.25, mode: 'overcast', wetness: 0.08, cloudCover: 0.58, rainIntensity: 0.05 },
        { progress: 0.52, mode: 'wet', wetness: 0.86, cloudCover: 0.95, rainIntensity: 0.88 },
        { progress: 0.72, mode: 'wet', wetness: 0.72, cloudCover: 0.78, rainIntensity: 0.42 },
        { progress: 1.0, mode: 'overcast', wetness: 0.28, cloudCover: 0.48, rainIntensity: 0.0 },
      ];
    }
    if (variant === 1) {
      // Sunny -> late storm cell
      return [
        { progress: 0.0, mode: 'dry', wetness: 0.0, cloudCover: 0.12, rainIntensity: 0.0 },
        { progress: 0.42, mode: 'dry', wetness: 0.0, cloudCover: 0.34, rainIntensity: 0.0 },
        { progress: 0.66, mode: 'overcast', wetness: 0.22, cloudCover: 0.72, rainIntensity: 0.2 },
        { progress: 0.88, mode: 'wet', wetness: 0.88, cloudCover: 0.94, rainIntensity: 0.85 },
        { progress: 1.0, mode: 'wet', wetness: 0.78, cloudCover: 0.86, rainIntensity: 0.62 },
      ];
    }
    // Dry -> dramatic passing squall -> sunny finish
    return [
      { progress: 0.0, mode: 'dry', wetness: 0.0, cloudCover: 0.16, rainIntensity: 0.0 },
      { progress: 0.32, mode: 'wet', wetness: 0.68, cloudCover: 0.88, rainIntensity: 0.72 },
      { progress: 0.62, mode: 'overcast', wetness: 0.32, cloudCover: 0.56, rainIntensity: 0.08 },
      { progress: 1.0, mode: 'dry', wetness: 0.04, cloudCover: 0.18, rainIntensity: 0.0 },
    ];
  }

  if (startWeather === 'overcast') {
    return variant % 2 === 0
      ? [
          { progress: 0.0, mode: 'overcast', wetness: 0.1, cloudCover: 0.64, rainIntensity: 0.0 },
          { progress: 0.34, mode: 'wet', wetness: 0.85, cloudCover: 0.94, rainIntensity: 0.86 },
          { progress: 0.68, mode: 'wet', wetness: 0.78, cloudCover: 0.84, rainIntensity: 0.55 },
          { progress: 1.0, mode: 'overcast', wetness: 0.35, cloudCover: 0.54, rainIntensity: 0.0 },
        ]
      : [
          { progress: 0.0, mode: 'overcast', wetness: 0.12, cloudCover: 0.68, rainIntensity: 0.0 },
          { progress: 0.48, mode: 'dry', wetness: 0.0, cloudCover: 0.24, rainIntensity: 0.0 },
          { progress: 0.82, mode: 'overcast', wetness: 0.18, cloudCover: 0.66, rainIntensity: 0.16 },
          { progress: 1.0, mode: 'wet', wetness: 0.64, cloudCover: 0.86, rainIntensity: 0.6 },
        ];
  }

  // Wet start -> gradual break into drying slick-crossover track
  return [
    { progress: 0.0, mode: 'wet', wetness: 0.92, cloudCover: 0.95, rainIntensity: 0.88 },
    { progress: 0.38, mode: 'wet', wetness: 0.76, cloudCover: 0.82, rainIntensity: 0.45 },
    { progress: 0.7, mode: 'overcast', wetness: 0.34, cloudCover: 0.58, rainIntensity: 0.04 },
    { progress: 1.0, mode: 'dry', wetness: 0.08, cloudCover: 0.26, rainIntensity: 0.0 },
  ];
}

export function evaluateDynamicWeather(
  timeline: WeatherKeyframe[],
  raceProgress: number
): EvaluatedWeather {
  if (!timeline || timeline.length === 0) {
    return {
      mode: 'dry',
      wetness: 0,
      cloudCover: 0.14,
      rainIntensity: 0,
      weatherLabel: 'Clear',
      forecastLabel: 'Steady',
    };
  }
  const p = clamp01(raceProgress);
  let a = timeline[0];
  let b = timeline[timeline.length - 1];
  for (let i = 0; i < timeline.length - 1; i++) {
    if (p >= timeline[i].progress && p <= timeline[i + 1].progress) {
      a = timeline[i];
      b = timeline[i + 1];
      break;
    }
  }
  const span = Math.max(1e-5, b.progress - a.progress);
  const t = clamp01((p - a.progress) / span);
  const wetness = lerp(a.wetness, b.wetness, t);
  const cloudCover = lerp(a.cloudCover, b.cloudCover, t);
  const rainIntensity = lerp(a.rainIntensity, b.rainIntensity, t);

  const mode: WeatherMode =
    wetness >= 0.42 || rainIntensity >= 0.35
      ? 'wet'
      : cloudCover >= 0.48
        ? 'overcast'
        : 'dry';

  const weatherLabel =
    rainIntensity >= 0.65
      ? 'Heavy Rain'
      : rainIntensity >= 0.22
        ? 'Light Rain'
        : wetness >= 0.25
          ? 'Damp Track'
          : cloudCover >= 0.48
            ? 'Overcast'
            : 'Clear';

  // Look ahead ~0.18 race progress for forecast callout
  let forecastLabel = 'Steady';
  if (p < 0.94 && timeline.length > 1) {
    const pAhead = clamp01(p + 0.18);
    let fa = timeline[0];
    let fb = timeline[timeline.length - 1];
    for (let i = 0; i < timeline.length - 1; i++) {
      if (pAhead >= timeline[i].progress && pAhead <= timeline[i + 1].progress) {
        fa = timeline[i];
        fb = timeline[i + 1];
        break;
      }
    }
    const fSpan = Math.max(1e-5, fb.progress - fa.progress);
    const ft = clamp01((pAhead - fa.progress) / fSpan);
    const aheadRain = lerp(fa.rainIntensity, fb.rainIntensity, ft);
    const aheadCloud = lerp(fa.cloudCover, fb.cloudCover, ft);
    if (aheadRain - rainIntensity > 0.22) forecastLabel = 'Rain soon';
    else if (rainIntensity - aheadRain > 0.22) forecastLabel = 'Clearing';
    else if (aheadCloud - cloudCover > 0.24) forecastLabel = 'Clouds in';
    else if (cloudCover - aheadCloud > 0.24) forecastLabel = 'Sunbreaks';
  }

  return {
    mode,
    wetness,
    cloudCover,
    rainIntensity,
    weatherLabel,
    forecastLabel,
  };
}

/**
 * Continuous dry-to-wet grip multiplier blending smoothly between 1.0 (dry) and ~0.82 (soaked).
 */
export function computeDynamicGripMultiplier(wetness: number, cloudCover = 0): number {
  const w = clamp01(wetness);
  const c = clamp01(cloudCover);
  const grip = 1.0 - w * 0.165 - c * 0.015;
  return Math.max(0.8, Math.min(1.0, grip));
}
