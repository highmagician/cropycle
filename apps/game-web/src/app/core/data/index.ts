import { CardDefinition } from '../models/game-save.models';
import {
  CROP_CARDS,
  CURRENCY_CARDS,
  ITEM_CARDS,
  PROCESSED_CARDS,
  QUALITY_MULTIPLIERS,
  SEED_CARDS,
} from './items.data';
import { NPCS, ROAMING_NPC_IDS } from './npcs.data';
import { GAME_CONSTANTS, META_UPGRADES, STARTING_DECKS } from './progression.data';
import {
  QUEST_CHAINS,
  QUEST_PERKS,
  SHORT_QUEST_POOL,
  generateShortQuestsForSeason,
} from './quests.data';
import { RECIPES } from './recipes.data';
import { FESTIVALS, SEASONAL_SEEDS_BY_SEASON, SEASON_MAP, SEASONS } from './seasons.data';
import { STATION_CARDS, TOOL_CARDS } from './stations-tools.data';

export const CONTENT_SCHEMA_VERSION = 1;

/** Unified Card Catalog composed from modular item, station, and tool data files */
export const CARDS: Record<string, CardDefinition> = {
  ...ITEM_CARDS,
  ...STATION_CARDS,
  ...TOOL_CARDS,
};

export {
  CROP_CARDS,
  CURRENCY_CARDS,
  FESTIVALS,
  GAME_CONSTANTS,
  ITEM_CARDS,
  META_UPGRADES,
  NPCS,
  PROCESSED_CARDS,
  QUALITY_MULTIPLIERS,
  QUEST_CHAINS,
  QUEST_PERKS,
  RECIPES,
  ROAMING_NPC_IDS,
  SEASONAL_SEEDS_BY_SEASON,
  SEASONS,
  SEASON_MAP,
  SEED_CARDS,
  SHORT_QUEST_POOL,
  STARTING_DECKS,
  STATION_CARDS,
  TOOL_CARDS,
  generateShortQuestsForSeason,
};
