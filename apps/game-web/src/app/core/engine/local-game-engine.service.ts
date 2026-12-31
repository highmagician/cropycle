import { Injectable, inject } from '@angular/core';
import {
  GAME_CONSTANTS,
  countUsedManDays,
  generateShortQuestsForSeason,
} from '../constants/game-data.constants';
import { GameContentBundle } from '../content/game-content.api';
import { GameContentStore } from '../content/game-content.store';
import {
  hydrateGameSave,
  readLocalSaveEnvelope,
  writeLocalSaveEnvelope,
} from './save-codec.helpers';
import {
  ActiveSeasonalMissionState,
  AssetBreakdown,
  BroadcastMessage,
  CardQuality,
  CraftPayload,
  GameSaveState,
  InventoryCard,
  MarketStockItem,
  NpcId,
  PlotSlot,
  QuestRequirement,
  QuestReward,
  RecipeDefinition,
  SceneId,
  SeasonEndResolvePayload,
  SeasonId,
  SeasonalMissionDefinition,
  SeasonalMissionDeliveryRule,
  SeasonalMissionObjectiveType,
  TradeOfferItem,
  TradePayload,
  getJobOutputs,
  getRecipeOutputs,
  getRecipeReqAttributes,
} from '../models/game-save.models';
import { GameEngineApi } from './game-engine.api';
import { addInventoryCards, removeInventoryCards } from './inventory.helpers';

@Injectable()
export class LocalGameEngineService implements GameEngineApi {
  private readonly content = inject(GameContentStore);

  private get bundle(): GameContentBundle {
    return this.content.requireBundle();
  }
  private get cards() {
    return this.bundle.cards;
  }
  private get recipes() {
    return this.bundle.recipes;
  }
  private get seasons() {
    return this.bundle.seasons;
  }
  private get festivals() {
    return this.bundle.festivals;
  }
  private get npcs() {
    return this.bundle.npcs;
  }
  private get roamingNpcIds() {
    return this.bundle.roamingNpcIds;
  }
  private get questChains() {
    return this.bundle.questChains;
  }
  private get shortQuestPool() {
    return this.bundle.shortQuestPool;
  }
  private get qualityMultipliers() {
    return this.bundle.qualityMultipliers;
  }
  private get seasonalSeedsBySeason() {
    return this.bundle.seasonalSeedsBySeason;
  }
  private get seasonalStoryMissions() {
    return this.bundle.seasonalStoryMissions;
  }
  private get repeatableSeasonalMissions() {
    return this.bundle.repeatableSeasonalMissions;
  }

  // =========================================================================
  // GameEngineApi Implementation (Synchronous Evaluation + Immediate Persist)
  // =========================================================================

  async loadState(saveId: string): Promise<GameSaveState> {
    await this.content.ensureLoaded();
    const key = this.storageKey(saveId);
    try {
      const envelope = readLocalSaveEnvelope(key);
      if (envelope) {
        const hydrated = hydrateGameSave(envelope.rawState, this.bundle);
        if (hydrated && hydrated.saveId && Array.isArray(hydrated.plots)) {
          this.ensureMigratedState(hydrated);
          return hydrated;
        }
      }
    } catch {
      // Fallback to a fresh save state if storage is unavailable or corrupted
    }

    const fresh = this.createInitialState(saveId);
    this.persist(fresh, false);
    return fresh;
  }

  async resetProgress(saveId: string): Promise<GameSaveState> {
    await this.content.ensureLoaded();
    try {
      localStorage.removeItem(this.storageKey(saveId));
    } catch {
      // Ignore storage errors gracefully
    }
    const fresh = this.createInitialState(saveId);
    this.persist(fresh);
    return fresh;
  }

  plantCrop(state: GameSaveState, plotId: string, seedId: string): Promise<GameSaveState> {
    const next = this.cloneState(state);
    const plot = next.plots.find((p) => p.id === plotId);
    const seedDef = this.cards[seedId];

    if (!plot || plot.job || (plot.diggingWeeks ?? 0) > 0 || !seedDef || seedDef.subtype !== 'seed') {
      return Promise.resolve(state);
    }

    const recipe = this.recipes.find(
      (r) =>
        r.stations.includes(plot.stationId) &&
        r.inputs.length === 1 &&
        r.inputs[0].cardId === seedId,
    );
    if (!recipe) {
      return Promise.resolve(state);
    }

    return this.craftItem(state, { plotId, recipeId: recipe.id });
  }

  private getMaxManDays(state: GameSaveState): number {
    return (
      GAME_CONSTANTS.MAX_MAN_DAYS_PER_WEEK +
      (state.flags.oneTimeQuests.unlockedUpgrades.includes('mint_extra_manday') ? 1 : 0)
    );
  }

  digFarmPlot(state: GameSaveState): Promise<GameSaveState> {
    if (
      state.flags.world.dugPlotThisWeek ||
      !state.tools.includes('hoe') ||
      countUsedManDays(state.plots) >= this.getMaxManDays(state)
    ) {
      return Promise.resolve(state);
    }

    const next = this.cloneState(state);
    next.flags.world.dugPlotThisWeek = true;
    next.plots.push({
      id: `plot-${this.uid()}`,
      stationId: 'farm_plot',
      kind: 'crop',
      job: null,
      diggingWeeks: 1,
      digStartedYear: next.year,
      digStartedWeek: next.week,
    });
    if (next.flags.world.tutorialStep === 1) {
      next.flags.world.tutorialStep = 2;
    }
    next.activeBroadcasts = this.buildBroadcasts(
      next,
      this.createBroadcast(
        'grandpa',
        'เริ่มขุดขยายแปลงปลูกใหม่แล้ว! ใช้ 1 MD รอ 1 สัปดาห์ก็พร้อมลงเมล็ดเลยนะหลาน (ขุดได้สัปดาห์ละ 1 แปลง)',
        'tip',
        next.week,
      ),
    );
    next.updatedAt = new Date().toISOString();
    this.persist(next);
    return Promise.resolve(next);
  }

  cancelPlotAction(state: GameSaveState, plotId: string): Promise<GameSaveState> {
    const next = this.cloneState(state);
    const plotIdx = next.plots.findIndex((p) => p.id === plotId);
    if (plotIdx === -1) {
      return Promise.resolve(state);
    }

    const plot = next.plots[plotIdx];

    // Case 1: Cancel digging a newly added plot
    if ((plot.diggingWeeks ?? 0) > 0) {
      const sameWeek =
        plot.digStartedYear === next.year && plot.digStartedWeek === next.week;
      next.plots.splice(plotIdx, 1);
      if (sameWeek) {
        next.flags.world.dugPlotThisWeek = false;
      }
      if (next.flags.world.tutorialStep === 2) {
        next.flags.world.tutorialStep = 1;
      }
      next.activeBroadcasts = this.buildBroadcasts(
        next,
        this.createBroadcast(
          'grandpa',
          sameWeek
            ? 'ยกเลิกการขุดแปลงปลูกใหม่แล้ว คืน 1 MD และสามารถสั่งขุดใหม่ได้ในสัปดาห์นี้นะหลาน'
            : 'ยกเลิกการขุดแปลงปลูกแล้ว คืน 1 MD ให้สัปดาห์นี้นะหลาน',
          'tip',
          next.week,
        ),
      );
      next.updatedAt = new Date().toISOString();
      this.persist(next);
      return Promise.resolve(next);
    }

    // Case 2: Cancel an active growing crop or crafting job (cannot cancel ready-to-harvest)
    if (!plot.job || plot.job.remainingWeeks <= 0) {
      return Promise.resolve(state);
    }

    const job = plot.job;
    const sameWeek = job.startedYear === next.year && job.startedWeek === next.week;
    const outDef = this.cards[job.outputId];

    if (sameWeek) {
      const inputsToRefund =
        job.consumedInputs ??
        this.recipes.find((r) => r.id === job.recipeId)?.inputs ??
        [];
      for (const inp of inputsToRefund) {
        const cardDef = this.cards[inp.cardId];
        if (cardDef && inp.qty > 0) {
          addInventoryCards(next.inventory, inp.cardId, cardDef.tier, inp.qty, () => this.uid(), 'normal');
        }
      }
    }

    plot.job = null;
    if (next.flags.world.tutorialStep === 10) {
      next.flags.world.tutorialStep = 9;
    }
    next.activeBroadcasts = this.buildBroadcasts(
      next,
      this.createBroadcast(
        'grandpa',
        sameWeek
          ? `ยกเลิกการ${plot.kind === 'crop' ? 'ปลูก' : 'ผลิต'} ${outDef?.th ?? job.outputId} แล้ว — คืนวัตถุดิบและคืน 1 MD ให้เรียบร้อย`
          : `ยกเลิกการ${plot.kind === 'crop' ? 'ปลูก' : 'ผลิต'} ${outDef?.th ?? job.outputId} แล้ว — คืน 1 MD ให้สัปดาห์นี้ (ไม่คืนวัตถุดิบที่ลงไว้สัปดาห์ก่อน)`,
        'tip',
        next.week,
      ),
    );
    next.updatedAt = new Date().toISOString();
    this.persist(next);
    return Promise.resolve(next);
  }

