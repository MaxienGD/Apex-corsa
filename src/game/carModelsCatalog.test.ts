import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyYearModelToTeam,
  CAR_YEAR_MODELS,
  getModelById,
  getModelsForTeam,
} from './carModelsCatalog';
import { buildLiveryTextureKey, isValidHexColor } from './livery';
import { TEAMS } from './types';

test('every team has at least 7 distinct year models with valid colors and unique IDs', () => {
  const globalIds = new Set<string>();

  for (const team of TEAMS) {
    const models = getModelsForTeam(team.id);
    assert.ok(models.length >= 7, `${team.id} should have at least 7 year models, got ${models.length}`);

    const chassisCodes = new Set<string>();
    for (const model of models) {
      assert.equal(model.teamId, team.id);
      assert.equal(globalIds.has(model.id), false, `duplicate model id: ${model.id}`);
      globalIds.add(model.id);

      assert.equal(chassisCodes.has(model.chassisCode), false, `duplicate chassis code ${model.chassisCode} in ${team.id}`);
      chassisCodes.add(model.chassisCode);

      assert.equal(isValidHexColor(model.primary), true, `invalid primary hex for ${model.id}`);
      assert.equal(isValidHexColor(model.secondary), true, `invalid secondary hex for ${model.id}`);
      assert.equal(isValidHexColor(model.accent), true, `invalid accent hex for ${model.id}`);
      assert.equal(isValidHexColor(model.wing), true, `invalid wing hex for ${model.id}`);
      assert.ok(model.year >= 2020 && model.year <= 2026);
      assert.ok(['modern-2026', 'ground-effect', 'classic-2020'].includes(model.wingSpec));
    }
  }

  assert.equal(Object.keys(CAR_YEAR_MODELS).length, TEAMS.length);
  assert.ok(globalIds.size >= 84);
});

test('Mercedes includes W17 through W11 models and applyYearModelToTeam applies colors and wingSpec', () => {
  const merc = TEAMS.find((t) => t.id === 'silver');
  assert.ok(merc);

  const codes = getModelsForTeam('silver').map((m) => m.chassisCode);
  for (const expected of ['W17', 'W16', 'W15', 'W14', 'W13', 'W12', 'W11']) {
    assert.ok(codes.includes(expected), `expected Mercedes model ${expected}`);
  }

  const w14 = getModelById('silver', 'silver_w14');
  assert.ok(w14);
  const applied = applyYearModelToTeam(merc, w14.id);
  assert.equal(applied.chassisCode, 'W14');
  assert.equal(applied.primary, w14.primary);
  assert.equal(applied.secondary, w14.secondary);
  assert.equal(applied.accent, w14.accent);
  assert.equal(applied.wingSpec, 'ground-effect');
  assert.ok(applied.name.includes('W14'));

  // Original team object must not be mutated
  assert.notEqual(merc.chassisCode, 'W14');

  // Unknown modelId falls back to latest model for team
  const fallback = applyYearModelToTeam(merc, 'nonexistent_model');
  assert.equal(fallback.chassisCode, 'W17');
  assert.equal(fallback.wingSpec, 'modern-2026');
});

test('Audi (volt) era models distinguish Audi R26 from Kick Sauber C45 and C44 with distinct texture keys', () => {
  const volt = TEAMS.find((t) => t.id === 'volt');
  assert.ok(volt);

  const r26 = applyYearModelToTeam(volt, 'volt_r26');
  assert.equal(r26.brandName, 'Audi');
  assert.equal(r26.logoVariant, 'audi');
  assert.equal(r26.name, 'Audi R26');

  const c45 = applyYearModelToTeam(volt, 'volt_c45');
  assert.equal(c45.brandName, 'Kick Sauber');
  assert.equal(c45.logoVariant, 'kick-sauber');
  assert.equal(c45.name, 'Kick Sauber C45');

  const c44 = applyYearModelToTeam(volt, 'volt_c44');
  assert.equal(c44.brandName, 'Kick Sauber');
  assert.equal(c44.logoVariant, 'kick-sauber');
  assert.equal(c44.name, 'Kick Sauber C44');

  // Texture cache keys must diverge so switching eras always rebuilds the livery canvas
  assert.notEqual(buildLiveryTextureKey(r26), buildLiveryTextureKey(c45));
  assert.notEqual(buildLiveryTextureKey(c45), buildLiveryTextureKey(c44));
});

