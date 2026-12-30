import { GAME_CONSTANTS, generateShortQuestsForSeason } from '../constants/game-data.constants';
import type { GameContentBundle } from '../content/game-content.api';
import type {
  ActiveSeasonalMissionState,
  CardQuality,
  GameFlags,
  GameSaveState,
  InventoryCard,
  NpcId,
  PlotSlot,
  SceneId,
  SeasonId,
  SeasonalMissionDefinition,
  ShortQuestState,
} from '../models/game-save.models';
import { migrateSaveToLatest } from './save-migrations.helpers';

type VillagerId = Exclude<NpcId, 'grandpa'>;

export interface CompactInventoryStack {
  cardId: string;
  qty: number;
  quality?: CardQuality;
}

export interface PlayerSeasonalMissionState {
  id: string;
  targetAssets: number;
  baselineAssets: number;
  startedYear: number;
  startedSeason: SeasonId;
  status: 'active' | 'completed' | 'failed';
}

export interface PlayerShortQuestState {
  id: string;
  completed: boolean;
}

export interface PersistedGameSave {
  saveId: string;
  year: number;
  season: SeasonId;
  week: number;
  inventory: CompactInventoryStack[];
  plots: PlotSlot[];
  tools: string[];
  villageVisitors: VillagerId[];
  shortQuests: Partial<Record<VillagerId, PlayerShortQuestState>>;
  seasonalMission: PlayerSeasonalMissionState | null;
  flags: GameFlags;
  activeScene: SceneId;
  phase: 'playing';
  updatedAt: string;
  version: number;
}

/**
 * Strips static game content metadata (mission dialogue scripts, titles, rewards,
 * shortQuest templates, derived marketStock, transient broadcasts) and stacks
 * identical inventory cards into { cardId, qty, quality? } so only clean player
 * state is persisted in localStorage and Firestore.
 */
export function compactGameSave(state: GameSaveState): PersistedGameSave {
  const stackMap = new Map<string, CompactInventoryStack>();
  for (const card of state.inventory ?? []) {
    const quality: CardQuality =
      card.quality === 'silver' || card.quality === 'gold' ? card.quality : 'normal';
    const key = `${card.cardId}::${quality}`;
    const existing = stackMap.get(key);
    if (existing) {
      existing.qty += 1;
    } else {
      const entry: CompactInventoryStack = { cardId: card.cardId, qty: 1 };
      if (quality !== 'normal') {
        entry.quality = quality;
      }
      stackMap.set(key, entry);
    }
  }

  const shortQuests: Partial<Record<VillagerId, PlayerShortQuestState>> = {};
  for (const [npcId, sq] of Object.entries(state.shortQuests ?? {}) as Array<
    [VillagerId, ShortQuestState | undefined]
  >) {
    if (sq?.id) {
      shortQuests[npcId] = { id: sq.id, completed: Boolean(sq.completed) };
    }
  }

  const m = state.seasonalMission;
  const seasonalMission: PlayerSeasonalMissionState | null = m
    ? {
        id: m.id,
        targetAssets: m.targetAssets,
        baselineAssets: m.baselineAssets,
        startedYear: m.startedYear,
        startedSeason: m.startedSeason,
        status: m.status,
      }
    : null;

  return {
    saveId: state.saveId,
    year: state.year,
    season: state.season,
    week: state.week,
    inventory: Array.from(stackMap.values()),
    plots: state.plots,
    tools: state.tools,
    villageVisitors: state.villageVisitors,
    shortQuests,
    seasonalMission,
    flags: state.flags,
    activeScene: state.activeScene,
    phase: state.phase,
    updatedAt: state.updatedAt,
    version: GAME_CONSTANTS.SAVE_VERSION,
  };
}

/**
 * Migrates any older save format step-by-step (v1 -> v2 -> v3 -> ...) via
 * `migrateSaveToLatest`, then re-attaches static game content metadata and
 * expands stacked inventory back into runtime InventoryCard[].
 */