  harvestPlot(state: GameSaveState, plotId: string): Promise<GameSaveState> {
    const next = this.cloneState(state);
    const plot = next.plots.find((p) => p.id === plotId);

    if (!plot || !plot.job || plot.job.remainingWeeks > 0) {
      return Promise.resolve(state);
    }

    const { outputId, quality } = plot.job;
    const jobOutputs = getJobOutputs(plot.job);
    const addedLabels: string[] = [];

    for (const out of jobOutputs) {
      const def = this.cards[out.cardId];
      if (!def || out.qty <= 0) continue;
      addInventoryCards(next.inventory, out.cardId, def.tier, out.qty, () => this.uid(), quality);
      addedLabels.push(`${def.icon} ${def.th} ×${out.qty}`);
    }

    if (addedLabels.length === 0) {
      return Promise.resolve(state);
    }

    plot.job = null;

    if (next.flags.world.tutorialStep === 11 && outputId === 'turnip') {
      next.flags.world.tutorialStep = null;
      next.flags.world.tutorialDone = true;
      next.activeBroadcasts = this.buildBroadcasts(
        next,
        this.createBroadcast(
          'grandpa',
          `“เยี่ยมมากหลาน! ผ่านการฝึกสอนครบแล้ว — เก็บเกี่ยว ${addedLabels.join(' + ')} ชุดแรกเข้ากระเป๋าสำเร็จ! จากนี้ลุยสะสมของส่งหนี้ 40G ให้เสี่ยกำพลได้เลย!”`,
          'festival',
          next.week,
        ),
      );
    } else {
      next.activeBroadcasts = this.buildBroadcasts(
        next,
        this.createBroadcast(
          'grandpa',
          `เก็บเกี่ยว ${addedLabels.join(' + ')} เข้ากระเป๋าเรียบร้อยแล้วนะหลาน!`,
          'tip',
          next.week,
        ),
      );
    }
    next.updatedAt = new Date().toISOString();

    this.persist(next);
    return Promise.resolve(next);
  }

  craftItem(state: GameSaveState, payload: CraftPayload): Promise<GameSaveState> {
    if (countUsedManDays(state.plots) >= this.getMaxManDays(state)) {
      return Promise.resolve(state);
    }

    const next = this.cloneState(state);
    const plot = next.plots.find((p) => p.id === payload.plotId);
    const recipe = this.recipes.find((r) => r.id === payload.recipeId);

    if (!plot || plot.job || (plot.diggingWeeks ?? 0) > 0 || !recipe || !recipe.stations.includes(plot.stationId)) {
      return Promise.resolve(state);
    }

    const evalResult = this.evaluateRecipe(next, plot, recipe);
    if (!evalResult.canStart) {
      return Promise.resolve(state);
    }

    // Consume required input cards from inventory
    for (const inp of recipe.inputs) {
      next.inventory = removeInventoryCards(next.inventory, inp.cardId, inp.qty);
    }

    const primaryOut = evalResult.outputs[0] ?? { cardId: recipe.outputCardId, qty: evalResult.qty };
    plot.job = {
      recipeId: recipe.id,
      outputId: primaryOut.cardId,
      qty: primaryOut.qty,
      outputs: evalResult.outputs.length > 1 ? evalResult.outputs : undefined,
      remainingWeeks: evalResult.turns,
      totalWeeks: evalResult.turns,
      quality: 'normal',
      startedYear: next.year,
      startedWeek: next.week,
      consumedInputs: recipe.inputs.map((inp) => ({ cardId: inp.cardId, qty: inp.qty })),
    };

    if (next.flags.world.tutorialStep === 9 && recipe.id === 'grow_turnip') {
      next.flags.world.tutorialStep = 10;
    }

    const outputsLabel = evalResult.outputs
      .map((o) => {
        const def = this.cards[o.cardId];
        return `${def?.icon ?? ''} ${def?.th ?? o.cardId} ×${o.qty}`.trim();
      })
      .join(' + ');
    const stationDef = this.cards[plot.stationId];
    next.activeBroadcasts = this.buildBroadcasts(
      next,
      this.createBroadcast(
        'grandpa',
        `วาง ${outputsLabel} บน ${stationDef?.th ?? plot.stationId} (⏳ ${evalResult.turns} สัปดาห์ · 1 MD)`,
        'tip',
        next.week,
      ),
    );
    next.updatedAt = new Date().toISOString();

    this.persist(next);
    return Promise.resolve(next);
  }

  executeTrade(state: GameSaveState, payload: TradePayload): Promise<GameSaveState> {
    if (!payload.buy.length) {
      return Promise.resolve(state);
    }

    const next = this.cloneState(state);

    // 1. Calculate player offer Sell Value (enforcing Tier 0 Sell = 0G, Gold = 1G)
    let offerValue = 0;
    const uidsToRemove = new Set<string>();

    for (const offer of payload.offer) {
      if (offer.qty <= 0) continue;
      const quality: CardQuality = offer.quality ?? 'normal';
      const matching = next.inventory.filter(
        (c) => c.cardId === offer.cardId && c.quality === quality && !uidsToRemove.has(c.uid),
      );
      if (matching.length < offer.qty) {
        return Promise.resolve(state); // Insufficient cards in inventory
      }

      const unitSell = this.getSellValue(next, offer.cardId, quality);
      offerValue += unitSell * offer.qty;
      matching.slice(0, offer.qty).forEach((c) => uidsToRemove.add(c.uid));
    }

    // 2. Calculate market Buy Value (enforcing Buy > Sell for all non-currency goods)
    let buyCost = 0;
    for (const item of payload.buy) {
      if (item.qty <= 0) continue;
      const def = this.cards[item.cardId];
      if (!def) return Promise.resolve(state);
      const actualQty = def.type === 'tool' ? 1 : item.qty;
      buyCost += this.getBuyValue(next, item.cardId) * actualQty;
    }

    // 2.5. Enforce per-season shop purchase limits (e.g., Greenhouse max 1/season)
    const existingSeasonPurchases = next.flags.world.seasonPurchases ?? {};
    for (const item of payload.buy) {
      if (item.qty <= 0) continue;
      const def = this.cards[item.cardId];
      if (!def?.shopMaxPerSeason) continue;
      const alreadyBought = existingSeasonPurchases[def.id] ?? 0;
      if (alreadyBought + item.qty > def.shopMaxPerSeason) {
        return Promise.resolve(state);
      }
    }

    // 3. Barter rule: Offer Sell Value must be >= Cart Buy Value
    if (offerValue < buyCost) {
      return Promise.resolve(state);
    }

    // 4. Commit trade: remove offered cards and grant purchased items
    next.inventory = next.inventory.filter((c) => !uidsToRemove.has(c.uid));

    const boughtLabels: string[] = [];
    let boughtRadishSeed = false;
    for (const item of payload.buy) {
      if (item.qty <= 0) continue;
      const def = this.cards[item.cardId];
      if (!def) continue;
      const actualQty = def.type === 'tool' ? 1 : item.qty;
      if (def.id === 'turnip_seed') boughtRadishSeed = true;
      boughtLabels.push(`${def.icon} ${def.th}${actualQty > 1 ? ` ×${actualQty}` : ''}`);

      if (def.shopMaxPerSeason) {
        if (!next.flags.world.seasonPurchases) {
          next.flags.world.seasonPurchases = {};
        }
        next.flags.world.seasonPurchases[def.id] =
          (next.flags.world.seasonPurchases[def.id] ?? 0) + actualQty;
      }

      for (let i = 0; i < actualQty; i++) {
        if (def.type === 'station') {
          next.plots.push({
            id: this.uid(),
            stationId: def.id,
            kind: def.id === 'farm_plot' || def.id === 'greenhouse' ? 'crop' : 'tool_station',
            job: null,
          });
        } else if (def.type === 'tool') {
          if (!next.tools.includes(def.id)) {
            next.tools.push(def.id);
          }
        } else {
          next.inventory.push({
            uid: this.uid(),
            cardId: def.id,
            tier: def.tier,
            quality: 'normal',
          });
        }
      }
    }

    if (next.flags.world.tutorialStep === 6 && boughtRadishSeed) {
      next.flags.world.tutorialStep = 8;
    }

    // Refresh market stock to hide newly owned one-time tools and exhausted per-season items
    this.refreshMarketStock(next);

    next.activeBroadcasts = this.buildBroadcasts(
      next,
      this.createBroadcast(
        'somsri',
        `แลกเปลี่ยนสำเร็จจ้ะหลาน! ได้รับ ${boughtLabels.join(', ')}`,
        'tip',
        next.week,
      ),
    );
    next.updatedAt = new Date().toISOString();

    this.persist(next);
    return Promise.resolve(next);
  }

