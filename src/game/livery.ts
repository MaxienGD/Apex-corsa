import { TeamLivery } from './types';

export type LiveryChannel = 'primary' | 'secondary' | 'accent';

export interface CustomLiveryColors {
  primary?: string;
  secondary?: string;
  accent?: string;
}

export type CustomLiveriesMap = Partial<Record<string, CustomLiveryColors>>;

export interface LiverySwatch {
  label: string;
  hex: string;
}

export const LIVERY_SWATCHES: LiverySwatch[] = [
  { label: 'Rosso Corsa', hex: '#dc0f16' },
  { label: 'Papaya', hex: '#ff7a00' },
  { label: 'Gold', hex: '#facc15' },
  { label: 'Emerald', hex: '#00594f' },
  { label: 'Electric Cyan', hex: '#00d2be' },
  { label: 'Gulf Blue', hex: '#38bdf8' },
  { label: 'Midnight', hex: '#162447' },
  { label: 'Royal Purple', hex: '#7c3aed' },
  { label: 'Miami Pink', hex: '#ec4899' },
  { label: 'Silver', hex: '#cbd5e1' },
  { label: 'Pearl White', hex: '#f8fafc' },
  { label: 'Stealth Carbon', hex: '#18181b' },
];

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function isValidHexColor(value: unknown): value is string {
  return typeof value === 'string' && HEX_COLOR_RE.test(value);
}

export function normalizeHexColor(value: unknown): string | undefined {
  if (!isValidHexColor(value)) return undefined;
  return value.toLowerCase();
}

export function sanitizeCustomLiveries(raw: unknown): CustomLiveriesMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: CustomLiveriesMap = {};
  for (const [teamId, entry] of Object.entries(raw as Record<string, unknown>)) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const obj = entry as Record<string, unknown>;
    const cleaned: CustomLiveryColors = {};
    const primary = normalizeHexColor(obj.primary);
    const secondary = normalizeHexColor(obj.secondary);
    const accent = normalizeHexColor(obj.accent);
    if (primary) cleaned.primary = primary;
    if (secondary) cleaned.secondary = secondary;
    if (accent) cleaned.accent = accent;
    if (cleaned.primary || cleaned.secondary || cleaned.accent) {
      result[teamId] = cleaned;
    }
  }
  return result;
}

export function resolveTeamLivery(
  team: TeamLivery,
  override?: CustomLiveryColors | null
): TeamLivery {
  if (!override) return team;
  const primary = normalizeHexColor(override.primary) ?? team.primary;
  const secondary = normalizeHexColor(override.secondary) ?? team.secondary;
  const accent = normalizeHexColor(override.accent) ?? team.accent;
  if (primary === team.primary && secondary === team.secondary && accent === team.accent) {
    return team;
  }
  return {
    ...team,
    primary,
    secondary,
    accent,
  };
}

export function hasCustomLivery(
  team: TeamLivery,
  override?: CustomLiveryColors | null
): boolean {
  if (!override) return false;
  const resolved = resolveTeamLivery(team, override);
  return (
    resolved.primary.toLowerCase() !== team.primary.toLowerCase() ||
    resolved.secondary.toLowerCase() !== team.secondary.toLowerCase() ||
    resolved.accent.toLowerCase() !== team.accent.toLowerCase()
  );
}

export function buildLiveryTextureKey(team: TeamLivery): string {
  return `${team.id}|${team.logoVariant ?? ''}|${team.chassisCode ?? ''}|${team.wingSpec ?? 'modern-2026'}|${team.primary.toLowerCase()}|${team.secondary.toLowerCase()}|${team.accent.toLowerCase()}|${team.paintFinish ?? 'gloss'}|${team.number}`;
}

export function buildLiverySignature(team: TeamLivery, compound: string): string {
  return `${buildLiveryTextureKey(team)}|${compound}`;
}
