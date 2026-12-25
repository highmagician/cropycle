import { Injectable, computed, inject, signal } from '@angular/core';
import {
  CARDS,
  FESTIVALS,
  GAME_CONSTANTS,
  QUALITY_MULTIPLIERS,
  RECIPES,
  SEASON_MAP,
} from '../constants/game-data.constants';
import { GAME_ENGINE_API } from '../engine/game-engine.api';
import {
  AssetBreakdown,
  CraftPayload,
  GameSaveState,
  InventoryStack,
  SceneId,
  TradePayload,
} from '../models/game-save.models';

/**
 * Reactive Single Source of Truth using Angular Signals.
 * Strictly delegates all state mutations to the injected GAME_ENGINE_API.
 */
@Injectable({ providedIn: 'root' })
export class GameStateService {
  private readonly engine = inject(GAME_ENGINE_API);

  private readonly _state = signal<GameSaveState | null>(null);
  private readonly _isBusy = signal<boolean>(false);

  // =========================================================================
  // Read-Only Signals & Computed View Selectors
  // =========================================================================

  readonly state = this._state.asReadonly();
  readonly isBusy = this._isBusy.asReadonly();

  readonly year = computed(() => this._state()?.year ?? 1);
  readonly week = computed(() => this._state()?.week ?? 1);
  readonly seasonId = computed(() => this._state()?.season ?? 'spring');
  readonly season = computed(() => SEASON_MAP[this.seasonId()]);
  readonly activeScene = computed<SceneId>(() => this._state()?.activeScene ?? 'farm');
  readonly phase = computed(() => this._state()?.phase ?? 'playing');

  readonly weekInSeason = computed(
    () => ((this.week() - 1) % GAME_CONSTANTS.WEEKS_PER_SEASON) + 1,
  );
  readonly weeksUntilNextSeason = computed(
    () => GAME_CONSTANTS.WEEKS_PER_SEASON - this.weekInSeason() + 1,
  );
  readonly weeksUntilYearEnd = computed(() => Math.max(0, GAME_CONSTANTS.MAX_WEEKS - this.week()));

  readonly activeFestival = computed(() => FESTIVALS[this.week()] ?? null);