  endWeek(state: GameSaveState): Promise<GameSaveState> {
    const next = this.cloneState(state);

    // On the final week of a season (12, 24, 36, 48), if the seasonal mission is still active,
    // trigger the Season-End NPC Visit modal so the NPC arrives to collect items / offer choices.
    const isLastWeekOfSeason = next.week % GAME_CONSTANTS.WEEKS_PER_SEASON === 0;
    if (isLastWeekOfSeason && next.seasonalMission?.status === 'active') {
      next.flags.world.pendingSeasonEnd = true;
      next.updatedAt = new Date().toISOString();
      this.persist(next);
      return Promise.resolve(next);
    }

    this.advanceWeekInternal(next);
    this.persist(next);
    return Promise.resolve(next);
  }

  private advanceWeekInternal(next: GameSaveState, skipEmptyBagGrant = false): void {
    // 1. Advance all active plot & station countdown timers
    let newlyReadyCount = 0;
    for (const plot of next.plots) {
      if (plot.diggingWeeks && plot.diggingWeeks > 0) {
        plot.diggingWeeks -= 1;
        if (plot.diggingWeeks <= 0) {
          delete plot.diggingWeeks;
        }
      }
      if (plot.job && plot.job.remainingWeeks > 0) {
        plot.job.remainingWeeks -= 1;
        if (plot.job.remainingWeeks === 0) {
          newlyReadyCount++;
        }
      }
    }

    if (next.flags.world.tutorialStep === 2) {
      next.flags.world.tutorialStep = 3;
    } else if (
      next.flags.world.tutorialStep === 10 &&
      next.plots.some((p) => p.job && p.job.outputId === 'turnip' && p.job.remainingWeeks === 0)
    ) {
      next.flags.world.tutorialStep = 11;
    }

    // 2. Advance week & recalculate 12-week seasonal progression (seamless endless year rollover)
    let yearChanged = false;
    if (next.week >= GAME_CONSTANTS.MAX_WEEKS) {
      next.year += 1;
      next.week = 1;
      yearChanged = true;
    } else {
      next.week += 1;
    }

    const prevSeason = next.season;
    const nextSeason = this.getSeasonByWeek(next.week);
    const seasonChanged = yearChanged || nextSeason !== prevSeason;
    next.season = nextSeason;
    if (seasonChanged && nextSeason !== prevSeason) {
      this.adjustCropGrowthForSeasonTransition(next.plots, prevSeason, nextSeason);
    }
    next.activeScene = 'farm';
    next.flags.world.foragedThisWeek = false;
    next.flags.world.dugPlotThisWeek = false;

    const activeFestival = this.festivals[next.week] ?? null;
    next.flags.world.activeFestivalId = activeFestival ? activeFestival.id : null;
    next.villageVisitors = this.rollVillageVisitors(next.week);

    // 3. Soft-lock protection: free Radish Seed if bag & plots are empty (after tutorial)
    // (Skipped during tutorial so W2 starts with empty bag for foraging Wild Herb,
    // and skipped when the player intentionally forfeited their bag on a failed debt mission.)
    const hasAnyJob = next.plots.some((p) => p.job !== null);
    let extraNotice: BroadcastMessage | null = null;
    if (
      !skipEmptyBagGrant &&
      next.flags.world.tutorialStep === null &&
      next.inventory.length === 0 &&
      !hasAnyJob
    ) {
      next.inventory.push({
        uid: this.uid(),
        cardId: 'turnip_seed',
        tier: 0,
        quality: 'normal',
      });
      extraNotice = this.createBroadcast(
        'somsri',
        'ป้าเห็นกระเป๋าว่างเปล่า เอา 🌱 เมล็ดไชเท้า ไปตั้งตัวฟรี 1 ซองนะหลาน!',
        'tip',
        next.week,
      );
    }

    // 4. Handle seasonal transition (every 12 weeks, no carry-over of failed missions)
    if (seasonChanged) {
      if (yearChanged) {
        next.flags.world.completedShortQuestIdsThisYear = [];
      }
      next.flags.world.seasonPurchases = {};
      next.flags.world.lastSeasonNotified = nextSeason;
      next.flags.world.pendingSeasonEnd = false;
      this.refreshMarketStock(next);
      const nextSeasonIdx = this.seasons.findIndex((s) => s.id === nextSeason);
      next.shortQuests = generateShortQuestsForSeason(
        Math.max(0, nextSeasonIdx),
        this.shortQuestPool,
      );

      // Kamphon max-heart attribute: random 0-100 G gift at the end of every Winter
      let kamphonAngpaoMsg = '';
      if (
        prevSeason === 'winter' &&
        nextSeason !== 'winter' &&
        next.flags.oneTimeQuests.unlockedUpgrades.includes('kamphon_winter_angpao')
      ) {
        const bonusGold = Math.floor(Math.random() * 101);
        if (bonusGold > 0) {
          addInventoryCards(next.inventory, GAME_CONSTANTS.GOLD_CARD_ID, 1, bonusGold, () =>
            this.uid(),
          );
        }
        kamphonAngpaoMsg = ` · 🪙 เสี่ยกำพลแจกอั่งเปาสิ้นฤดูหนาว ${bonusGold}G!`;
      }

      // Quest-earned perk: free seasonal seed at the start of every new season
      if (next.flags.oneTimeQuests.unlockedUpgrades.includes('mint_seasonal_seed')) {
        const freeSeedBySeason: Record<SeasonId, string> = {
          summer: 'wheat_seed',
          autumn: 'gooseberry_seed',
          winter: 'turnip_seed',
          spring: 'turnip_seed',
        };
        const bonusSeedId = freeSeedBySeason[nextSeason];
        next.inventory.push({
          uid: this.uid(),
          cardId: bonusSeedId,
          tier: 0,
          quality: 'normal',
        });
      }

      // Always start the new season with a fresh seasonal mission and show its NPC intro popup
      next.seasonalMission = this.createSeasonalMissionForState(next, nextSeason);
      next.flags.world.pendingSeasonIntro = true;
      const newMission = next.seasonalMission;
      const missionUnit = newMission.objectiveType === 'deliver_items' ? ' ชิ้น' : 'G';
      const seasonDef = this.seasons.find((s) => s.id === nextSeason)!;
      extraNotice = this.createBroadcast(
        newMission.npcId,
        `เข้าสู่${yearChanged ? `ปีที่ ${next.year} ` : ''}${seasonDef.th} แล้ว! ภารกิจประจำฤดู: ${newMission.icon} "${newMission.title}" (เป้า ${newMission.targetAssets}${missionUnit})${kamphonAngpaoMsg}`,
        'festival',
        next.week,
      );
    } else if (activeFestival) {
      extraNotice = this.createBroadcast(
        'mint',
        `สัปดาห์นี้มี ${activeFestival.icon} ${activeFestival.name}! ชาวบ้านออกมารวมตัวกันที่หมู่บ้านครบทุกคนเลยค่ะ`,
        'festival',
        next.week,
      );
    } else if (newlyReadyCount > 0) {
      extraNotice = this.createBroadcast(
        'grandpa',
        `มีผลผลิตสุกพร้อมเก็บเกี่ยว ${newlyReadyCount} แปลงแล้วนะหลาน! 🧺`,
        'tip',
        next.week,
      );
    }

    next.activeBroadcasts = this.buildBroadcasts(next, extraNotice);
    next.updatedAt = new Date().toISOString();
  }

  forageWildHerb(state: GameSaveState): Promise<GameSaveState> {
    const hasItems = state.inventory.length > 0;
    const hasActiveJobs = state.plots.some((p) => p.job !== null);
    if (state.flags.world.foragedThisWeek || hasItems || hasActiveJobs) {
      return Promise.resolve(state);
    }

    const next = this.cloneState(state);
    next.flags.world.foragedThisWeek = true;

    const qty = next.flags.oneTimeQuests.unlockedUpgrades.includes('extra_hand') ? 2 : 1;
    for (let i = 0; i < qty; i++) {
      next.inventory.push({
        uid: this.uid(),
        cardId: 'wild_herb',
        tier: 1,
        quality: 'normal',
      });
    }

    if (next.flags.world.tutorialStep === 4) {
      next.flags.world.tutorialStep = next.activeScene === 'village' ? 6 : 5;
    }

    next.activeBroadcasts = this.buildBroadcasts(
      next,
      this.createBroadcast(
        'grandpa',
        `เก็บ 🌿 สมุนไพรป่า ×${qty} เข้ากระเป๋าแล้ว! เอาไปแลกเมล็ดพันธุ์ที่ร้านป้าสมศรีได้เลย`,
        'tip',
        next.week,
      ),
    );
    next.updatedAt = new Date().toISOString();

    this.persist(next);
    return Promise.resolve(next);
  }

