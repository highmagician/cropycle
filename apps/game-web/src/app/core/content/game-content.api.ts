import { InjectionToken } from '@angular/core';
import {
  CardDefinition,
  FestivalDefinition,
  MetaUpgradeDefinition,
  NpcDefinition,
  NpcId,
  QuestChainDefinition,
  QuestPerkDefinition,
  RecipeDefinition,
  SeasonDefinition,
  SeasonId,
  ShortQuestPool,
  StartingDeckDefinition,
} from '../models/game-save.models';
import {
  GameContentBundle,
  GameContentLoadOptions,
  GameContentMetadata,
} from './game-content.types';

export * from './game-content.types';

/**
 * Backend-ready async contract for loading game content catalogs.
 * Primary source: Firestore `game_content/{env}` with localStorage SWR cache,
 * with automatic fallback to static `/api/v1/content/bundle.json`.
 */
export interface GameContentApi {
  loadContentBundle(options?: GameContentLoadOptions): Promise<GameContentBundle>;
  getLastLoadedMeta?(): GameContentMetadata | null;
  /** GET /api/v1/content/items.json */
  getItems(): Promise<Record<string, CardDefinition>>;
  /** GET /api/v1/content/stations-tools.json */
  getStationsAndTools(): Promise<{
    stations: Record<string, CardDefinition>;
    tools: Record<string, CardDefinition>;
  }>;
  /** GET /api/v1/content/recipes.json */
  getRecipes(): Promise<readonly RecipeDefinition[]>;
  /** GET /api/v1/content/seasons.json */
  getSeasonsAndFestivals(): Promise<{
    seasons: readonly SeasonDefinition[];
    seasonMap: Record<SeasonId, SeasonDefinition>;
    festivals: Record<number, FestivalDefinition>;
    seasonalSeedsBySeason: Record<SeasonId, string[]>;
  }>;
  /** GET /api/v1/content/npcs.json */
  getNpcs(): Promise<{
    npcs: Record<NpcId, NpcDefinition>;
    roamingNpcIds: Array<Exclude<NpcId, 'grandpa' | 'somsri'>>;
  }>;
  /** GET /api/v1/content/quests.json */
  getQuests(): Promise<{
    perks: readonly QuestPerkDefinition[];
    chains: readonly QuestChainDefinition[];
    shortQuestPool: ShortQuestPool;
  }>;
  /** GET /api/v1/content/progression.json */
  getProgression(): Promise<{
    metaUpgrades: readonly MetaUpgradeDefinition[];
    startingDecks: readonly StartingDeckDefinition[];
  }>;
}

export const GAME_CONTENT_API = new InjectionToken<GameContentApi>('GAME_CONTENT_API');

export const GAME_CONTENT_BASE_URL = new InjectionToken<string>('GAME_CONTENT_BASE_URL', {
  providedIn: 'root',
  factory: () => '/api/v1/content',
});
