import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildLiverySignature,
  buildLiveryTextureKey,
  hasCustomLivery,
  isValidHexColor,
  LIVERY_SWATCHES,
  resolveTeamLivery,
  sanitizeCustomLiveries,
} from './livery';
import { TEAMS } from './types';

test('isValidHexColor validates strict 6-digit hex strings', () => {
  assert.equal(isValidHexColor('#00d2be'), true);
  assert.equal(isValidHexColor('#FFFFFF'), true);
  assert.equal(isValidHexColor('#fff'), false);
  assert.equal(isValidHexColor('00d2be'), false);
  assert.equal(isValidHexColor('#12345z'), false);
  assert.equal(isValidHexColor(null), false);
});

test('LIVERY_SWATCHES contains 12 unique valid motorsport colors', () => {
  assert.equal(LIVERY_SWATCHES.length, 12);
  const seen = new Set<string>();
  for (const s of LIVERY_SWATCHES) {
    assert.equal(isValidHexColor(s.hex), true);
    assert.equal(seen.has(s.hex.toLowerCase()), false);
    seen.add(s.hex.toLowerCase());
  }
});

test('resolveTeamLivery merges valid overrides without mutating original team', () => {
  const base = TEAMS[0];
  const origPrimary = base.primary;
  const origSecondary = base.secondary;
  const origAccent = base.accent;

  const custom = resolveTeamLivery(base, {
    primary: '#00D2BE',
    secondary: '#F8FAFC',
    accent: '#EC4899',
  });

  assert.equal(custom.primary, '#00d2be');
  assert.equal(custom.secondary, '#f8fafc');
  assert.equal(custom.accent, '#ec4899');
  assert.equal(custom.id, base.id);
  assert.equal(custom.number, base.number);

  // Original factory team object remains untouched
  assert.equal(base.primary, origPrimary);
  assert.equal(base.secondary, origSecondary);
  assert.equal(base.accent, origAccent);
});

test('resolveTeamLivery ignores invalid hex values and falls back to factory colors', () => {
  const base = TEAMS[1];
  const custom = resolveTeamLivery(base, {
    primary: 'not-a-color',
    secondary: '#123',
    accent: '#7C3AED',
  });

  assert.equal(custom.primary, base.primary);
  assert.equal(custom.secondary, base.secondary);
  assert.equal(custom.accent, '#7c3aed');
});

test('hasCustomLivery returns false when matching factory colors and true when modified', () => {
  const base = TEAMS[0];
  assert.equal(hasCustomLivery(base, undefined), false);
  assert.equal(hasCustomLivery(base, {}), false);
  assert.equal(
    hasCustomLivery(base, {
      primary: base.primary.toUpperCase(),
      secondary: base.secondary,
      accent: base.accent,
    }),
    false
  );
  assert.equal(hasCustomLivery(base, { accent: '#ec4899' }), true);
});

test('sanitizeCustomLiveries drops malformed entries and normalizes case', () => {
  const cleaned = sanitizeCustomLiveries({
    rosso: { primary: '#00D2BE', secondary: 'bad', accent: '#EC4899' },
    broken: 'oops',
    empty: { primary: '#12' },
  });

  assert.deepEqual(cleaned, {
    rosso: { primary: '#00d2be', accent: '#ec4899' },
  });
});

test('buildLiverySignature changes when any color or compound changes', () => {
  const base = TEAMS[0];
  const sigA = buildLiverySignature(base, 'soft');
  const sigB = buildLiverySignature({ ...base, accent: '#00d2be' }, 'soft');
  const sigC = buildLiverySignature(base, 'hard');
  const sigD = buildLiverySignature({ ...base, paintFinish: 'matte' }, 'soft');
  assert.notEqual(sigA, sigB);
  assert.notEqual(sigA, sigC);
  assert.notEqual(sigA, sigD);
});

test('all 12 teams define explicit 2026 finish profiles and unique texture cache keys', () => {
  assert.equal(TEAMS.length, 12);
  const keys = new Set<string>();
  for (const team of TEAMS) {
    assert.ok(team.paintFinish, `${team.id} should define paintFinish`);
    assert.ok(team.airboxStyle, `${team.id} should define airboxStyle`);
    assert.ok(team.wheelCoverStyle, `${team.id} should define wheelCoverStyle`);
    const key = buildLiveryTextureKey(team);
    assert.equal(keys.has(key), false, `duplicate texture key for ${team.id}`);
    keys.add(key);
  }
});
