import { NpcId, PlotSlot, ShortQuestPool, ShortQuestState } from '../models/game-save.models';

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
  MAX_MAN_DAYS_PER_WEEK: 7,
  BASE_DEBT_TARGET: 120,
  CREDITOR_FAVOR_DISCOUNT_HEARTS: 3,
  CREDITOR_FAVOR_DISCOUNT_AMOUNT: 10,
  GOLD_CARD_ID: 'gold_coin',
} as const;

/**
 * Counts active Man Days (MD) used this week across the farm:
 * - Digging a new plot: 1 MD
 * - Active growing crop (remainingWeeks > 0): 1 MD
 * - Active crafting station job (remainingWeeks > 0): 1 MD
 * Ready-to-harvest plots (remainingWeeks === 0) cost 0 MD.
 */
export function countUsedManDays(plots: PlotSlot[]): number {
  let used = 0;
  for (const p of plots) {
    if ((p.diggingWeeks ?? 0) > 0) {
      used += 1;
    } else if (p.job && p.job.remainingWeeks > 0) {
      used += 1;
    }
  }
  return used;
}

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