  switchScene(state: GameSaveState, scene: SceneId): Promise<GameSaveState> {
    const advanceToVillage = state.flags.world.tutorialStep === 5 && scene === 'village';
    const advanceToFarm = state.flags.world.tutorialStep === 8 && scene === 'farm';
    if (state.activeScene === scene && !advanceToVillage && !advanceToFarm) {
      return Promise.resolve(state);
    }
    const next = this.cloneState(state);
    next.activeScene = scene;
    if (advanceToVillage) {
      next.flags.world.tutorialStep = 6;
    } else if (advanceToFarm) {
      next.flags.world.tutorialStep = 9;
    }
    next.updatedAt = new Date().toISOString();
    this.persist(next);
    return Promise.resolve(next);
  }

  completeQuestChainStep(state: GameSaveState, chainId: string): Promise<GameSaveState> {
    const chain = this.questChains.find((c) => c.id === chainId);
    if (!chain) return Promise.resolve(state);

    const idx = state.flags.oneTimeQuests.questChainProgress[chainId] ?? 0;
    const step = chain.steps[idx];
    if (!step) return Promise.resolve(state);

    // Friendship hearts & ready farm plots gate quest unlock
    const reqHearts = step.reqHearts ?? 0;
    const currentHearts = state.flags.npcFavor[step.npcId] ?? 0;
    const reqReadyPlots = step.reqReadyPlots ?? 0;
    const readyPlots = state.plots.filter(
      (p) => p.stationId === 'farm_plot' && (p.diggingWeeks ?? 0) === 0,
    ).length;
    if (
      currentHearts < reqHearts ||
      readyPlots < reqReadyPlots ||
      !this.canFulfillReqs(state.inventory, step.reqs)
    ) {
      return Promise.resolve(state);
    }

    const next = this.cloneState(state);
    this.consumeReqs(next, step.reqs);
    next.flags.oneTimeQuests.questChainProgress[chainId] = idx + 1;
    this.applyNpcHearts(next, step.hearts);
    this.grantQuestReward(next, step.reward);

    if (next.flags.world.tutorialStep === 3 && chainId === 'grandpa_farming') {
      next.flags.world.tutorialStep = 4;
    }

    next.activeBroadcasts = this.buildBroadcasts(
      next,
      this.createBroadcast(step.npcId, step.doneText, 'festival', next.week),
    );
    next.updatedAt = new Date().toISOString();
    this.persist(next);
    return Promise.resolve(next);
  }

  completeShortQuest(
    state: GameSaveState,
    npcId: NpcId,
    questId?: string,
  ): Promise<GameSaveState> {
    const completedThisYear = state.flags.world.completedShortQuestIdsThisYear ?? [];
    const pool = this.shortQuestPool[npcId] ?? [];
    const currentHearts = state.flags.npcFavor[npcId] ?? 0;

    const target = questId
      ? pool.find((q) => q.id === questId)
      : pool.find(
          (q) =>
            (!q.season || q.season === state.season) &&
            currentHearts >= (q.reqHearts ?? 0) &&
            !completedThisYear.includes(q.id),
        );

    if (
      !target ||
      (target.season && target.season !== state.season) ||
      currentHearts < (target.reqHearts ?? 0) ||
      completedThisYear.includes(target.id) ||
      !this.canFulfillReqs(state.inventory, target.reqs)
    ) {
      return Promise.resolve(state);
    }

    const next = this.cloneState(state);
    this.consumeReqs(next, target.reqs);

    if (!next.flags.world.completedShortQuestIdsThisYear) {
      next.flags.world.completedShortQuestIdsThisYear = [];
    }
    next.flags.world.completedShortQuestIdsThisYear.push(target.id);

    if (!next.flags.oneTimeQuests.completedShortQuestIds.includes(target.id)) {
      next.flags.oneTimeQuests.completedShortQuestIds.push(target.id);
    }

    // Legacy single-slot mirror (kept in sync if matching)
    if (npcId !== 'grandpa' && next.shortQuests?.[npcId]?.id === target.id) {
      next.shortQuests[npcId]!.completed = true;
    }

    // Every basic NPC quest awards +1 heart + its related item (+ max-heart attribute if tier 5)
    this.applyNpcHearts(next, { [npcId]: 1 });
    this.grantQuestReward(next, target.reward);

    const npc = this.npcs[npcId];
    const hearts = next.flags.npcFavor[npcId] ?? 0;
    const line = npc.dialogues[Math.min(npc.dialogues.length - 1, hearts)] ?? '';
    next.activeBroadcasts = this.buildBroadcasts(
      next,
      this.createBroadcast(npcId, line, 'tip', next.week),
    );
    next.updatedAt = new Date().toISOString();
    this.persist(next);
    return Promise.resolve(next);
  }

  private canFulfillReqs(inventory: InventoryCard[], reqs: QuestRequirement[]): boolean {
    return reqs.every(
      (req) => inventory.filter((c) => c.cardId === req.cardId).length >= req.qty,
    );
  }

  private consumeReqs(state: GameSaveState, reqs: QuestRequirement[]): void {
    for (const req of reqs) {
      state.inventory = removeInventoryCards(state.inventory, req.cardId, req.qty);
    }
  }

  private applyNpcHearts(
    state: GameSaveState,
    heartsMap: Partial<Record<NpcId, number>>,
  ): void {
    let changed = false;
    for (const [npcId, gain] of Object.entries(heartsMap) as Array<[NpcId, number]>) {
      if (!gain) continue;
      const oldH = state.flags.npcFavor[npcId] ?? 0;
      const nextH = Math.min(5, oldH + gain);
      if (nextH !== oldH) {
        state.flags.npcFavor[npcId] = nextH;
        changed = true;
      }
    }
    if (changed) {
      this.refreshMarketStock(state);
    }
  }

  private grantQuestReward(state: GameSaveState, reward: QuestReward): void {
    let shouldRefreshMarket = false;

    if (reward.type === 'tool' && reward.id) {
      if (!state.tools.includes(reward.id)) {
        state.tools.push(reward.id);
        shouldRefreshMarket = true;
      } else {
        addInventoryCards(state.inventory, GAME_CONSTANTS.GOLD_CARD_ID, 1, 5, () => this.uid());
      }
    } else if (reward.type === 'card' && reward.id) {
      const def = this.cards[reward.id];
      addInventoryCards(state.inventory, reward.id, def?.tier ?? 0, reward.qty ?? 1, () => this.uid());
    } else if (reward.type === 'meta') {
      if (reward.id && !state.flags.oneTimeQuests.unlockedUpgrades.includes(reward.id)) {
        state.flags.oneTimeQuests.unlockedUpgrades.push(reward.id);
        shouldRefreshMarket = true;
      }
    }

    // Quest-earned permanent perks
    if (reward.perk && !state.flags.oneTimeQuests.unlockedUpgrades.includes(reward.perk)) {
      state.flags.oneTimeQuests.unlockedUpgrades.push(reward.perk);
      shouldRefreshMarket = true;
      if (
        reward.perk === 'debt_discount_10' &&
        state.seasonalMission &&
        state.seasonalMission.status === 'active' &&
        state.seasonalMission.objectiveType !== 'deliver_items' &&
        state.seasonalMission.deliveryRule?.fixedTarget == null
      ) {
        state.seasonalMission.targetAssets = Math.max(
          state.seasonalMission.baselineAssets + 10,
          state.seasonalMission.targetAssets - GAME_CONSTANTS.CREDITOR_FAVOR_DISCOUNT_AMOUNT,
        );
      }
    }

    if (shouldRefreshMarket) {
      this.refreshMarketStock(state);
    }
  }

  private isCardEligibleForMission(
    state: GameSaveState,
    mission: ActiveSeasonalMissionState,
    cardId: string,
    quality: CardQuality,
  ): boolean {
    const allowed = mission.deliveryRule?.allowedCardIds;
    if (allowed && allowed.length > 0) {
      return allowed.includes(cardId);
    }
    return this.getSellValue(state, cardId, quality) > 0;
  }

