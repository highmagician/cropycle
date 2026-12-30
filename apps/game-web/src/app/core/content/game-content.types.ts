import {
  CardDefinition,
  CardQuality,
  FestivalDefinition,
  MetaUpgradeDefinition,
  NpcDefinition,
  NpcId,
  PlayerAttributeDefinition,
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
  /** Non-item player attributes (skills, perks, story knowledge, key items) */
  attributes?: Record<string, PlayerAttributeDefinition>;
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

export type GameContentEnv = 'stg' | 'prod';
export type GameContentSource = 'firestore' | 'static';

export interface GameContentMetadata {
  env: GameContentEnv;
  source: GameContentSource;
  updatedAt: number | null;
  cachedAt: number;
}

export interface GameContentLoadOptions {
  forceRefresh?: boolean;
  onRevalidated?: (bundle: GameContentBundle, meta: GameContentMetadata) => void;
}

/**
 * Resolves the active Firestore `game_content/{env}` target from hostname:
 * - Production hosts (`cropycle.web.app`, `cropycle.firebaseapp.com`) -> `'prod'`
 * - Staging, preview channels, and local dev -> `'stg'`
 */
export function resolveGameContentEnv(
  hostname = typeof window !== 'undefined' ? window.location.hostname : '',
): GameContentEnv {
  const host = hostname.trim().toLowerCase();
  if (host === 'cropycle.web.app' || host === 'cropycle.firebaseapp.com') {
    return 'prod';
  }
  return 'stg';
}
