import { GAME_CONSTANTS, generateShortQuestsForSeason } from '../constants/game-data.constants';
import type { GameContentBundle } from '../content/game-content.types';
import type {
  CardQuality,
  PlotSlot,
  SeasonId,
  ShortQuestState,
} from '../models/game-save.models';

export type SaveMigratorFn = (
  raw: Record<string, unknown>,
  bundle: GameContentBundle | null,
) => Record<string, unknown>;

/**
 * Step-by-step Save Format Migration Registry.
 *
 * Versioning policy:
 * - Bump `GAME_CONSTANTS.SAVE_VERSION` ONLY for breaking structural changes
 *   (renaming fields, changing field types/shapes, moving nested paths) and add
 *   a `v -> v+1` migrator entry below.
 * - Backward-compatible additions (new optional fields with defaults) or
 *   dropping unused fields do NOT require bumping `SAVE_VERSION`.
 *
 * History:
 * - v1: Legacy prototype format (`turn`, `stations`, `hand` + `meta` envelope).
 * - v2: Angular GameSaveState with per-card `inventory[]` and embedded static
 *       `seasonalMission` / `shortQuests` content.
 * - v3: Player-state-only format: stacked `inventory` (`{ cardId, qty, quality? }[]`),
 *       minimal `seasonalMission` (`id`, `targetAssets`, `baselineAssets`, `startedYear`,
 *       `startedSeason`, `status`), minimal `shortQuests` (`{ id, completed }`), and
 *       no persisted `marketStock` / `activeBroadcasts`.
 */
const SAVE_MIGRATORS: Record<number, SaveMigratorFn> = {
  1: migrateV1ToV2,
  2: migrateV2ToV3,
};

/**
 * Detects the save format version of an incoming raw save object.
 */
export function detectSaveVersion(raw: Record<string, unknown>): number {
  if (typeof raw['version'] === 'number' && Number.isFinite(raw['version']) && raw['version'] >= 1) {
    return Math.floor(raw['version']);
  }
  // Native Angular v2 saves always have `plots` array and `flags` object
  if (Array.isArray(raw['plots']) && raw['flags'] && typeof raw['flags'] === 'object') {
    return 2;
  }
  // Legacy v1 prototype saves have `stations` or `turn`
  if (Array.isArray(raw['stations']) || typeof raw['turn'] === 'number') {
    return 1;
  }
  return 0;
}

/**
 * Sequentially migrates a raw save object from its detected version up to
 * `GAME_CONSTANTS.SAVE_VERSION` (v1 -> v2 -> v3 -> ...).
 */
export function migrateSaveToLatest(
  raw: unknown,
  bundle: GameContentBundle | null,
): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object') return null;
  let current: Record<string, unknown> = { ...(raw as Record<string, unknown>) };
  let version = detectSaveVersion(current);
  if (version <= 0) return null;

  while (version < GAME_CONSTANTS.SAVE_VERSION) {
    const migrator = SAVE_MIGRATORS[version];
    if (!migrator) break;
    current = migrator(current, bundle);
    version += 1;
    current['version'] = version;
  }

  return current;
}

