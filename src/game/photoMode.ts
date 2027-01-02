export type PhotoFilterId =
  | 'none'
  | 'broadcast'
  | 'sunset'
  | 'vintage'
  | 'mono'
  | 'vivid'
  | 'cool';

export type PhotoCamMode = 'orbit' | 'free';

export type PhotoPresetId = 'chase' | 'front' | 'side' | 'rear' | 'heli';

export interface PhotoFilterDef {
  id: PhotoFilterId;
  label: string;
  swatch: string;
  contrast: number; // multiplier
  saturate: number; // multiplier
  brightness: number; // multiplier
  sepia: number; // 0..1
  grayscale: number; // 0..1
  hueRotate: number; // deg
  tintColor: string | null;
  tintAlpha: number; // 0..1
  defaultVignette: number; // 0..100
}

export const PHOTO_FILTERS: PhotoFilterDef[] = [
  {
    id: 'none',
    label: 'Clean',
    swatch: 'linear-gradient(135deg, #cbd5e1 0%, #475569 100%)',
    contrast: 1.0,
    saturate: 1.0,
    brightness: 1.0,
    sepia: 0,
    grayscale: 0,
    hueRotate: 0,
    tintColor: null,
    tintAlpha: 0,
    defaultVignette: 14,
  },
  {
    id: 'broadcast',
    label: 'Broadcast',
    swatch: 'linear-gradient(135deg, #e11d48 0%, #1e293b 100%)',
    contrast: 1.12,
    saturate: 1.16,
    brightness: 1.02,
    sepia: 0.04,
    grayscale: 0,
    hueRotate: -2,
    tintColor: '#0f172a',
    tintAlpha: 0.06,
    defaultVignette: 32,
  },
  {
    id: 'sunset',
    label: 'Golden',
    swatch: 'linear-gradient(135deg, #fbbf24 0%, #ea580c 100%)',
    contrast: 1.1,
    saturate: 1.24,
    brightness: 1.03,
    sepia: 0.24,
    grayscale: 0,
    hueRotate: -6,
    tintColor: '#f59e0b',
    tintAlpha: 0.14,
    defaultVignette: 28,
  },
  {
    id: 'vintage',
    label: '70s Film',
    swatch: 'linear-gradient(135deg, #d6b98c 0%, #7c5838 100%)',
    contrast: 1.04,
    saturate: 0.78,
    brightness: 1.02,
    sepia: 0.42,
    grayscale: 0,
    hueRotate: -8,
    tintColor: '#92400e',
    tintAlpha: 0.14,
    defaultVignette: 48,
  },
  {
    id: 'mono',
    label: 'Noir',
    swatch: 'linear-gradient(135deg, #f8fafc 0%, #09090b 100%)',
    contrast: 1.28,
    saturate: 0,
    brightness: 0.98,
    sepia: 0,
    grayscale: 1,
    hueRotate: 0,
    tintColor: null,
    tintAlpha: 0,
    defaultVignette: 45,
  },
  {
    id: 'vivid',
    label: 'Hyper',
    swatch: 'linear-gradient(135deg, #22d3ee 0%, #ec4899 100%)',
    contrast: 1.18,
    saturate: 1.48,
    brightness: 1.04,
    sepia: 0,
    grayscale: 0,
    hueRotate: 2,
    tintColor: null,
    tintAlpha: 0,
    defaultVignette: 22,
  },
  {
    id: 'cool',
    label: 'Midnight',
    swatch: 'linear-gradient(135deg, #60a5fa 0%, #0f172a 100%)',
    contrast: 1.14,
    saturate: 0.92,
    brightness: 0.95,
    sepia: 0,
    grayscale: 0,
    hueRotate: 14,
    tintColor: '#1d4ed8',
    tintAlpha: 0.14,
    defaultVignette: 38,
  },
];

export interface PhotoSettings {
  fov: number; // 24..88 degrees
  roll: number; // -25..25 degrees (Dutch tilt)
  aperture: number; // 0..100 (DoF blur strength)
  focusDistance: number; // 2..60 meters
  exposure: number; // -35..35
  filter: PhotoFilterId;
  vignette: number; // 0..100
  letterbox: boolean;
  watermark: boolean;
  grid: boolean;
  camMode: PhotoCamMode;
}

export const DEFAULT_PHOTO_SETTINGS: PhotoSettings = {
  fov: 50,
  roll: 0,
  aperture: 0,
  focusDistance: 8,
  exposure: 0,
  filter: 'none',
  vignette: 18,
  letterbox: false,
  watermark: true,
  grid: true,
  camMode: 'orbit',
};

export function getPhotoFilterDef(id: PhotoFilterId): PhotoFilterDef {
  return PHOTO_FILTERS.find((f) => f.id === id) ?? PHOTO_FILTERS[0];
}

export function buildPhotoCssFilter(settings: Pick<PhotoSettings, 'filter' | 'exposure'>): string {
  const def = getPhotoFilterDef(settings.filter);
  const expMult = Math.max(0.55, Math.min(1.45, 1 + settings.exposure / 100));
  const brightness = (def.brightness * expMult).toFixed(3);
  const parts = [`brightness(${brightness})`, `contrast(${def.contrast.toFixed(2)})`];

  if (def.grayscale > 0) {
    parts.push(`grayscale(${def.grayscale.toFixed(2)})`);
  } else if (def.saturate !== 1) {
    parts.push(`saturate(${def.saturate.toFixed(2)})`);
  }

  if (def.sepia > 0) {
    parts.push(`sepia(${def.sepia.toFixed(2)})`);
  }

  if (def.hueRotate !== 0) {
    parts.push(`hue-rotate(${def.hueRotate}deg)`);
  }

  return parts.join(' ');
}

export function formatApertureFStop(aperture: number): string {
  const clamped = Math.max(0, Math.min(100, aperture));
  if (clamped <= 2) return 'OFF';
  // Exponential mapping from f/16 (sharp) to f/1.2 (creamy shallow bokeh)
  const fStop = 16 * Math.pow(1.2 / 16, clamped / 100);
  return `f/${fStop < 10 ? fStop.toFixed(1) : Math.round(fStop)}`;
}

export function computeAutoFocusDistance(
  cam: { x: number; y: number; z: number },
  target: { x: number; y: number; z: number }
): number {
  const dx = cam.x - target.x;
  const dy = cam.y - target.y;
  const dz = cam.z - target.z;
  const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
  return Math.max(2, Math.min(60, Math.round(dist * 10) / 10));
}

export function clampPhotoNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

export function formatPhotoPresetString(settings: PhotoSettings): string {
  const fov = Math.round(clampPhotoNumber(settings.fov, 24, 88));
  const roll = Math.round(clampPhotoNumber(settings.roll, -25, 25));
  const ap = Math.round(clampPhotoNumber(settings.aperture, 0, 100));
  const focus = clampPhotoNumber(settings.focusDistance, 2, 60).toFixed(1);
  const ev = Math.round(clampPhotoNumber(settings.exposure, -35, 35));
  const vig = Math.round(clampPhotoNumber(settings.vignette, 0, 100));
  const bars = settings.letterbox ? 1 : 0;
  const wm = settings.watermark ? 1 : 0;
  const grid = settings.grid ? 1 : 0;
  return `apex-photo:v1|filter=${settings.filter}|fov=${fov}|roll=${roll}|ap=${ap}|focus=${focus}|ev=${ev}|vig=${vig}|cam=${settings.camMode}|bars=${bars}|wm=${wm}|grid=${grid}`;
}

