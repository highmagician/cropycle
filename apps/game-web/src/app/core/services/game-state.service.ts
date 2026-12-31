import { Injectable, computed, inject, signal } from '@angular/core';
import { GameContentStore } from '../content/game-content.store';
import { GAME_CONSTANTS, countUsedManDays } from '../constants/game-data.constants';
import { GAME_ENGINE_API } from '../engine/game-engine.api';
import {
  AssetBreakdown,
  CraftPayload,
  GameSaveState,
  InventoryStack,
  NpcId,
  QuestChainDefinition,
  QuestChainStep,
  SceneId,
  SeasonDefinition,
  SeasonEndResolvePayload,
  ShortQuestState,
  TradeOfferItem,
  TradePayload,
  getJobOutputs,
} from '../models/game-save.models';
import { CloudSyncService } from './cloud-sync.service';

export interface ActiveNpcChainQuest {
  chain: QuestChainDefinition;
  step: QuestChainStep;
  stepIdx: number;
  totalSteps: number;
  reqHearts: number;
  currentHearts: number;
  unlockedByHearts: boolean;
  ready: boolean;
}

export interface ActiveNpcShortQuest extends ShortQuestState {
  ready: boolean;
  isFirstTime: boolean;
}

const FALLBACK_SEASON: SeasonDefinition = {
  id: 'summer',
  name: 'Summer',
  th: 'ฤดูร้อน',
  icon: '☀️',
  themeClass: 'theme-summer',
  desc: '',
};

/**
 * Reactive Single Source of Truth using Angular Signals.
 * Strictly delegates all state mutations to the injected GAME_ENGINE_API,
 * loads game content via GAME_CONTENT_API (GameContentStore), and coordinates
 * optional Google Auth + Firestore cloud sync.
 */
@Injectable({ providedIn: 'root' })
export class GameStateService {
  private readonly engine = inject(GAME_ENGINE_API);
  readonly content = inject(GameContentStore);
  readonly cloudSync = inject(CloudSyncService);

  private readonly _state = signal<GameSaveState | null>(null);
  private readonly _isBusy = signal<boolean>(false);

  // =========================================================================
  // Read-Only Signals & Computed View Selectors
  // =========================================================================

  readonly state = this._state.asReadonly();
  readonly isBusy = this._isBusy.asReadonly();

  readonly year = computed(() => this._state()?.year ?? 1);
  readonly week = computed(() => this._state()?.week ?? 1);
  readonly seasonId = computed(() => this._state()?.season ?? 'summer');
  readonly season = computed(() => this.content.seasonMap()[this.seasonId()] ?? FALLBACK_SEASON);
  readonly activeScene = computed<SceneId>(() => this._state()?.activeScene ?? 'farm');
  readonly phase = computed(() => this._state()?.phase ?? 'playing');
  readonly seasonalMission = computed(() => this._state()?.seasonalMission ?? null);

  readonly weekInSeason = computed(
    () => ((this.week() - 1) % GAME_CONSTANTS.WEEKS_PER_SEASON) + 1,
  );
  readonly weeksUntilNextSeason = computed(
    () => GAME_CONSTANTS.WEEKS_PER_SEASON - this.weekInSeason() + 1,
  );
  readonly weeksUntilYearEnd = computed(() => Math.max(0, GAME_CONSTANTS.MAX_WEEKS - this.week()));

  readonly activeFestival = computed(() => this.content.festivals()[this.week()] ?? null);