// ============================================================================
// v1 -> v2: Legacy prototype (turn / stations / hand) -> Angular GameSaveState
// ============================================================================
function migrateV1ToV2(
  raw: Record<string, unknown>,
  bundle: GameContentBundle | null,
): Record<string, unknown> {
  const seasons = bundle?.seasons ?? [];
  const cards = bundle?.cards ?? {};
  const meta = (raw['meta'] as Record<string, unknown> | undefined) ?? {};

  const week = Number(raw['turn'] ?? raw['week'] ?? 1);
  const seasonIdx = Math.min(
    3,
    Math.max(0, Math.floor((week - 1) / GAME_CONSTANTS.WEEKS_PER_SEASON)),
  );
  const season: SeasonId = seasons[seasonIdx]?.id ?? 'summer';

  const legacyStations = Array.isArray(raw['stations'])
    ? (raw['stations'] as Array<{
        uid?: string;
        cardId?: string;
        job?: {
          recipeId: string;
          outputId: string;
          qty: number;
          remaining: number;
          total: number;
        } | null;
      }>)
    : [];

  const plots: PlotSlot[] = legacyStations.map((st, idx) => {
    const stationId = st.cardId ?? 'farm_plot';
    return {
      id: st.uid ?? `plot-${idx + 1}`,
      stationId,
      kind: stationId === 'farm_plot' || stationId === 'greenhouse' ? 'crop' : 'tool_station',
      job: st.job
        ? {
            recipeId: st.job.recipeId,
            outputId: st.job.outputId,
            qty: st.job.qty,
            remainingWeeks: st.job.remaining,
            totalWeeks: st.job.total,
            quality: 'normal',
          }
        : null,
    };
  });

  const legacyHand = Array.isArray(raw['hand'])
    ? (raw['hand'] as Array<{ uid?: string; cardId?: string; quality?: string }>)
    : [];

  const inventory = legacyHand
    .filter((c) => !!c.cardId)
    .map((c, idx) => ({
      uid: c.uid ?? `card-${idx}`,
      cardId: c.cardId!,
      tier: cards[c.cardId!]?.tier ?? 1,
      quality: c.quality === 'silver' || c.quality === 'gold' ? c.quality : 'normal',
    }));

  const npcHearts = (meta['npcHearts'] as Record<string, number>) ?? {};

  return {
    saveId: 'default',
    year: Number(meta['cycle'] ?? 1),
    season,
    week,
    inventory,
    plots,
    tools: Array.isArray(raw['tools']) ? raw['tools'] : ['hoe'],
    villageVisitors: Array.isArray(raw['villageVisitors'])
      ? raw['villageVisitors']
      : ['kamphon', 'tom'],
    shortQuests: bundle?.shortQuestPool
      ? generateShortQuestsForSeason(seasonIdx, bundle.shortQuestPool)
      : {},
    seasonalMission: null,
    flags: {
      world: {
        foragedThisWeek: Boolean(raw['foragedThisTurn']),
        lastSeasonNotified: season,
        activeFestivalId: null,
        tutorialStep:
          typeof raw['tutorialStep'] === 'number' ? (raw['tutorialStep'] as number) : null,
        tutorialDone: Boolean(meta['tutorialDone'] ?? true),
        tutorialRewardClaimed: Boolean(meta['tutorialRewardClaimed'] ?? true),
        seenIntro: true,
      },
      npcFavor: {
        kamphon: Number(npcHearts['kamphon'] ?? 0),
        somsri: Number(npcHearts['somsri'] ?? 0),
        tom: Number(npcHearts['tom'] ?? 0),
        mint: Number(npcHearts['mint'] ?? 0),
      },
      oneTimeQuests: {
        questChainProgress: (meta['questProgress'] as Record<string, number>) ?? {},
        completedShortQuestIds: Array.isArray(meta['completedShortQuestIds'])
          ? meta['completedShortQuestIds']
          : [],
        completedSeasonalMissionIds: Array.isArray(meta['completedSeasonalMissionIds'])
          ? meta['completedSeasonalMissionIds']
          : [],
        unlockedUpgrades: Array.isArray(meta['unlockedUpgrades']) ? meta['unlockedUpgrades'] : [],
        victories: Number(meta['victories'] ?? 0),
        bestAssetValue: Number(meta['bestAssetValue'] ?? 0),
      },
    },
    activeScene: raw['activeTab'] === 'village' ? 'village' : 'farm',
    phase: 'playing',
    updatedAt: typeof raw['updatedAt'] === 'string' ? raw['updatedAt'] : new Date().toISOString(),
    version: 2,
  };
}

// ============================================================================
// v2 -> v3: Stack inventory cards & strip embedded static content fields
// ============================================================================
function migrateV2ToV3(raw: Record<string, unknown>): Record<string, unknown> {
  const rawInv = Array.isArray(raw['inventory'])
    ? (raw['inventory'] as Array<Record<string, unknown>>)
    : [];

  const stackMap = new Map<string, { cardId: string; qty: number; quality?: CardQuality }>();
  for (const entry of rawInv) {
    const cardId = String(entry['cardId'] ?? '');
    if (!cardId) continue;
    const quality: CardQuality =
      entry['quality'] === 'silver' || entry['quality'] === 'gold' ? entry['quality'] : 'normal';
    const qty = typeof entry['qty'] === 'number' ? Math.max(0, Math.floor(entry['qty'])) : 1;
    if (qty <= 0) continue;

    const key = `${cardId}::${quality}`;
    const existing = stackMap.get(key);
    if (existing) {
      existing.qty += qty;
    } else {
      const stack: { cardId: string; qty: number; quality?: CardQuality } = { cardId, qty };
      if (quality !== 'normal') stack.quality = quality;
      stackMap.set(key, stack);
    }
  }

  const rawMission = raw['seasonalMission'] as Record<string, unknown> | null | undefined;
  const seasonalMission =
    rawMission && typeof rawMission['id'] === 'string'
      ? {
          id: rawMission['id'],
          targetAssets: Number(rawMission['targetAssets'] ?? 25),
          baselineAssets: Number(rawMission['baselineAssets'] ?? 0),
          startedYear: Number(rawMission['startedYear'] ?? raw['year'] ?? 1),
          startedSeason: (rawMission['startedSeason'] ?? raw['season'] ?? 'summer') as SeasonId,
          status:
            rawMission['status'] === 'completed' || rawMission['status'] === 'failed'
              ? rawMission['status']
              : 'active',
        }
      : null;

  const rawShortQuests = (raw['shortQuests'] ?? {}) as Record<string, Partial<ShortQuestState>>;
  const shortQuests: Record<string, { id: string; completed: boolean }> = {};
  for (const [npcId, sq] of Object.entries(rawShortQuests)) {
    if (sq?.id) {
      shortQuests[npcId] = { id: sq.id, completed: Boolean(sq.completed) };
    }
  }

  const {
    marketStock: _dropMarket,
    activeBroadcasts: _dropBroadcasts,
    ...rest
  } = raw;

  return {
    ...rest,
    inventory: Array.from(stackMap.values()),
    seasonalMission,
    shortQuests,
    version: 3,
  };
}
