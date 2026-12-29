import { NpcId, ShortQuestPool, ShortQuestState } from '../models/game-save.models';

/**
 * Pure runtime engine constants (non-content rules).
 * All game content catalogs (items, recipes, NPCs, quests, seasons, missions)
 * are fetched from apps/game-api via RemoteGameContentService (/api/v1/content/bundle.json).
 */
export const GAME_CONSTANTS = {
  SAVE_VERSION: 2,
  STORAGE_PREFIX: 'cropycle_ng_save_',
  WEEKS_PER_SEASON: 12,
  MAX_WEEKS: 48,
  BASE_DEBT_TARGET: 120,
  CREDITOR_FAVOR_DISCOUNT_HEARTS: 3,
  CREDITOR_FAVOR_DISCOUNT_AMOUNT: 10,
  GOLD_CARD_ID: 'gold_coin',
} as const;

export function generateShortQuestsForSeason(
  seasonIdx: number,
  pool: ShortQuestPool,
): Partial<Record<Exclude<NpcId, 'grandpa'>, ShortQuestState>> {
  const out: Partial<Record<Exclude<NpcId, 'grandpa'>, ShortQuestState>> = {};
  (Object.keys(pool) as Array<Exclude<NpcId, 'grandpa'>>).forEach((npcId) => {
    const list = pool[npcId];
    if (!list || list.length === 0) return;
    const pick = list[Math.abs(seasonIdx) % list.length];
    out[npcId] = { ...pick, completed: false };
  });
  return out;
}