export function hydrateGameSave(
  raw: unknown,
  bundle: GameContentBundle | null,
): GameSaveState | null {
  const obj = migrateSaveToLatest(raw, bundle);
  if (!obj || !Array.isArray(obj['plots']) || !obj['flags']) return null;

  const cards = bundle?.cards ?? {};
  const rawInv = Array.isArray(obj['inventory'])
    ? (obj['inventory'] as Array<Record<string, unknown>>)
    : [];
  const inventory: InventoryCard[] = [];
  let seq = 0;

  for (const entry of rawInv) {
    const cardId = String(entry['cardId'] ?? '');
    if (!cardId) continue;
    const quality: CardQuality =
      entry['quality'] === 'silver' || entry['quality'] === 'gold' ? entry['quality'] : 'normal';
    const tier = cards[cardId]?.tier ?? (Number(entry['tier'] ?? 1) as InventoryCard['tier']);

    if (typeof entry['qty'] === 'number') {
      const qty = Math.max(0, Math.floor(entry['qty']));
      for (let i = 0; i < qty; i++) {
        inventory.push({
          uid: `c_${seq++}_${cardId}`,
          cardId,
          tier,
          quality,
        });
      }
    } else {
      inventory.push({
        uid: typeof entry['uid'] === 'string' && entry['uid'] ? entry['uid'] : `c_${seq++}_${cardId}`,
        cardId,
        tier,
        quality,
      });
    }
  }

  // Re-attach static seasonalMission definition by id
  const rawMission = obj['seasonalMission'] as Partial<ActiveSeasonalMissionState> | null | undefined;
  let seasonalMission: ActiveSeasonalMissionState | null = null;
  if (rawMission && typeof rawMission.id === 'string') {
    const def = findMissionDefinition(rawMission.id, bundle);
    if (def) {
      seasonalMission = {
        ...def,
        targetAssets: Number(rawMission.targetAssets ?? def.deliveryRule?.fixedTarget ?? 25),
        baselineAssets: Number(rawMission.baselineAssets ?? 0),
        startedYear: Number(rawMission.startedYear ?? obj['year'] ?? 1),
        startedSeason: (rawMission.startedSeason ?? obj['season'] ?? 'summer') as SeasonId,
        status:
          rawMission.status === 'completed' || rawMission.status === 'failed'
            ? rawMission.status
            : 'active',
      };
    } else {
      seasonalMission = rawMission as ActiveSeasonalMissionState;
    }
  }

  // Re-attach static shortQuests templates from shortQuestPool by id
  const rawShortQuests = (obj['shortQuests'] ?? {}) as Partial<
    Record<VillagerId, Partial<ShortQuestState>>
  >;
  const shortQuests: Partial<Record<VillagerId, ShortQuestState>> = {};
  const pool = bundle?.shortQuestPool;

  for (const [npcId, entry] of Object.entries(rawShortQuests) as Array<
    [VillagerId, Partial<ShortQuestState> | undefined]
  >) {
    if (!entry?.id) continue;
    const tpl = pool?.[npcId]?.find((q) => q.id === entry.id);
    if (tpl) {
      shortQuests[npcId] = { ...tpl, completed: Boolean(entry.completed) };
    } else if (entry.title && Array.isArray(entry.reqs) && entry.reward) {
      shortQuests[npcId] = entry as ShortQuestState;
    }
  }

  if (Object.keys(shortQuests).length === 0 && pool) {
    const week = Number(obj['week'] ?? 1);
    const seasonIdx = Math.min(3, Math.max(0, Math.floor((week - 1) / 12)));
    Object.assign(shortQuests, generateShortQuestsForSeason(seasonIdx, pool));
  }

  const { meta: _dropMeta, ...cleanObj } = obj;

  return {
    ...(cleanObj as unknown as GameSaveState),
    inventory,
    shortQuests,
    seasonalMission,
    marketStock: Array.isArray(obj['marketStock'])
      ? (obj['marketStock'] as GameSaveState['marketStock'])
      : [],
    activeBroadcasts: Array.isArray(obj['activeBroadcasts'])
      ? (obj['activeBroadcasts'] as GameSaveState['activeBroadcasts'])
      : [],
    phase: 'playing',
    version: GAME_CONSTANTS.SAVE_VERSION,
  };
}

/**
 * Builds the Firestore v1 document payload conforming to firestore.rules
 * without static content bloat.
 */
export function buildCompactFirestoreSaveDoc(
  state: GameSaveState,
  savedAt: number,
  deviceId: string,
) {
  const safeSavedAt = Math.max(1, Math.floor(savedAt || Date.now()));
  const persistedRun = compactGameSave({
    ...state,
    updatedAt: new Date(safeSavedAt).toISOString(),
  });
  return {
    meta: {
      cycle: state.year,
      victories: state.flags.oneTimeQuests.victories,
      bestAssetValue: state.flags.oneTimeQuests.bestAssetValue,
    },
    run: persistedRun,
    savedAt: safeSavedAt,
    deviceId: deviceId.slice(0, 64),
    schemaVersion: 1,
  };
}

function findMissionDefinition(
  missionId: string,
  bundle: GameContentBundle | null,
): SeasonalMissionDefinition | null {
  if (!bundle) return null;
  const story = bundle.seasonalStoryMissions?.find((m) => m.id === missionId);
  if (story) return story;
  const repeat = Object.values(bundle.repeatableSeasonalMissions ?? {}).find(
    (m) => m.id === missionId,
  );
  return repeat ?? null;
}