  private validateAndConsumeDeliveryOffer(
    next: GameSaveState,
    mission: ActiveSeasonalMissionState,
    offer?: TradeOfferItem[],
  ): boolean {
    if (!offer || offer.length === 0) {
      return false;
    }
    let offerTotal = 0;
    const uidsToRemove = new Set<string>();

    for (const item of offer) {
      if (item.qty <= 0) continue;
      const quality: CardQuality = item.quality ?? 'normal';
      if (!this.isCardEligibleForMission(next, mission, item.cardId, quality)) {
        return false;
      }
      const matching = next.inventory.filter(
        (c) => c.cardId === item.cardId && c.quality === quality && !uidsToRemove.has(c.uid),
      );
      if (matching.length < item.qty) {
        return false;
      }
      if (mission.objectiveType === 'deliver_items') {
        offerTotal += item.qty;
      } else {
        offerTotal += this.getSellValue(next, item.cardId, quality) * item.qty;
      }
      matching.slice(0, item.qty).forEach((c) => uidsToRemove.add(c.uid));
    }

    if (offerTotal < mission.targetAssets) {
      return false;
    }

    next.inventory = next.inventory.filter((c) => !uidsToRemove.has(c.uid));
    return true;
  }

  claimSeasonalMission(
    state: GameSaveState,
    offer?: TradeOfferItem[],
  ): Promise<GameSaveState> {
    const mission = state.seasonalMission;
    if (!mission || mission.status !== 'active') {
      return Promise.resolve(state);
    }

    const next = this.cloneState(state);
    const nextMission = next.seasonalMission!;

    if (
      nextMission.objectiveType === 'deliver_value' ||
      nextMission.objectiveType === 'deliver_items'
    ) {
      if (!this.validateAndConsumeDeliveryOffer(next, nextMission, offer)) {
        return Promise.resolve(state);
      }
    } else {
      const assets = this.calculateAssetBreakdown(state);
      if (assets.total < mission.targetAssets) {
        return Promise.resolve(state);
      }
    }

    const rewardSummary = this.applySeasonalMissionCompletion(next, nextMission);
    nextMission.status = 'completed';

    const doneHeadline = nextMission.doneLines[0]?.text ?? `สำเร็จภารกิจ "${nextMission.title}"!`;
    next.activeBroadcasts = this.buildBroadcasts(
      next,
      this.createBroadcast(
        nextMission.npcId,
        `${doneHeadline} (${rewardSummary})`,
        'festival',
        next.week,
      ),
    );
    next.updatedAt = new Date().toISOString();
    this.persist(next);
    return Promise.resolve(next);
  }

  dismissSeasonIntro(state: GameSaveState): Promise<GameSaveState> {
    if (!state.flags.world.pendingSeasonIntro) {
      return Promise.resolve(state);
    }
    const next = this.cloneState(state);
    next.flags.world.pendingSeasonIntro = false;
    next.updatedAt = new Date().toISOString();
    this.persist(next);
    return Promise.resolve(next);
  }

  resolveSeasonEnd(
    state: GameSaveState,
    payload: SeasonEndResolvePayload,
  ): Promise<GameSaveState> {
    const mission = state.seasonalMission;
    if (!mission || mission.status !== 'active') {
      const next = this.cloneState(state);
      next.flags.world.pendingSeasonEnd = false;
      this.advanceWeekInternal(next);
      this.persist(next);
      return Promise.resolve(next);
    }

    const next = this.cloneState(state);
    const nextMission = next.seasonalMission!;
    const isDelivery =
      nextMission.objectiveType === 'deliver_value' ||
      nextMission.objectiveType === 'deliver_items';

    let skipEmptyBagGrant = false;
    if (payload.accepted) {
      if (isDelivery) {
        if (!this.validateAndConsumeDeliveryOffer(next, nextMission, payload.offer)) {
          return Promise.resolve(state);
        }
      } else {
        const assets = this.calculateAssetBreakdown(next);
        if (assets.total < nextMission.targetAssets) {
          return Promise.resolve(state);
        }
      }

      this.applySeasonalMissionCompletion(next, nextMission);
      nextMission.status = 'completed';
    } else {
      // Failed: no carry-over into the next season
      if (!next.flags.oneTimeQuests.failedSeasonalMissionIds) {
        next.flags.oneTimeQuests.failedSeasonalMissionIds = [];
      }
      if (!next.flags.oneTimeQuests.failedSeasonalMissionIds.includes(nextMission.id)) {
        next.flags.oneTimeQuests.failedSeasonalMissionIds.push(nextMission.id);
      }
      nextMission.status = 'failed';

      // Standard shortfall rule for delivery missions: take all matching items currently in bag
      const policy = nextMission.deliveryRule?.shortfallPolicy ?? (isDelivery ? 'take_matching' : 'none');
      if (isDelivery && policy === 'take_matching') {
        next.inventory = next.inventory.filter(
          (c) => !this.isCardEligibleForMission(next, nextMission, c.cardId, c.quality),
        );
        // When any sellable item was accepted (e.g. repay debt), let the player start empty-handed
        if (!nextMission.deliveryRule?.allowedCardIds?.length) {
          skipEmptyBagGrant = true;
        }
      }
    }

    next.flags.world.pendingSeasonEnd = false;
    this.advanceWeekInternal(next, skipEmptyBagGrant);
    this.persist(next);
    return Promise.resolve(next);
  }

  importSaveState(state: GameSaveState): Promise<GameSaveState> {
    const next = this.cloneState(state);
    this.ensureMigratedState(next);
    this.persist(next, false);
    return Promise.resolve(next);
  }

  skipTutorial(state: GameSaveState): Promise<GameSaveState> {
    const next = this.cloneState(state);
    next.flags.world.tutorialStep = null;
    next.flags.world.tutorialDone = true;
    // Mark reward claimed when skipping so a later mid-run replay cannot reset week or grant free items
    next.flags.world.tutorialRewardClaimed = true;
    next.updatedAt = new Date().toISOString();
    this.persist(next);
    return Promise.resolve(next);
  }

  completeTutorial(state: GameSaveState): Promise<GameSaveState> {
    const next = this.cloneState(state);
    const isFreshTutorial = !next.flags.world.tutorialRewardClaimed;

    next.flags.world.tutorialStep = null;
    next.flags.world.tutorialDone = true;
    next.flags.world.tutorialRewardClaimed = true;

    if (isFreshTutorial) {
      // Fresh game / post-reset tutorial ends at Week 2 with 2 Radish harvested
      next.week = 2;
      next.season = this.getSeasonByWeek(2);
      next.flags.world.foragedThisWeek = false;
      next.villageVisitors = this.rollVillageVisitors(2);

      const radishDef = this.cards['turnip'];
      for (let i = 0; i < 2; i++) {
        next.inventory.push({
          uid: this.uid(),
          cardId: 'turnip',
          tier: radishDef?.tier ?? 1,
          quality: 'normal',
        });
      }

      next.activeBroadcasts = this.buildBroadcasts(
        next,
        this.createBroadcast(
          'grandpa',
          '“เยี่ยมมากหลาน! ผ่าน Tutorial เข้าสู่สัปดาห์ที่ 2 พร้อมรับ 🥬 ไชเท้า ×2 เข้ากระเป๋าเรียบร้อยแล้ว!”',
          'festival',
          next.week,
        ),
      );
    } else {
      // Replay without reset: preserve real week and inventory without adding items
      next.activeBroadcasts = this.buildBroadcasts(
        next,
        this.createBroadcast(
          'grandpa',
          '“ทบทวน Tutorial เรียบร้อยแล้วนะหลาน! เวลาและของในกระเป๋าจริงของคุณยังอยู่ครบเหมือนเดิมเลย”',
          'tip',
          next.week,
        ),
      );
    }

    next.updatedAt = new Date().toISOString();
    this.persist(next);
    return Promise.resolve(next);
  }

  restartTutorial(state: GameSaveState): Promise<GameSaveState> {
    if (state.phase !== 'playing') {
      return Promise.resolve(state);
    }
    const next = this.cloneState(state);
    // Simulated tutorial never alters real scene, inventory, plots, or forage state
    next.flags.world.tutorialStep = 0;
    next.updatedAt = new Date().toISOString();
    this.persist(next);
    return Promise.resolve(next);
  }

  // =========================================================================
  // Pure Evaluation Helpers (Economy, Recipes, Seasonal Progression)
  // =========================================================================

  getSeasonByWeek(week: number): SeasonId {
    const idx = Math.min(3, Math.max(0, Math.floor((week - 1) / GAME_CONSTANTS.WEEKS_PER_SEASON)));
    return this.seasons[idx].id;
  }

  getDebtTarget(state: GameSaveState): number {
    const discount = state.flags.oneTimeQuests.unlockedUpgrades.includes('debt_discount_10')
      ? GAME_CONSTANTS.CREDITOR_FAVOR_DISCOUNT_AMOUNT
      : 0;
    return GAME_CONSTANTS.BASE_DEBT_TARGET - discount;
  }