  readonly plots = computed(() => this._state()?.plots ?? []);
  readonly cropPlots = computed(() => this.plots().filter((p) => p.kind === 'crop'));
  readonly toolStations = computed(() => this.plots().filter((p) => p.kind === 'tool_station'));
  readonly ownedTools = computed(() => this._state()?.tools ?? []);
  readonly marketStock = computed(() => this._state()?.marketStock ?? []);
  readonly villageVisitors = computed(() => this._state()?.villageVisitors ?? []);
  readonly activeBroadcasts = computed(() => this._state()?.activeBroadcasts ?? []);
  readonly maxManDays = computed(
    () =>
      GAME_CONSTANTS.MAX_MAN_DAYS_PER_WEEK +
      (this._state()?.flags.oneTimeQuests.unlockedUpgrades.includes('mint_extra_manday') ? 1 : 0),
  );
  readonly usedManDays = computed(() => countUsedManDays(this.plots()));
  readonly remainingManDays = computed(() => Math.max(0, this.maxManDays() - this.usedManDays()));
  readonly canForage = computed(() => {
    const s = this._state();
    if (!s) return false;
    return (
      !s.flags.world.foragedThisWeek &&
      s.inventory.length === 0 &&
      !s.plots.some((p) => p.job !== null)
    );
  });
  readonly canDigPlot = computed(() => {
    const s = this._state();
    if (!s) return false;
    return (
      !s.flags.world.dugPlotThisWeek &&
      s.tools.includes('hoe') &&
      this.remainingManDays() > 0
    );
  });
  readonly tutorialStep = computed<number | null>(
    () => this._state()?.flags.world.tutorialStep ?? null,
  );
  readonly tutorialDone = computed<boolean>(
    () => this._state()?.flags.world.tutorialDone ?? false,
  );
  readonly isTutorialReplay = computed<boolean>(
    () => this._state()?.flags.world.tutorialRewardClaimed ?? false,
  );
  readonly pendingSeasonIntro = computed<boolean>(
    () => Boolean(this._state()?.flags.world.pendingSeasonIntro),
  );
  readonly pendingSeasonEnd = computed<boolean>(
    () => Boolean(this._state()?.flags.world.pendingSeasonEnd),
  );

  readonly unlockedUpgrades = computed(
    () => this._state()?.flags.oneTimeQuests.unlockedUpgrades ?? [],
  );

  readonly inventory = computed(() => this._state()?.inventory ?? []);
  readonly bagCount = computed(() => this.inventory().length);

  readonly goldCount = computed(
    () => this.inventory().filter((c) => c.cardId === GAME_CONSTANTS.GOLD_CARD_ID).length,
  );

  readonly readyHarvestCount = computed(
    () => this.plots().filter((p) => p.job && p.job.remainingWeeks === 0).length,
  );

  readonly debtTarget = computed(() => {
    const m = this.seasonalMission();
    if (m) return m.targetAssets;
    return GAME_CONSTANTS.BASE_DEBT_TARGET;
  });

  readonly sellableBagValue = computed(() =>
    this.inventoryStacks().reduce((sum, st) => sum + st.unitSellValue * st.count, 0),
  );

  readonly eligibleMissionStacks = computed<InventoryStack[]>(() => {
    const m = this.seasonalMission();
    const stacks = this.inventoryStacks();
    if (!m) return [];
    const allowed = m.deliveryRule?.allowedCardIds;
    if (allowed && allowed.length > 0) {
      return stacks.filter((st) => allowed.includes(st.cardId));
    }
    return stacks.filter((st) => st.unitSellValue > 0);
  });

  readonly seasonalMissionUnit = computed(() =>
    this.seasonalMission()?.objectiveType === 'deliver_items' ? ' ชิ้น' : 'G',
  );

  readonly seasonalMissionCurrentValue = computed(() => {
    const m = this.seasonalMission();
    if (m?.objectiveType === 'deliver_items') {
      return this.eligibleMissionStacks().reduce((sum, st) => sum + st.count, 0);
    }
    if (m?.objectiveType === 'deliver_value') {
      return this.eligibleMissionStacks().reduce(
        (sum, st) => sum + st.unitSellValue * st.count,
        0,
      );
    }
    return this.assetBreakdown().total;
  });

