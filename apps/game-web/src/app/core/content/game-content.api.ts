import { InjectionToken } from '@angular/core';
import {
  CardDefinition,
  CardQuality,
  FestivalDefinition,
  MetaUpgradeDefinition,
  NpcDefinition,
  NpcId,
  QuestChainDefinition,
  QuestPerkDefinition,
  RecipeDefinition,
  SeasonDefinition,
  SeasonId,
  SeasonalMissionDefinition,
  ShortQuestPool,
  StartingDeckDefinition,
} from '../models/game-save.models';

export interface GameContentBundle {
  schemaVersion: number;
  items: Record<string, CardDefinition>;
  stations: Record<string, CardDefinition>;
  tools: Record<string, CardDefinition>;
  cards: Record<string, CardDefinition>;
  qualityMultipliers: Record<CardQuality, { label: string; badge: string; mult: number }>;
  recipes: readonly RecipeDefinition[];
  seasons: readonly SeasonDefinition[];
  seasonMap: Record<SeasonId, SeasonDefinition>;
  festivals: Record<number, FestivalDefinition>;
  seasonalSeedsBySeason: Record<SeasonId, string[]>;
  npcs: Record<NpcId, NpcDefinition>;
  roamingNpcIds: Array<Exclude<NpcId, 'grandpa' | 'somsri'>>;
  questPerks: readonly QuestPerkDefinition[];
  questChains: readonly QuestChainDefinition[];
  shortQuestPool: ShortQuestPool;
  metaUpgrades: readonly MetaUpgradeDefinition[];
  startingDecks: readonly StartingDeckDefinition[];
  seasonalStoryMissions: readonly SeasonalMissionDefinition[];
  repeatableSeasonalMissions: Record<SeasonId, SeasonalMissionDefinition>;
}

/**
 * Backend-ready async contract for loading game content catalogs.
 * Implementations fetch versioned JSON from apps/game-api (/api/v1/content/*)
 * without touching UI or GameStateService.
 */
export interface GameContentApi {
  /** GET /api/v1/content/bundle.json */
  loadContentBundle(): Promise<GameContentBundle>;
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