  /**
   * Card Bartering Sell Value:
   * - Tier 0 Seeds = 0G (strictly enforced)
   * - Gold Card = 1G
   * - Processed Goods gain +1 from Artisan Seal and +1 from quest perk mint_processed_bonus
   */
  getSellValue(state: GameSaveState, cardId: string, quality: CardQuality = 'normal'): number {
    const def = this.cards[cardId];
    if (!def) return 0;
    if (def.id === GAME_CONSTANTS.GOLD_CARD_ID) return 1;
    if (def.tier === 0 || def.subtype === 'seed') return 0;

    let val = def.sellValue;
    if (def.subtype === 'processed') {
      if (state.flags.oneTimeQuests.unlockedUpgrades.includes('artisan_seal')) val += 1;
      if (state.flags.oneTimeQuests.unlockedUpgrades.includes('mint_processed_bonus')) val += 1;
    }

    const mult = this.qualityMultipliers[quality]?.mult ?? 1;
    let finalVal = Math.round(val * mult);
    if (
      finalVal > 0 &&
      state.flags.oneTimeQuests.unlockedUpgrades.includes('somsri_sell_bonus_10')
    ) {
      finalVal = Math.ceil(finalVal * 1.1);
    }
    return finalVal;
  }

  /**
   * Card Bartering Buy Value:
   * - Enforces Buy > Sell for all non-currency goods
   * - Gold Card = 1G
   * - Quest perk somsri_seed_discount reduces Seed Buy Value by 1 (min 1)
   * - Quest perk tom_station_discount reduces Station Buy Value by 2 (min 2)
   */
  getBuyValue(state: GameSaveState, cardId: string): number {
    const def = this.cards[cardId];
    if (!def) return 0;
    if (def.id === GAME_CONSTANTS.GOLD_CARD_ID) return 1;

    let val = def.buyValue;
    if (
      def.subtype === 'seed' &&
      state.flags.oneTimeQuests.unlockedUpgrades.includes('somsri_seed_discount')
    ) {
      val = Math.max(1, val - 1);
    }
    if (
      def.type === 'station' &&
      state.flags.oneTimeQuests.unlockedUpgrades.includes('tom_station_discount')
    ) {
      val = Math.max(2, val - 2);
    }

    // Guarantee Buy > Sell invariant for all non-currency goods
    const sellVal = this.getSellValue(state, cardId, 'normal');
    if (def.type !== 'currency' && val <= sellVal) {
      val = sellVal + 1;
    }
    return val;
  }

  calculateAssetBreakdown(state: GameSaveState): AssetBreakdown {
    let stationsValue = 0;
    let producingValue = 0;

    for (const plot of state.plots) {
      stationsValue += this.cards[plot.stationId]?.assetValue ?? 0;
      if (plot.job) {
        for (const out of getJobOutputs(plot.job)) {
          producingValue += this.getSellValue(state, out.cardId, plot.job.quality) * out.qty;
        }
      }
    }

    const attributes = this.content.attributes();
    const toolsValue = state.tools.reduce(
      (sum, tid) => sum + (this.cards[tid]?.assetValue ?? attributes[tid]?.assetValue ?? 0),
      0,
    );

    let goldValue = 0;
    let goodsValue = producingValue;
    for (const card of state.inventory) {
      if (card.cardId === GAME_CONSTANTS.GOLD_CARD_ID) {
        goldValue += 1;
      } else {
        goodsValue += this.getSellValue(state, card.cardId, card.quality);
      }
    }

    return {
      stationsValue,
      toolsValue,
      goodsValue,
      goldValue,
      total: stationsValue + toolsValue + goodsValue + goldValue,
    };
  }

  evaluateRecipe(state: GameSaveState, plot: PlotSlot, recipe: RecipeDefinition) {
    const season = state.season;
    const baseReqAttributes = getRecipeReqAttributes(recipe);
    const reqAttributes =
      plot.stationId === 'greenhouse' && !baseReqAttributes.includes('greenhouse_craft')
        ? [...baseReqAttributes, 'greenhouse_craft']
        : baseReqAttributes;
    const attrContext = {
      ownedTools: state.tools,
      unlockedUpgrades: state.flags.oneTimeQuests.unlockedUpgrades,
      npcFavor: state.flags.npcFavor,
      completedMissionIds: [
        ...(state.flags.oneTimeQuests.completedSeasonalMissionIds ?? []),
        ...(state.flags.oneTimeQuests.completedShortQuestIds ?? []),
      ],
    };
    const hasTool = reqAttributes.every((attr) => this.hasPlayerAttribute(attr, attrContext));
    const isWinterBlocked =
      season === 'winter' &&
      plot.stationId === 'farm_plot' &&
      !recipe.winterHardy &&
      !state.flags.oneTimeQuests.unlockedUpgrades.includes('winter_glass');

    const hasAllInputs = recipe.inputs.every(
      (inp) => state.inventory.filter((c) => c.cardId === inp.cardId).length >= inp.qty,
    );

    let turns = recipe.turns;
    const isOffSeason =
      plot.kind === 'crop' &&
      Boolean(recipe.favSeasons?.length) &&
      !recipe.favSeasons!.includes(season);

    if (isOffSeason && plot.stationId !== 'greenhouse') {
      turns = turns * 2;
    }
    if (plot.stationId === 'greenhouse') {
      turns = Math.max(1, turns - 1);
    }
    if (
      plot.kind === 'crop' &&
      state.flags.oneTimeQuests.unlockedUpgrades.includes('quick_hoe')
    ) {
      turns = Math.max(1, turns - 1);
    }

    let bonusQty = 0;
    let perOutputBonus = 0;
    if (plot.kind === 'crop') {
      if (state.tools.includes('soil_lore')) bonusQty += 1;
      if (season === 'autumn' && recipe.favSeasons?.includes('autumn')) bonusQty += 1;
      if (state.flags.oneTimeQuests.unlockedUpgrades.includes('grandpa_harvest_plus')) {
        perOutputBonus += 1;
      }
    } else if (
      plot.kind === 'tool_station' &&
      state.flags.oneTimeQuests.unlockedUpgrades.includes('tom_craft_plus')
    ) {
      perOutputBonus += 1;
    }

    const baseOutputs = getRecipeOutputs(recipe);
    const outputs = baseOutputs.map((out, idx) => ({
      cardId: out.cardId,
      qty: out.qty + perOutputBonus + (idx === 0 ? bonusQty : 0),
    }));
    const qty = outputs[0]?.qty ?? recipe.qty + perOutputBonus + bonusQty;

    return {
      canStart: !plot.job && hasTool && hasAllInputs && !isWinterBlocked,
      hasTool,
      reqAttributes,
      hasAllInputs,
      isWinterBlocked,
      turns,
      qty,
      outputs,
    };
  }

  /**
   * Adjusts remaining growth time for open-air crops still growing across a season boundary.
   * Growth already progressed 1 week under `prevSeason` before entering `nextSeason`:
   * - In-season -> Off-season: remaining weeks double (x2) because off-season grows at half speed.
   * - Off-season -> In-season: remaining weeks halve (ceil(r / 2), min 1) as full speed resumes.
   * Greenhouse plots and tool crafting stations are unaffected by off-season penalties.
   */
  private adjustCropGrowthForSeasonTransition(
    plots: PlotSlot[],
    prevSeason: SeasonId,
    nextSeason: SeasonId,
  ): void {
    for (const plot of plots) {
      if (plot.kind !== 'crop' || plot.stationId === 'greenhouse') continue;
      const job = plot.job;
      if (!job || job.remainingWeeks <= 0) continue;

      const recipe = this.recipes.find((r) => r.id === job.recipeId);
      if (!recipe?.favSeasons?.length) continue;

      const wasOffSeason = !recipe.favSeasons.includes(prevSeason);
      const isNowOffSeason = !recipe.favSeasons.includes(nextSeason);

      if (!wasOffSeason && isNowOffSeason) {
        const prevRemaining = job.remainingWeeks;
        job.remainingWeeks = prevRemaining * 2;
        job.totalWeeks += job.remainingWeeks - prevRemaining;
      } else if (wasOffSeason && !isNowOffSeason) {
        const prevRemaining = job.remainingWeeks;
        job.remainingWeeks = Math.max(1, Math.ceil(prevRemaining / 2));
        job.totalWeeks = Math.max(
          job.remainingWeeks,
          job.totalWeeks - (prevRemaining - job.remainingWeeks),
        );
      }
    }
  }

  // =========================================================================
  // Internal State Initialization & Persistence
  // =========================================================================

