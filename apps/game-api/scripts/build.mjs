import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const contentDir = path.join(rootDir, 'content');
const outDir = path.join(rootDir, 'dist', 'api', 'v1', 'content');

function readJson(filename) {
  const fullPath = path.join(contentDir, filename);
  return JSON.parse(fs.readFileSync(fullPath, 'utf8'));
}

function writeJson(filename, data) {
  const fullPath = path.join(outDir, filename);
  fs.writeFileSync(fullPath, JSON.stringify(data) + '\n', 'utf8');
}

export function buildContentBundle() {
  const itemsData = readJson('items.json');
  const stationsToolsData = readJson('stations-tools.json');
  const attributesData = fs.existsSync(path.join(contentDir, 'attributes.json'))
    ? readJson('attributes.json')
    : { attributes: {} };
  const recipesData = readJson('recipes.json');
  const seasonsData = readJson('seasons.json');
  const npcsData = readJson('npcs.json');
  const questsData = readJson('quests.json');
  const progressionData = readJson('progression.json');
  const missionsData = readJson('missions.json');

  const items = itemsData.items;
  const stations = stationsToolsData.stations;
  const tools = stationsToolsData.tools;
  const cards = { ...items, ...stations, ...tools };
  const attributes = attributesData.attributes ?? {};

  const seasonMap = Object.fromEntries(seasonsData.seasons.map((s) => [s.id, s]));

  const bundle = {
    schemaVersion: 1,
    items,
    stations,
    tools,
    cards,
    attributes,
    qualityMultipliers: itemsData.qualityMultipliers,
    recipes: recipesData.recipes,
    seasons: seasonsData.seasons,
    seasonMap,
    festivals: seasonsData.festivals,
    seasonalSeedsBySeason: seasonsData.seasonalSeedsBySeason,
    npcs: npcsData.npcs,
    roamingNpcIds: npcsData.roamingNpcIds,
    questPerks: questsData.perks,
    questChains: questsData.chains,
    shortQuestPool: questsData.shortQuestPool,
    metaUpgrades: progressionData.metaUpgrades,
    startingDecks: progressionData.startingDecks,
    seasonalStoryMissions: missionsData.storyMissions,
    repeatableSeasonalMissions: missionsData.repeatableMissions,
  };

  validateBundle(bundle);
  return bundle;
}

export function validateBundle(bundle) {
  const errors = [];
  const cardIds = new Set(Object.keys(bundle.cards));
  const npcIds = new Set(Object.keys(bundle.npcs));
  const seasonIds = new Set(bundle.seasons.map((s) => s.id));

  for (const recipe of bundle.recipes) {
    if (!Array.isArray(recipe.stations) || !recipe.stations.some((s) => cardIds.has(s))) {
      errors.push(`Recipe ${recipe.id}: must reference at least one known station`);
    }
    if (recipe.reqAttributes !== undefined && !Array.isArray(recipe.reqAttributes)) {
      errors.push(`Recipe ${recipe.id}: reqAttributes must be an array of strings`);
    }
    for (const input of recipe.inputs ?? []) {
      if (!cardIds.has(input.cardId)) {
        errors.push(`Recipe ${recipe.id}: unknown input cardId "${input.cardId}"`);
      }
    }
    if (!cardIds.has(recipe.outputCardId)) {
      errors.push(`Recipe ${recipe.id}: unknown outputCardId "${recipe.outputCardId}"`);
    }
    if (Array.isArray(recipe.outputs)) {
      if (recipe.outputs.length === 0) {
        errors.push(`Recipe ${recipe.id}: outputs array must not be empty`);
      }
      for (const out of recipe.outputs) {
        if (!cardIds.has(out.cardId)) {
          errors.push(`Recipe ${recipe.id}: unknown output cardId "${out.cardId}"`);
        }
        if (typeof out.qty !== 'number' || out.qty < 1) {
          errors.push(`Recipe ${recipe.id}: invalid output qty "${out.qty}" for "${out.cardId}"`);
        }
      }
    }
  }

  for (const chain of bundle.questChains) {
    for (const step of chain.steps) {
      if (!npcIds.has(step.npcId)) {
        errors.push(`Quest chain ${chain.id} step ${step.title}: unknown npcId "${step.npcId}"`);
      }
      for (const req of step.reqs) {
        if (!cardIds.has(req.cardId)) {
          errors.push(`Quest chain ${chain.id}: unknown req cardId "${req.cardId}"`);
        }
      }
    }
  }

  for (const [npcId, list] of Object.entries(bundle.shortQuestPool)) {
    if (!npcIds.has(npcId)) {
      errors.push(`Short quest pool: unknown npcId "${npcId}"`);
    }
    for (const sq of list) {
      for (const req of sq.reqs) {
        if (!cardIds.has(req.cardId)) {
          errors.push(`Short quest ${sq.id}: unknown req cardId "${req.cardId}"`);
        }
      }
    }
  }

  const allMissions = [
    ...bundle.seasonalStoryMissions,
    ...Object.values(bundle.repeatableSeasonalMissions),
  ];
  for (const mission of allMissions) {
    if (!seasonIds.has(mission.season)) {
      errors.push(`Mission ${mission.id}: unknown season "${mission.season}"`);
    }
    if (!npcIds.has(mission.npcId)) {
      errors.push(`Mission ${mission.id}: unknown npcId "${mission.npcId}"`);
    }
    for (const allowedId of mission.deliveryRule?.allowedCardIds ?? []) {
      if (!cardIds.has(allowedId)) {
        errors.push(`Mission ${mission.id}: unknown allowedCardId "${allowedId}"`);
      }
    }
  }

  if (errors.length > 0) {
    throw new Error(`Game content validation failed:\n- ${errors.join('\n- ')}`);
  }
}

export function emitStaticApi() {
  const bundle = buildContentBundle();
  fs.rmSync(path.join(rootDir, 'dist'), { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  writeJson('bundle.json', bundle);
  writeJson('restore-bundle.json', bundle);
  writeJson('items.json', bundle.items);
  writeJson('stations-tools.json', { stations: bundle.stations, tools: bundle.tools });
  writeJson('attributes.json', bundle.attributes);
  writeJson('recipes.json', bundle.recipes);
  writeJson('seasons.json', {
    seasons: bundle.seasons,
    seasonMap: bundle.seasonMap,
    festivals: bundle.festivals,
    seasonalSeedsBySeason: bundle.seasonalSeedsBySeason,
  });
  writeJson('npcs.json', { npcs: bundle.npcs, roamingNpcIds: bundle.roamingNpcIds });
  writeJson('quests.json', {
    perks: bundle.questPerks,
    chains: bundle.questChains,
    shortQuestPool: bundle.shortQuestPool,
  });
  writeJson('progression.json', {
    metaUpgrades: bundle.metaUpgrades,
    startingDecks: bundle.startingDecks,
  });
  writeJson('missions.json', {
    storyMissions: bundle.seasonalStoryMissions,
    repeatableMissions: bundle.repeatableSeasonalMissions,
  });

  console.log(
    `Built static game content API to ${path.relative(rootDir, outDir)} (${Object.keys(bundle.cards).length} cards, ${bundle.recipes.length} recipes, ${Object.keys(bundle.npcs).length} NPCs)`,
  );
  return bundle;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  emitStaticApi();
}
