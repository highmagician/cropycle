import { GAME_CONSTANTS, generateShortQuestsForSeason } from '../constants/game-data.constants';
import type { GameContentBundle } from '../content/game-content.types';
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
 * Primary localStorage persistence envelope:
 * - `state`: player-state-only persisted save (v3)
 * - `localUpdatedAt`: epoch ms timestamp of the latest local write or sync
 * - `dirty`: true when localStorage has unsynced local progress not yet backed up to Firestore
 */
export interface LocalSaveEnvelope {
  state: PersistedGameSave;
  localUpdatedAt: number;
  dirty: boolean;
}

export interface ParsedLocalSaveEnvelope {
  rawState: unknown;
  localUpdatedAt: number;
  dirty: boolean;
}

export function readLocalSaveEnvelope(storageKey: string): ParsedLocalSaveEnvelope | null {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== 'object') return null;

    if ('state' in parsed && parsed['state'] && typeof parsed['state'] === 'object') {
      const stateObj = parsed['state'] as Record<string, unknown>;
      const fallbackAt =
        typeof stateObj['updatedAt'] === 'string' ? Date.parse(stateObj['updatedAt']) || 0 : 0;
      const localUpdatedAt =
        typeof parsed['localUpdatedAt'] === 'number' && Number.isFinite(parsed['localUpdatedAt'])
          ? parsed['localUpdatedAt']
          : fallbackAt;
      return {
        rawState: parsed['state'],
        localUpdatedAt,
        dirty: Boolean(parsed['dirty']),
      };
    }

    // Legacy unwrapped localStorage save
    const legacyAt =
      typeof parsed['updatedAt'] === 'string' ? Date.parse(parsed['updatedAt']) || 0 : 0;
    return {
      rawState: parsed,
      localUpdatedAt: legacyAt,
      dirty: false,
    };
  } catch {
    return null;
  }
}

export function writeLocalSaveEnvelope(
  storageKey: string,
  state: GameSaveState,
  opts: { dirty: boolean; localUpdatedAt?: number },
): LocalSaveEnvelope | null {
  const localUpdatedAt = Math.max(
    1,
    Math.floor(opts.localUpdatedAt ?? (Date.parse(state.updatedAt) || Date.now())),
  );
  const envelope: LocalSaveEnvelope = {
    state: compactGameSave({
      ...state,
      updatedAt: new Date(localUpdatedAt).toISOString(),
    }),
    localUpdatedAt,
    dirty: opts.dirty,
  };
  try {
    localStorage.setItem(storageKey, JSON.stringify(envelope));
    return envelope;
  } catch {
    return null;
  }
}

export function markLocalSaveClean(storageKey: string, syncedAt: number): void {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== 'object') return;
    const cleanAt = Math.max(1, Math.floor(syncedAt || Date.now()));
    if ('state' in parsed && parsed['state'] && typeof parsed['state'] === 'object') {
      const stateObj = parsed['state'] as Record<string, unknown>;
      const updated: LocalSaveEnvelope = {
        state: {
          ...(stateObj as unknown as PersistedGameSave),
          updatedAt: new Date(cleanAt).toISOString(),
        },
        localUpdatedAt: cleanAt,
        dirty: false,
      };
      localStorage.setItem(storageKey, JSON.stringify(updated));
    }
  } catch {
    // Ignore storage quota / private-mode errors
  }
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
 * Recursively removes object keys whose value is `undefined` so payloads
 * are always valid for Firestore `setDoc()` (which rejects `undefined` anywhere).
 */
export function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (val !== undefined) {
        out[key] = stripUndefinedDeep(val);
      }
    }
    return out as T;
  }
  return value;
}

/**
 * Builds the Firestore v1 document payload conforming to firestore.rules
 * without static content bloat or `undefined` field values.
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
  return stripUndefinedDeep({
    meta: {
      cycle: state.year ?? 1,
      victories: state.flags?.oneTimeQuests?.victories ?? 0,
      bestAssetValue: state.flags?.oneTimeQuests?.bestAssetValue ?? 0,
    },
    run: persistedRun,
    savedAt: safeSavedAt,
    deviceId: deviceId.slice(0, 64),
    schemaVersion: 1,
  });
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