  private createInitialState(saveId: string): GameSaveState {
    const initialTools = ['hoe'];
    // Fresh game / reset starts with 0 plots and an empty bag; W1 tutorial teaches digging the first plot
    const initialPlots: PlotSlot[] = [];
    const initialInventory: InventoryCard[] = [];

    const baseState: GameSaveState = {
      saveId,
      year: 1,
      season: 'summer',
      week: 1,
      inventory: initialInventory,
      plots: initialPlots,
      tools: initialTools,
      marketStock: this.generateMarketStock('summer', {
        ownedTools: initialTools,
        unlockedUpgrades: [],
      }),
      villageVisitors: this.rollVillageVisitors(1),
      shortQuests: generateShortQuestsForSeason(0, this.shortQuestPool),
      seasonalMission: null,
      flags: {
        world: {
          foragedThisWeek: false,
          lastSeasonNotified: 'summer',
          activeFestivalId: null,
          tutorialStep: 1,
          tutorialDone: false,
          tutorialRewardClaimed: false,
          seenIntro: false,
          pendingSeasonIntro: true,
          pendingSeasonEnd: false,
          completedShortQuestIdsThisYear: [],
        },
        npcFavor: {
          grandpa: 0,
          kamphon: 0,
          somsri: 0,
          tom: 0,
          mint: 0,
        },
        oneTimeQuests: {
          questChainProgress: {},
          completedShortQuestIds: [],
          completedSeasonalMissionIds: [],
          failedSeasonalMissionIds: [],
          unlockedUpgrades: [],
          victories: 0,
          bestAssetValue: 0,
        },
      },
      activeBroadcasts: [],
      activeScene: 'farm',
      phase: 'playing',
      updatedAt: new Date().toISOString(),
      version: GAME_CONSTANTS.SAVE_VERSION,
    };

    baseState.seasonalMission = this.createSeasonalMissionForState(baseState, 'summer');
    baseState.activeBroadcasts = this.buildBroadcasts(
      baseState,
      this.createBroadcast(
        'grandpa',
        `“ยินดีต้อนรับสู่ฤดูร้อนแรกนะหลาน! ภารกิจแรกของเราคือ ‘${baseState.seasonalMission.title}’ (เป้าทรัพย์สิน ${baseState.seasonalMission.targetAssets}G) ค่อยๆ ทำไปนะ!”`,
        'whisper',
        1,
      ),
    );

    return baseState;
  }

  /**
   * Dynamically calculates the seasonal mission target based on the farm's earning potential
   * (crop plots, active processing stations, tools, and working capital in the bag),
   * applying a working-capital buffer so the player retains funds for the next season.
   * - For 'deliver_value': target is pure sellable value to hand over (~72% of seasonal potential, e.g. 25G for 1-plot Summer start).
   * - For 'assets': target is current total assets + ~82% of seasonal potential.
   */
  calculateSeasonalMissionTarget(
    state: GameSaveState,
    season: SeasonId,
    objectiveType: SeasonalMissionObjectiveType = 'assets',
    deliveryRule?: SeasonalMissionDeliveryRule,
  ): number {
    if (deliveryRule?.fixedTarget != null) {
      return Math.max(1, Math.round(deliveryRule.fixedTarget));
    }
    if (objectiveType === 'deliver_items') {
      return 4;
    }

    const assets = this.calculateAssetBreakdown(state);
    const hasSoilLore = state.tools.includes('soil_lore');
    const hasQuickHoe = state.flags.oneTimeQuests.unlockedUpgrades.includes('quick_hoe');
    const hasWinterGlass = state.flags.oneTimeQuests.unlockedUpgrades.includes('winter_glass');
    const hasProcessedBonus =
      state.flags.oneTimeQuests.unlockedUpgrades.includes('artisan_seal') ||
      state.flags.oneTimeQuests.unlockedUpgrades.includes('mint_processed_bonus');

    let cropPotential = 0;
    let stationPotential = 0;

    for (const plot of state.plots) {
      if (plot.stationId === 'greenhouse') {
        cropPotential += 42 + (hasSoilLore ? 8 : 0) + (hasQuickHoe ? 6 : 0);
      } else if (plot.kind === 'crop') {
        const basePerPlot = season === 'winter' && !hasWinterGlass ? 22 : 34;
        cropPotential += basePerPlot + (hasSoilLore ? 8 : 0) + (hasQuickHoe ? 6 : 0);
      } else {
        const reqTool = this.cards[plot.stationId]?.reqTool;
        if (!reqTool || state.tools.includes(reqTool)) {
          stationPotential += 18 + (hasProcessedBonus ? 4 : 0);
        }
      }
    }

    const liquidBagValue = assets.goodsValue + assets.goldValue;
    const seedCount = state.inventory.filter((c) => this.cards[c.cardId]?.subtype === 'seed').length;
    const bagMomentum = Math.min(45, Math.round(liquidBagValue * 0.25 + seedCount * 2));

    const discount = state.flags.oneTimeQuests.unlockedUpgrades.includes('debt_discount_10')
      ? GAME_CONSTANTS.CREDITOR_FAVOR_DISCOUNT_AMOUNT
      : 0;

    if (objectiveType === 'deliver_value') {
      const deliveryFactor = 0.72;
      const rawDelivery = Math.round(
        (cropPotential + stationPotential + bagMomentum) * deliveryFactor,
      );
      const target = Math.max(15, rawDelivery - discount);
      return Math.ceil(target / 5) * 5;
    }

    // Apply ~18% buffer so player can keep working capital for the next season
    const workingCapitalFactor = 0.82;
    const rawProjectedGain = Math.round(
      (cropPotential + stationPotential + bagMomentum) * workingCapitalFactor,
    );

    const netGain = Math.max(15, rawProjectedGain - discount);
    const rawTarget = assets.total + netGain;
    return Math.ceil(rawTarget / 5) * 5;
  }

  private createSeasonalMissionForState(
    state: GameSaveState,
    season: SeasonId,
  ): ActiveSeasonalMissionState {
    const completedIds = state.flags.oneTimeQuests.completedSeasonalMissionIds ?? [];
    const failedIds = state.flags.oneTimeQuests.failedSeasonalMissionIds ?? [];
    const nextStory = this.seasonalStoryMissions.find(
      (m) => !completedIds.includes(m.id) && !failedIds.includes(m.id),
    );
    const def: SeasonalMissionDefinition = nextStory ?? this.repeatableSeasonalMissions[season];

    const assets = this.calculateAssetBreakdown(state);
    const targetAssets = this.calculateSeasonalMissionTarget(
      state,
      season,
      def.objectiveType,
      def.deliveryRule,
    );
    const deliveryRule: SeasonalMissionDeliveryRule | undefined = def.deliveryRule
      ? {
          ...def.deliveryRule,
          allowedCardIds: def.deliveryRule.allowedCardIds
            ? [...def.deliveryRule.allowedCardIds]
            : undefined,
          shortfallPolicy: def.deliveryRule.shortfallPolicy ?? 'take_matching',
        }
      : def.objectiveType === 'deliver_value' || def.objectiveType === 'deliver_items'
        ? { shortfallPolicy: 'take_matching' }
        : undefined;

    return {
      id: def.id,
      storyOrder: def.storyOrder,
      scene: def.scene,
      objectiveType: def.objectiveType,
      deliveryRule,
      npcId: def.npcId,
      icon: def.icon,
      title: def.title,
      desc: def.desc,
      introLines: def.introLines.map((l) => ({ ...l })),
      seasonEndPrompt: def.seasonEndPrompt,
      doneLines: def.doneLines.map((l) => ({ ...l })),
      failLines: def.failLines.map((l) => ({ ...l })),
      targetAssets,
      baselineAssets: assets.total,
      startedYear: state.year,
      startedSeason: season,
      status: 'active',
      baseGoldReward: def.baseGoldReward,
      heartGain: def.heartGain,
      onTimeBonusGold: def.onTimeBonusGold,
    };
  }

  private applySeasonalMissionCompletion(
    state: GameSaveState,
    mission: ActiveSeasonalMissionState,
  ): string {
    const baseGold = mission.baseGoldReward ?? 5;
    const bonusGold = mission.onTimeBonusGold ?? 0;
    const totalGold = baseGold + bonusGold;

    state.flags.oneTimeQuests.victories += 1;
    const assets = this.calculateAssetBreakdown(state);
    if (assets.total > state.flags.oneTimeQuests.bestAssetValue) {
      state.flags.oneTimeQuests.bestAssetValue = assets.total;
    }

    if (!state.flags.oneTimeQuests.completedSeasonalMissionIds) {
      state.flags.oneTimeQuests.completedSeasonalMissionIds = [];
    }
    if (!state.flags.oneTimeQuests.completedSeasonalMissionIds.includes(mission.id)) {
      state.flags.oneTimeQuests.completedSeasonalMissionIds.push(mission.id);
    }

    this.applyNpcHearts(state, { [mission.npcId]: mission.heartGain });
    this.refreshMarketStock(state);

    for (let i = 0; i < totalGold; i++) {
      state.inventory.push({
        uid: this.uid(),
        cardId: GAME_CONSTANTS.GOLD_CARD_ID,
        tier: 1,
        quality: 'normal',
      });
    }

    const parts = [`🪙 +${baseGold}G`, `❤️ +${mission.heartGain}`];
    if (bonusGold > 0) {
      parts.push(`⚡ +${bonusGold}G โบนัสสำเร็จในฤดู!`);
    }
    return parts.join(' · ');
  }

