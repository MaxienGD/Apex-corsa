export type GraphicIntensity = 1 | 2 | 3 | 4 | 5;

export const DEFAULT_GRAPHIC_INTENSITY: GraphicIntensity = 3;
export const GRAPHIC_INTENSITY_STORAGE_KEY = 'apex_corsa_graphic_intensity_v1';

export interface GraphicIntensityProfile {
  level: GraphicIntensity;
  code: '1GI' | '2GI' | '3GI' | '4GI' | '5GI';
  label: string;
  summary: string;
  maxPixelRatio: number;
  shadowMapSize: number;
  garageShadowMapSize: number;
  shadowRadius: number;
  shadowFrustumHalf: number;
  shadowUpdateEveryNFrames: number;
  useSoftShadow: boolean;
  cloudSteps: number;
  /** 0 = fast 2-octave + 1 shadow tap, 1 = balanced 3-octave + 1 shadow tap, 2 = full 4-octave + detail + 2 shadow taps */
  cloudQuality: 0 | 1 | 2;
  maxAnisotropy: number;
  leafDensity: number;
  rainDensity: number;
  envMapIntensityScale: number;
}

export const GRAPHIC_INTENSITY_PROFILES: Record<GraphicIntensity, GraphicIntensityProfile> = {
  1: {
    level: 1,
    code: '1GI',
    label: 'Smooth',
    summary: 'Lightest load with clean shadows & soft clouds',
    maxPixelRatio: 0.85,
    shadowMapSize: 512,
    garageShadowMapSize: 512,
    shadowRadius: 1.4,
    shadowFrustumHalf: 34,
    shadowUpdateEveryNFrames: 2,
    useSoftShadow: false,
    cloudSteps: 4,
    cloudQuality: 0,
    maxAnisotropy: 2,
    leafDensity: 0.35,
    rainDensity: 0.45,
    envMapIntensityScale: 0.86,
  },
  2: {
    level: 2,
    code: '2GI',
    label: 'Balanced',
    summary: 'Crisp resolution & smoother frame pacing',
    maxPixelRatio: 1.0,
    shadowMapSize: 1024,
    garageShadowMapSize: 1024,
    shadowRadius: 1.8,
    shadowFrustumHalf: 40,
    shadowUpdateEveryNFrames: 2,
    useSoftShadow: false,
    cloudSteps: 5,
    cloudQuality: 0,
    maxAnisotropy: 4,
    leafDensity: 0.55,
    rainDensity: 0.6,
    envMapIntensityScale: 0.92,
  },
  3: {
    level: 3,
    code: '3GI',
    label: 'Moderate',
    summary: 'Efficient default · sharp PBR, soft shadows & clouds',
    maxPixelRatio: 1.15,
    shadowMapSize: 1024,
    garageShadowMapSize: 1024,
    shadowRadius: 2.0,
    shadowFrustumHalf: 42,
    shadowUpdateEveryNFrames: 1,
    useSoftShadow: true,
    cloudSteps: 6,
    cloudQuality: 1,
    maxAnisotropy: 4,
    leafDensity: 0.65,
    rainDensity: 0.75,
    envMapIntensityScale: 1.0,
  },
  4: {
    level: 4,
    code: '4GI',
    label: 'High',
    summary: 'Higher resolution, richer clouds & 1536px shadows',
    maxPixelRatio: 1.5,
    shadowMapSize: 1536,
    garageShadowMapSize: 1536,
    shadowRadius: 2.2,
    shadowFrustumHalf: 46,
    shadowUpdateEveryNFrames: 1,
    useSoftShadow: true,
    cloudSteps: 9,
    cloudQuality: 1,
    maxAnisotropy: 8,
    leafDensity: 0.85,
    rainDensity: 0.9,
    envMapIntensityScale: 1.05,
  },
  5: {
    level: 5,
    code: '5GI',
    label: 'Ultra',
    summary: 'Maximum detail · 2048px shadows & full volumetric clouds',
    maxPixelRatio: 2.0,
    shadowMapSize: 2048,
    garageShadowMapSize: 2048,
    shadowRadius: 2.5,
    shadowFrustumHalf: 48,
    shadowUpdateEveryNFrames: 1,
    useSoftShadow: true,
    cloudSteps: 12,
    cloudQuality: 2,
    maxAnisotropy: 16,
    leafDensity: 1.0,
    rainDensity: 1.0,
    envMapIntensityScale: 1.12,
  },
};

export const GRAPHIC_INTENSITY_LIST: GraphicIntensityProfile[] = [
  GRAPHIC_INTENSITY_PROFILES[1],
  GRAPHIC_INTENSITY_PROFILES[2],
  GRAPHIC_INTENSITY_PROFILES[3],
  GRAPHIC_INTENSITY_PROFILES[4],
  GRAPHIC_INTENSITY_PROFILES[5],
];

export function clampGraphicIntensity(value: unknown): GraphicIntensity {
  const num = Number(value);
  if (!Number.isFinite(num)) return DEFAULT_GRAPHIC_INTENSITY;
  const rounded = Math.round(num);
  if (rounded <= 1) return 1;
  if (rounded >= 5) return 5;
  return rounded as GraphicIntensity;
}

export function getGraphicIntensityProfile(level: GraphicIntensity | undefined): GraphicIntensityProfile {
  return GRAPHIC_INTENSITY_PROFILES[clampGraphicIntensity(level ?? DEFAULT_GRAPHIC_INTENSITY)];
}

export function loadGraphicIntensity(): GraphicIntensity {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return DEFAULT_GRAPHIC_INTENSITY;
    const raw = window.localStorage.getItem(GRAPHIC_INTENSITY_STORAGE_KEY);
    if (!raw) return DEFAULT_GRAPHIC_INTENSITY;
    return clampGraphicIntensity(raw);
  } catch {
    return DEFAULT_GRAPHIC_INTENSITY;
  }
}

export function saveGraphicIntensity(level: GraphicIntensity): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(GRAPHIC_INTENSITY_STORAGE_KEY, String(clampGraphicIntensity(level)));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}