  readonly isSeasonalMissionReady = computed(() => {
    const m = this.seasonalMission();
    return Boolean(
      m && m.status === 'active' && this.seasonalMissionCurrentValue() >= m.targetAssets,
    );
  });

  readonly assetBreakdown = computed<AssetBreakdown>(() => {
    const s = this._state();
    if (!s) {
      return { stationsValue: 0, toolsValue: 0, goodsValue: 0, goldValue: 0, total: 0 };
    }
    const cards = this.content.cards();

    let stationsValue = 0;
    let producingValue = 0;
    for (const plot of s.plots) {
      stationsValue += cards[plot.stationId]?.assetValue ?? 0;
      if (plot.job) {
        for (const out of getJobOutputs(plot.job)) {
          producingValue += this.computeSellValue(s, out.cardId, plot.job.quality) * out.qty;
        }
      }
    }

    const attributes = this.content.attributes();
    const toolsValue = s.tools.reduce(
      (sum, tid) => sum + (cards[tid]?.assetValue ?? attributes[tid]?.assetValue ?? 0),
      0,
    );

    let goldValue = 0;
    let goodsValue = producingValue;
    for (const item of s.inventory) {
      if (item.cardId === GAME_CONSTANTS.GOLD_CARD_ID) {
        goldValue += 1;
      } else {
        goodsValue += this.computeSellValue(s, item.cardId, item.quality);
      }
    }

    return {
      stationsValue,
      toolsValue,
      goodsValue,
      goldValue,
      total: stationsValue + toolsValue + goodsValue + goldValue,
    };
  });