  private ensureMigratedState(state: GameSaveState): void {
    const seasonIdx = Math.min(
      3,
      Math.max(0, Math.floor(((state.week || 1) - 1) / GAME_CONSTANTS.WEEKS_PER_SEASON)),
    );
    if (!state.shortQuests || Object.keys(state.shortQuests).length === 0) {
      state.shortQuests = generateShortQuestsForSeason(seasonIdx, this.shortQuestPool);
    }
    if (!state.flags.oneTimeQuests.completedSeasonalMissionIds) {
      state.flags.oneTimeQuests.completedSeasonalMissionIds = [];
    }
    if (!state.flags.oneTimeQuests.failedSeasonalMissionIds) {
      state.flags.oneTimeQuests.failedSeasonalMissionIds = [];
    }
    const isDelivery =
      state.seasonalMission?.objectiveType === 'deliver_value' ||
      state.seasonalMission?.objectiveType === 'deliver_items';
    if (
      !state.seasonalMission ||
      typeof state.seasonalMission.baseGoldReward !== 'number' ||
      !state.seasonalMission.objectiveType ||
      (isDelivery && !state.seasonalMission.deliveryRule) ||
      !Array.isArray(state.seasonalMission.introLines) ||
      state.seasonalMission.introLines.length === 0 ||
      !Array.isArray(state.seasonalMission.doneLines) ||
      !Array.isArray(state.seasonalMission.failLines)
    ) {
      state.seasonalMission = this.createSeasonalMissionForState(state, state.season);
    }
    this.refreshMarketStock(state);
    state.phase = 'playing';
  }

  private refreshMarketStock(state: GameSaveState): void {
    const completedMissionIds = [
      ...(state.flags.oneTimeQuests.completedSeasonalMissionIds ?? []),
      ...(state.flags.oneTimeQuests.completedShortQuestIds ?? []),
    ];
    state.marketStock = this.generateMarketStock(state.season, {
      ownedTools: state.tools,
      unlockedUpgrades: state.flags.oneTimeQuests.unlockedUpgrades,
      npcFavor: state.flags.npcFavor,
      completedMissionIds,
      seasonPurchases: state.flags.world.seasonPurchases,
    });
  }

  /**
   * Evaluates whether the player satisfies a general player attribute condition:
   * - `favor:<npcId>>=<level>` -> NPC relationship hearts >= level
   * - `mission:<id>` -> completed seasonal story mission or short quest
   * - `<id>` -> owned tool/skill (`state.tools`) or unlocked perk/story flag/key item (`unlockedUpgrades`)
   */
  private hasPlayerAttribute(
    attrKey: string,
    context: {
      ownedTools: string[];
      unlockedUpgrades: string[];
      npcFavor?: Partial<Record<NpcId, number>>;
      completedMissionIds?: string[];
    },
  ): boolean {
    const key = attrKey.trim();
    if (!key) return true;

    const favorMatch = /^favor:([a-z_]+)>=(\d+)$/.exec(key);
    if (favorMatch) {
      const npcId = favorMatch[1] as NpcId;
      const required = Number(favorMatch[2]);
      return (context.npcFavor?.[npcId] ?? 0) >= required;
    }

    if (key.startsWith('mission:')) {
      const missionId = key.slice('mission:'.length);
      return context.completedMissionIds?.includes(missionId) ?? false;
    }

    return context.ownedTools.includes(key) || context.unlockedUpgrades.includes(key);
  }

  private generateMarketStock(
    season: SeasonId,
    context: {
      ownedTools: string[];
      unlockedUpgrades: string[];
      npcFavor?: Partial<Record<NpcId, number>>;
      completedMissionIds?: string[];
      seasonPurchases?: Record<string, number>;
    },
  ): MarketStockItem[] {
    const { ownedTools, unlockedUpgrades, seasonPurchases } = context;
    const allCards = Object.values(this.cards);
    const hasDataDrivenShop = allCards.some(
      (c) => Array.isArray(c.shopSeasons) || Boolean(c.shopUnlockAttribute),
    );

    if (hasDataDrivenShop) {
      const seedStock: MarketStockItem[] = [];
      const stationStock: MarketStockItem[] = [];
      const otherStock: MarketStockItem[] = [];

      for (const c of allCards) {
        const inShopSeason = c.shopSeasons?.includes(season) ?? false;
        const unlockedByAttribute = Boolean(
          c.shopUnlockAttribute && this.hasPlayerAttribute(c.shopUnlockAttribute, context),
        );
        const legacyFrostberryPerk =
          !c.shopUnlockAttribute &&
          c.id === 'frostberry_seed' &&
          unlockedUpgrades.includes('frostberry_stock');

        if (!inShopSeason && !unlockedByAttribute && !legacyFrostberryPerk) continue;

        // Skip tools the player already owns so they don't buy duplicates.
        if (c.type === 'tool' && ownedTools.includes(c.id)) {
          continue;
        }

        // Skip per-season limited items once quota is reached for the current season.
        if (c.shopMaxPerSeason && (seasonPurchases?.[c.id] ?? 0) >= c.shopMaxPerSeason) {
          continue;
        }

        if (c.subtype === 'seed') {
          seedStock.push({ cardId: c.id, stockTag: 'เมล็ด' });
        } else if (c.type === 'station') {
          stationStock.push({ cardId: c.id, stockTag: 'เครื่องแปรรูป' });
        } else {
          otherStock.push({ cardId: c.id, stockTag: c.type === 'tool' ? 'ทักษะ' : 'สินค้า' });
        }
      }

      return [...seedStock, ...stationStock, ...otherStock];
    }

    // Legacy fallback when content bundle does not yet define shopSeasons
    const stock: MarketStockItem[] = [];
    const seeds = [...this.seasonalSeedsBySeason[season]];
    if (unlockedUpgrades.includes('frostberry_stock') && !seeds.includes('frostberry_seed')) {
      seeds.push('frostberry_seed');
    }

    seeds.forEach((cardId) => stock.push({ cardId, stockTag: 'เมล็ด' }));
    ['mill', 'spinning_wheel', 'loom', 'greenhouse', 'juice_extractor', 'baking_station'].forEach(
      (cardId) => stock.push({ cardId, stockTag: 'เครื่องแปรรูป' }),
    );

    return stock;
  }

  private rollVillageVisitors(_week: number): Array<Exclude<NpcId, 'grandpa' | 'somsri'>> {
    // Only Auntie Somsri stays in the village permanently; all other villagers have a 50% chance each week
    return this.roamingNpcIds.filter(() => Math.random() < 0.5);
  }

  private buildBroadcasts(
    state: GameSaveState,
    primary?: BroadcastMessage | null,
  ): BroadcastMessage[] {
    const list: BroadcastMessage[] = [];
    if (primary) {
      list.push(primary);
    } else {
      const seasonDef = this.seasons.find((s) => s.id === state.season)!;
      const grandpaQuotes = this.npcs.grandpa.dialogues;
      list.push(
        this.createBroadcast(
          'grandpa',
          grandpaQuotes[(state.week - 1) % grandpaQuotes.length] ?? seasonDef.desc,
          'whisper',
          state.week,
        ),
      );
    }
    return list.slice(0, 2);
  }

  private createBroadcast(
    speakerId: NpcId,
    text: string,
    tone: BroadcastMessage['tone'],
    week: number,
  ): BroadcastMessage {
    return {
      id: this.uid(),
      speakerId,
      speakerName: this.npcs[speakerId]?.name ?? speakerId,
      text,
      tone,
      createdAtWeek: week,
    };
  }

  private storageKey(saveId: string): string {
    return `${GAME_CONSTANTS.STORAGE_PREFIX}${saveId}`;
  }

  private persist(state: GameSaveState, dirty = true): void {
    writeLocalSaveEnvelope(this.storageKey(state.saveId), state, { dirty });
  }

  private cloneState(state: GameSaveState): GameSaveState {
    return structuredClone(state);
  }

  private uid(): string {
    return Math.random().toString(36).slice(2, 9);
  }
}
