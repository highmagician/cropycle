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
}

/**
 * Backend-ready async contract for loading game content catalogs.
 * Implementations can serve modular local mock data (MockGameContentService)
 * or fetch versioned JSON from apps/game-api REST/CDN endpoints (RemoteGameContentService)
 * by swapping a single provider in app.config.ts without touching UI or GameStateService.
 */
export interface GameContentApi {
  /** GET /api/v1/content/bundle */
  loadContentBundle(): Promise<GameContentBundle>;
  /** GET /api/v1/content/items */
  getItems(): Promise<Record<string, CardDefinition>>;
  /** GET /api/v1/content/stations-tools */
  getStationsAndTools(): Promise<{
    stations: Record<string, CardDefinition>;
    tools: Record<string, CardDefinition>;
  }>;
  /** GET /api/v1/content/recipes */
  getRecipes(): Promise<readonly RecipeDefinition[]>;
  /** GET /api/v1/content/seasons */
  getSeasonsAndFestivals(): Promise<{
    seasons: readonly SeasonDefinition[];
    seasonMap: Record<SeasonId, SeasonDefinition>;
    festivals: Record<number, FestivalDefinition>;
    seasonalSeedsBySeason: Record<SeasonId, string[]>;
  }>;
  /** GET /api/v1/content/npcs */
  getNpcs(): Promise<{
    npcs: Record<NpcId, NpcDefinition>;
    roamingNpcIds: Array<Exclude<NpcId, 'grandpa' | 'somsri'>>;
  }>;
  /** GET /api/v1/content/quests */
  getQuests(): Promise<{
    perks: readonly QuestPerkDefinition[];
    chains: readonly QuestChainDefinition[];
    shortQuestPool: ShortQuestPool;
  }>;
  /** GET /api/v1/content/progression */
  getProgression(): Promise<{
    metaUpgrades: readonly MetaUpgradeDefinition[];
    startingDecks: readonly StartingDeckDefinition[];
  }>;
}

export const GAME_CONTENT_API = new InjectionToken<GameContentApi>('GAME_CONTENT_API');
