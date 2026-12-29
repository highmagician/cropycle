import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { emitStaticApi } from './build.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, '..', 'dist', 'api', 'v1', 'content');

test('builds and validates static game content bundle and endpoints', () => {
  const bundle = emitStaticApi();

  assert.equal(bundle.schemaVersion, 1);
  assert.ok(Object.keys(bundle.cards).length > 0, 'cards catalog should not be empty');
  assert.ok(bundle.recipes.length > 0, 'recipes should not be empty');
  assert.equal(bundle.seasons.length, 4, 'should define 4 seasons');
  assert.ok(Object.keys(bundle.npcs).length >= 5, 'should define NPCs');
  assert.ok(bundle.questChains.length > 0, 'should define quest chains');
  assert.ok(bundle.seasonalStoryMissions.length > 0, 'should define story missions');
  assert.equal(
    Object.keys(bundle.repeatableSeasonalMissions).length,
    4,
    'should define repeatable missions for all 4 seasons',
  );

  const expectedFiles = [
    'bundle.json',
    'items.json',
    'stations-tools.json',
    'recipes.json',
    'seasons.json',
    'npcs.json',
    'quests.json',
    'progression.json',
    'missions.json',
  ];

  for (const file of expectedFiles) {
    const filePath = path.join(outDir, file);
    assert.ok(fs.existsSync(filePath), `expected generated file ${file}`);
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    assert.ok(parsed !== null && typeof parsed === 'object', `${file} should be valid JSON`);
  }
});