  readonly plots = computed(() => this._state()?.plots ?? []);
  readonly cropPlots = computed(() => this.plots().filter((p) => p.kind === 'crop'));
  readonly toolStations = computed(() => this.plots().filter((p) => p.kind === 'tool_station'));
  readonly ownedTools = computed(() => this._state()?.tools ?? []);
  readonly marketStock = computed(() => this._state()?.marketStock ?? []);
  readonly villageVisitors = computed(() => this._state()?.villageVisitors ?? []);
  readonly activeBroadcasts = computed(() => this._state()?.activeBroadcasts ?? []);
  readonly canForage = computed(() => {
    const s = this._state();
    if (!s) return false;
    return (
      !s.flags.world.foragedThisWeek &&
      s.inventory.length === 0 &&
      !s.plots.some((p) => p.job !== null)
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

  readonly inventory = computed(() => this._state()?.inventory ?? []);
  readonly bagCount = computed(() => this.inventory().length);

  readonly goldCount = computed(
    () => this.inventory().filter((c) => c.cardId === GAME_CONSTANTS.GOLD_CARD_ID).length,
  );

  readonly readyHarvestCount = computed(
    () => this.plots().filter((p) => p.job && p.job.remainingWeeks === 0).length,
  );

  readonly debtTarget = computed(() => {
    const s = this._state();
    if (!s) return GAME_CONSTANTS.BASE_DEBT_TARGET;
    const discount =
      s.flags.npcFavor.kamphon >= GAME_CONSTANTS.CREDITOR_FAVOR_DISCOUNT_HEARTS
        ? GAME_CONSTANTS.CREDITOR_FAVOR_DISCOUNT_AMOUNT
        : 0;
    return GAME_CONSTANTS.BASE_DEBT_TARGET - discount;
  });

  readonly assetBreakdown = computed<AssetBreakdown>(() => {
    const s = this._state();
    if (!s) {
      return { stationsValue: 0, toolsValue: 0, goodsValue: 0, goldValue: 0, total: 0 };
    }

    let stationsValue = 0;
    let producingValue = 0;
    for (const plot of s.plots) {
      stationsValue += CARDS[plot.stationId]?.assetValue ?? 0;
      if (plot.job) {
        producingValue +=
          this.computeSellValue(s, plot.job.outputId, plot.job.quality) * plot.job.qty;
      }
    }

    const toolsValue = s.tools.reduce((sum, tid) => sum + (CARDS[tid]?.assetValue ?? 0), 0);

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

  readonly availableSeeds = computed(() =>
    this.inventoryStacks().filter((st) => CARDS[st.cardId]?.subtype === 'seed'),
  );

  // =========================================================================
  // Command Dispatchers (Delegate to Injected Engine)
  // =========================================================================

  async load(saveId = 'default'): Promise<void> {
    this._isBusy.set(true);
    try {
      const loaded = await this.engine.loadState(saveId);
      this._state.set(loaded);
    } finally {
      this._isBusy.set(false);
    }
  }

  async resetProgress(saveId = 'default'): Promise<void> {
    this._isBusy.set(true);
    try {
      const fresh = await this.engine.resetProgress(saveId);
      this._state.set(fresh);
    } finally {
      this._isBusy.set(false);
    }
  }

  async plantCrop(plotId: string, seedId: string): Promise<void> {
    const current = this._state();
    if (!current) return;
    const next = await this.engine.plantCrop(current, plotId, seedId);
    this._state.set(next);
  }

  async harvestPlot(plotId: string): Promise<void> {
    const current = this._state();
    if (!current) return;
    const next = await this.engine.harvestPlot(current, plotId);
    this._state.set(next);
  }

  async craftItem(payload: CraftPayload): Promise<void> {
    const current = this._state();
    if (!current) return;
    const next = await this.engine.craftItem(current, payload);
    this._state.set(next);
  }

  async executeTrade(payload: TradePayload): Promise<void> {
    const current = this._state();
    if (!current) return;
    const next = await this.engine.executeTrade(current, payload);
    this._state.set(next);
  }

  async endWeek(): Promise<void> {
    const current = this._state();
    if (!current) return;
    const next = await this.engine.endWeek(current);
    this._state.set(next);
  }

  async forageWildHerb(): Promise<void> {
    const current = this._state();
    if (!current) return;
    const next = await this.engine.forageWildHerb(current);
    this._state.set(next);
  }

  async switchScene(scene: SceneId): Promise<void> {
    const current = this._state();
    if (!current) return;
    const next = await this.engine.switchScene(current, scene);
    this._state.set(next);
  }

  async skipTutorial(): Promise<void> {
    const current = this._state();
    if (!current) return;
    const next = await this.engine.skipTutorial(current);
    this._state.set(next);
  }

  async completeTutorial(): Promise<void> {
    const current = this._state();
    if (!current) return;
    const next = await this.engine.completeTutorial(current);
    this._state.set(next);
  }

  async restartTutorial(): Promise<void> {
    const current = this._state();
    if (!current) return;
    const next = await this.engine.restartTutorial(current);
    this._state.set(next);
  }

  getBuyValue(cardId: string): number {
    const s = this._state();
    const def = CARDS[cardId];
    if (!def) return 0;
    if (def.id === GAME_CONSTANTS.GOLD_CARD_ID) return 1;
    let val = def.buyValue;
    if (s) {
      if (def.subtype === 'seed' && s.flags.npcFavor.somsri >= 4) val = Math.max(1, val - 1);
      if (def.type === 'station' && s.flags.npcFavor.tom >= 2) val = Math.max(2, val - 2);
      const sellVal = this.computeSellValue(s, cardId, 'normal');
      if (def.type !== 'currency' && val <= sellVal) {
        val = sellVal + 1;
      }
    }
    return val;
  }

  getRecipesForStation(stationId: string) {
    return RECIPES.filter((r) => r.stations.includes(stationId));
  }

  // =========================================================================
  // Pure Read-Only Valuation Helper for Computed Signals
  // =========================================================================

  private computeSellValue(
    state: GameSaveState,
    cardId: string,
    quality: 'normal' | 'silver' | 'gold',
  ): number {
    const def = CARDS[cardId];
    if (!def) return 0;
    if (def.id === GAME_CONSTANTS.GOLD_CARD_ID) return 1;
    if (def.tier === 0 || def.subtype === 'seed') return 0;

    let val = def.sellValue;
    if (def.subtype === 'processed') {
      if (state.flags.oneTimeQuests.unlockedUpgrades.includes('artisan_seal')) val += 1;
      if (state.flags.npcFavor.mint >= 4) val += 1;
    }
    return Math.round(val * (QUALITY_MULTIPLIERS[quality]?.mult ?? 1));
  }
}