  readonly inventoryStacks = computed<InventoryStack[]>(() => {
    const s = this._state();
    if (!s) return [];

    const map = new Map<string, InventoryStack>();
    for (const card of s.inventory) {
      const key = `${card.cardId}::${card.quality}`;
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
        existing.uids.push(card.uid);
      } else {
        map.set(key, {
          key,
          cardId: card.cardId,
          tier: card.tier,
          quality: card.quality,
          count: 1,
          uids: [card.uid],
          unitSellValue: this.computeSellValue(s, card.cardId, card.quality),
        });
      }
    }
    return Array.from(map.values());
  });

  readonly availableSeeds = computed(() => {
    const cards = this.content.cards();
    return this.inventoryStacks().filter((st) => cards[st.cardId]?.subtype === 'seed');
  });

  // =========================================================================
  // Command Dispatchers (Delegate to Injected Engine + Trigger Cloud Sync)
  // =========================================================================

  async load(saveId = 'default'): Promise<void> {
    this._isBusy.set(true);
    try {
      await this.content.ensureLoaded();
      const loaded = await this.engine.loadState(saveId);
      this._state.set(loaded);

      // Initialize Firebase Auth + Spark-plan-friendly Firestore Backup/Sync
      this.cloudSync.init(
        () => this._state(),
        async (cloudState) => {
          const imported = await this.engine.importSaveState(cloudState);
          this._state.set(imported);
        },
        saveId,
      );
    } finally {
      this._isBusy.set(false);
    }
  }

  async resetProgress(saveId = 'default'): Promise<void> {
    this._isBusy.set(true);
    try {
      const fresh = await this.engine.resetProgress(saveId);
      this._state.set(fresh);
      if (this.cloudSync.isSignedIn()) {
        await this.cloudSync.pushNow(true);
      }
    } finally {
      this._isBusy.set(false);
    }
  }

  async plantCrop(plotId: string, seedId: string): Promise<void> {
    const current = this._state();
    if (!current) return;
    const next = await this.engine.plantCrop(current, plotId, seedId);
    this.commitState(next);
  }

  async digFarmPlot(): Promise<void> {
    const current = this._state();
    if (!current) return;
    const next = await this.engine.digFarmPlot(current);
    this.commitState(next);
  }

  async cancelPlotAction(plotId: string): Promise<void> {
    const current = this._state();
    if (!current) return;
    const next = await this.engine.cancelPlotAction(current, plotId);
    this.commitState(next);
  }

  async harvestPlot(plotId: string): Promise<void> {
    const current = this._state();
    if (!current) return;
    const next = await this.engine.harvestPlot(current, plotId);
    this.commitState(next);
  }

  async craftItem(payload: CraftPayload): Promise<void> {
    const current = this._state();
    if (!current) return;
    const next = await this.engine.craftItem(current, payload);
    this.commitState(next);
  }

  async executeTrade(payload: TradePayload): Promise<void> {
    const current = this._state();
    if (!current) return;
    const next = await this.engine.executeTrade(current, payload);
    this.commitState(next);
  }

  async endWeek(): Promise<void> {
    const current = this._state();
    if (!current) return;
    const next = await this.engine.endWeek(current);
    this.commitState(next);
  }

  async forageWildHerb(): Promise<void> {
    const current = this._state();
    if (!current) return;
    const next = await this.engine.forageWildHerb(current);
    this.commitState(next);
  }

  async switchScene(scene: SceneId): Promise<void> {
    const current = this._state();
    if (!current) return;
    const next = await this.engine.switchScene(current, scene);
    this._state.set(next);
  }

  async completeQuestChainStep(chainId: string): Promise<void> {
    const current = this._state();
    if (!current) return;
    const next = await this.engine.completeQuestChainStep(current, chainId);
    this.commitState(next);
  }

  async completeShortQuest(npcId: NpcId, questId?: string): Promise<void> {
    const current = this._state();
    if (!current) return;
    const next = await this.engine.completeShortQuest(current, npcId, questId);
    this.commitState(next);
  }

  async claimSeasonalMission(offer?: TradeOfferItem[]): Promise<void> {
    const current = this._state();
    if (!current) return;
    const next = await this.engine.claimSeasonalMission(current, offer);
    this.commitState(next);
  }

  async dismissSeasonIntro(): Promise<void> {
    const current = this._state();
    if (!current) return;
    const next = await this.engine.dismissSeasonIntro(current);
    this.commitState(next);
  }

  async resolveSeasonEnd(payload: SeasonEndResolvePayload): Promise<void> {
    const current = this._state();
    if (!current) return;
    const next = await this.engine.resolveSeasonEnd(current, payload);
    this.commitState(next);
  }

  async skipTutorial(): Promise<void> {
    const current = this._state();
    if (!current) return;
    const next = await this.engine.skipTutorial(current);
    this.commitState(next);
  }

  async completeTutorial(): Promise<void> {
    const current = this._state();
    if (!current) return;
    const next = await this.engine.completeTutorial(current);
    this.commitState(next);
  }

  async restartTutorial(): Promise<void> {
    const current = this._state();
    if (!current) return;
    const next = await this.engine.restartTutorial(current);
    this._state.set(next);
  }

  // =========================================================================
  // Quest & Valuation Selectors
  // =========================================================================

  countInInventory(cardId: string): number {
    return this.inventory().filter((c) => c.cardId === cardId).length;
  }

  countReadyFarmPlots(): number {
    const s = this._state();
    if (!s) return 0;
    return s.plots.filter((p) => p.stationId === 'farm_plot' && (p.diggingWeeks ?? 0) === 0).length;
  }

  getNpcActiveQuests(npcId: NpcId): {
    chainSteps: ActiveNpcChainQuest[];
    shortQuests: ActiveNpcShortQuest[];
    shortQuest: ActiveNpcShortQuest | null;
  } {
    const s = this._state();
    if (!s) return { chainSteps: [], shortQuests: [], shortQuest: null };

    const readyPlots = this.countReadyFarmPlots();
    const currentHearts = s.flags.npcFavor[npcId] ?? 0;
    const chainSteps: ActiveNpcChainQuest[] = [];
    for (const chain of this.content.questChains()) {
      const idx = s.flags.oneTimeQuests.questChainProgress[chain.id] ?? 0;
      if (idx < chain.steps.length) {
        const step = chain.steps[idx];
        if (step.npcId === npcId) {
          const reqHearts = step.reqHearts ?? 0;
          const unlockedByHearts = currentHearts >= reqHearts;
          const reqReadyPlots = step.reqReadyPlots ?? 0;
          const ready =
            unlockedByHearts &&
            readyPlots >= reqReadyPlots &&
            step.reqs.every((r) => this.countInInventory(r.cardId) >= r.qty);
          chainSteps.push({
            chain,
            step,
            stepIdx: idx,
            totalSteps: chain.steps.length,
            reqHearts,
            currentHearts,
            unlockedByHearts,
            ready,
          });
        }
      }
    }

    const completedThisYear = s.flags.world.completedShortQuestIdsThisYear ?? [];
    const pool = this.content.shortQuestPool()[npcId] ?? [];
    const shortQuests: ActiveNpcShortQuest[] = pool
      .filter(
        (q) =>
          (!q.season || q.season === s.season) &&
          currentHearts >= (q.reqHearts ?? 0) &&
          !completedThisYear.includes(q.id),
      )
      .sort((a, b) => (a.reqHearts ?? 0) - (b.reqHearts ?? 0))
      .map((q) => ({
        ...q,
        completed: false,
        ready: q.reqs.every((r) => this.countInInventory(r.cardId) >= r.qty),
        isFirstTime: !s.flags.oneTimeQuests.completedShortQuestIds.includes(q.id),
      }));

    return {
      chainSteps,
      shortQuests,
      shortQuest: shortQuests[0] ?? null,
    };
  }

  getBuyValue(cardId: string): number {
    const s = this._state();
    const def = this.content.cards()[cardId];
    if (!def) return 0;
    if (def.id === GAME_CONSTANTS.GOLD_CARD_ID) return 1;
    let val = def.buyValue;
    if (s) {
      if (
        def.subtype === 'seed' &&
        s.flags.oneTimeQuests.unlockedUpgrades.includes('somsri_seed_discount')
      ) {
        val = Math.max(1, val - 1);
      }
      if (
        def.type === 'station' &&
        s.flags.oneTimeQuests.unlockedUpgrades.includes('tom_station_discount')
      ) {
        val = Math.max(2, val - 2);
      }
      const sellVal = this.computeSellValue(s, cardId, 'normal');
      if (def.type !== 'currency' && val <= sellVal) {
        val = sellVal + 1;
      }
    }
    return val;
  }

  getRecipesForStation(stationId: string) {
    return this.content.recipes().filter((r) => r.stations.includes(stationId));
  }

  private commitState(next: GameSaveState): void {
    this._state.set(next);
    this.cloudSync.markDirty();
  }

  private computeSellValue(
    state: GameSaveState,
    cardId: string,
    quality: 'normal' | 'silver' | 'gold',
  ): number {
    const def = this.content.cards()[cardId];
    if (!def) return 0;
    if (def.id === GAME_CONSTANTS.GOLD_CARD_ID) return 1;
    if (def.tier === 0 || def.subtype === 'seed') return 0;

    let val = def.sellValue;
    if (def.subtype === 'processed') {
      if (state.flags.oneTimeQuests.unlockedUpgrades.includes('artisan_seal')) val += 1;
      if (state.flags.oneTimeQuests.unlockedUpgrades.includes('mint_processed_bonus')) val += 1;
    }
    const mult = this.content.bundle()?.qualityMultipliers[quality]?.mult ?? 1;
    let finalVal = Math.round(val * mult);
    if (
      finalVal > 0 &&
      state.flags.oneTimeQuests.unlockedUpgrades.includes('somsri_sell_bonus_10')
    ) {
      finalVal = Math.ceil(finalVal * 1.1);
    }
    return finalVal;
  }
}
