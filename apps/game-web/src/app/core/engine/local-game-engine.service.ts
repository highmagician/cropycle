import { Injectable } from '@angular/core';
import {
  CARDS,
  FESTIVALS,
  GAME_CONSTANTS,
  META_UPGRADES,
  NPCS,
  QUALITY_MULTIPLIERS,
  QUEST_CHAINS,
  RECIPES,
  ROAMING_NPC_IDS,
  SEASONAL_SEEDS_BY_SEASON,
  SEASONS,
  STARTING_DECKS,
  generateShortQuestsForSeason,
} from '../constants/game-data.constants';
import {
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
  SeasonId,
  TradePayload,
} from '../models/game-save.models';
import { GameEngineApi } from './game-engine.api';

@Injectable()
export class LocalGameEngineService implements GameEngineApi {
  // =========================================================================
  // GameEngineApi Implementation (Synchronous Evaluation + Immediate Persist)
  // =========================================================================

  loadState(saveId: string): Promise<GameSaveState> {
    const key = this.storageKey(saveId);
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as GameSaveState;
        if (parsed && parsed.saveId && Array.isArray(parsed.plots)) {
          // Ensure seasonal short quests exist for saves created before quest support
          if (!parsed.shortQuests || Object.keys(parsed.shortQuests).length === 0) {
            const seasonIdx = Math.min(
              3,
              Math.max(0, Math.floor(((parsed.week || 1) - 1) / GAME_CONSTANTS.WEEKS_PER_SEASON)),
            );
            parsed.shortQuests = generateShortQuestsForSeason(seasonIdx);
          }
          return Promise.resolve(parsed);
        }
      }
    } catch {
      // Fallback to a fresh save state if storage is unavailable or corrupted
    }

    const fresh = this.createInitialState(saveId);
    this.persist(fresh);
    return Promise.resolve(fresh);
  }

  resetProgress(saveId: string): Promise<GameSaveState> {
    try {
      localStorage.removeItem(this.storageKey(saveId));
    } catch {
      // Ignore storage errors gracefully
    }
    const fresh = this.createInitialState(saveId);
    this.persist(fresh);
    return Promise.resolve(fresh);
  }

  plantCrop(state: GameSaveState, plotId: string, seedId: string): Promise<GameSaveState> {
    const next = this.cloneState(state);
    const plot = next.plots.find((p) => p.id === plotId);
    const seedDef = CARDS[seedId];

    if (!plot || plot.job || !seedDef || seedDef.subtype !== 'seed') {
      return Promise.resolve(state);
    }

    const recipe = RECIPES.find(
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

  harvestPlot(state: GameSaveState, plotId: string): Promise<GameSaveState> {
    const next = this.cloneState(state);
    const plot = next.plots.find((p) => p.id === plotId);

    if (!plot || !plot.job || plot.job.remainingWeeks > 0) {
      return Promise.resolve(state);
    }

    const { outputId, qty, quality } = plot.job;
    const outDef = CARDS[outputId];
    if (!outDef) {
      return Promise.resolve(state);
    }

    for (let i = 0; i < qty; i++) {
      next.inventory.push({
        uid: this.uid(),
        cardId: outputId,
        tier: outDef.tier,
        quality,
      });
    }

    plot.job = null;

    if (next.flags.world.tutorialStep === 5 && outputId === 'wheat') {
      next.flags.world.tutorialStep = null;
      next.flags.world.tutorialDone = true;
      next.activeBroadcasts = this.buildBroadcasts(
        next,
        this.createBroadcast(
          'grandpa',
          '“เยี่ยมมากหลาน! ผ่าน Tutorial เรียบร้อยแล้ว — เก็บเกี่ยว 🌾 ข้าวสาลี ×2 ชุดแรกเข้ากระเป๋าสำเร็จ!”',
          'festival',
          next.week,
        ),
      );
    } else {
      next.activeBroadcasts = this.buildBroadcasts(
        next,
        this.createBroadcast(
          'grandpa',
          `เก็บเกี่ยว ${outDef.icon} ${outDef.th} ×${qty} เข้ากระเป๋าเรียบร้อยแล้วนะหลาน!`,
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
    const next = this.cloneState(state);
    const plot = next.plots.find((p) => p.id === payload.plotId);
    const recipe = RECIPES.find((r) => r.id === payload.recipeId);

    if (!plot || plot.job || !recipe || !recipe.stations.includes(plot.stationId)) {
      return Promise.resolve(state);
    }

    const evalResult = this.evaluateRecipe(next, plot, recipe);
    if (!evalResult.canStart) {
      return Promise.resolve(state);
    }

    // Consume required input cards from inventory
    for (const inp of recipe.inputs) {
      let remainingToRemove = inp.qty;
      next.inventory = next.inventory.filter((card) => {
        if (remainingToRemove > 0 && card.cardId === inp.cardId) {
          remainingToRemove--;
          return false;
        }
        return true;
      });
    }

    plot.job = {
      recipeId: recipe.id,
      outputId: recipe.outputCardId,
      qty: evalResult.qty,
      remainingWeeks: evalResult.turns,
      totalWeeks: evalResult.turns,
      quality: 'normal',
    };

    if (next.flags.world.tutorialStep === 3 && recipe.id === 'grow_wheat') {
      next.flags.world.tutorialStep = 4;
    }

    const outDef = CARDS[recipe.outputCardId];
    const stationDef = CARDS[plot.stationId];
    next.activeBroadcasts = this.buildBroadcasts(
      next,
      this.createBroadcast(
        'grandpa',
        `วาง ${outDef?.icon ?? ''} ${outDef?.th ?? recipe.outputCardId} ×${evalResult.qty} บน ${stationDef?.th ?? plot.stationId} (⏳ ${evalResult.turns} สัปดาห์)`,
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
      const def = CARDS[item.cardId];
      if (!def) return Promise.resolve(state);
      const actualQty = def.type === 'tool' ? 1 : item.qty;
      buyCost += this.getBuyValue(next, item.cardId) * actualQty;
    }

    // 3. Barter rule: Offer Sell Value must be >= Cart Buy Value
    if (offerValue < buyCost) {
      return Promise.resolve(state);
    }

    // 4. Commit trade: remove offered cards and grant purchased items
    next.inventory = next.inventory.filter((c) => !uidsToRemove.has(c.uid));

    const boughtLabels: string[] = [];
    let boughtWheatSeed = false;
    for (const item of payload.buy) {
      if (item.qty <= 0) continue;
      const def = CARDS[item.cardId];
      if (!def) continue;
      const actualQty = def.type === 'tool' ? 1 : item.qty;
      if (def.id === 'wheat_seed') boughtWheatSeed = true;
      boughtLabels.push(`${def.icon} ${def.th}${actualQty > 1 ? ` ×${actualQty}` : ''}`);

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

    if (next.flags.world.tutorialStep === 2 && boughtWheatSeed) {
      next.flags.world.tutorialStep = 3;
    }

    // Remove newly owned one-time skills from market stock
    next.marketStock = next.marketStock.filter(
      (m) => !(CARDS[m.cardId]?.type === 'tool' && next.tools.includes(m.cardId)),
    );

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

    // Year-end settlement check at Week 48
    if (next.week >= GAME_CONSTANTS.MAX_WEEKS) {
      return Promise.resolve(this.resolveYearEndSettlement(next));
    }

    // 1. Advance all active plot & station countdown timers
    let newlyReadyCount = 0;
    for (const plot of next.plots) {
      if (plot.job && plot.job.remainingWeeks > 0) {
        plot.job.remainingWeeks -= 1;
        if (plot.job.remainingWeeks === 0) {
          newlyReadyCount++;
        }
      }
    }

    if (
      next.flags.world.tutorialStep === 4 &&
      next.plots.some((p) => p.job && p.job.outputId === 'wheat' && p.job.remainingWeeks === 0)
    ) {
      next.flags.world.tutorialStep = 5;
    }

    // 2. Advance week & recalculate 12-week seasonal progression
    next.week += 1;
    const nextSeason = this.getSeasonByWeek(next.week);
    const seasonChanged = nextSeason !== next.season;
    next.season = nextSeason;
    next.flags.world.foragedThisWeek = false;

    const activeFestival = FESTIVALS[next.week] ?? null;
    next.flags.world.activeFestivalId = activeFestival ? activeFestival.id : null;
    next.villageVisitors = this.rollVillageVisitors(next.week);

    // 3. Soft-lock protection from prototype: free Wheat Seed if bag & plots are empty
    const hasAnyJob = next.plots.some((p) => p.job !== null);
    let extraNotice: BroadcastMessage | null = null;
    if (next.inventory.length === 0 && !hasAnyJob) {
      next.inventory.push({
        uid: this.uid(),
        cardId: 'wheat_seed',
        tier: 0,
        quality: 'normal',
      });
      extraNotice = this.createBroadcast(
        'somsri',
        'ป้าเห็นกระเป๋าว่างเปล่า เอา 🌾 เมล็ดข้าวสาลี ไปตั้งตัวฟรี 1 ซองนะหลาน!',
        'tip',
        next.week,
      );
    }

    // 4. Handle seasonal transition (every 12 weeks)
    if (seasonChanged) {
      next.flags.world.lastSeasonNotified = nextSeason;
      next.marketStock = this.generateMarketStock(
        nextSeason,
        next.flags.oneTimeQuests.unlockedUpgrades,
        next.tools,
      );
      const nextSeasonIdx = SEASONS.findIndex((s) => s.id === nextSeason);
      next.shortQuests = generateShortQuestsForSeason(Math.max(0, nextSeasonIdx));

      // Quest-earned perk: free seasonal seed at the start of every new season
      if (next.flags.oneTimeQuests.unlockedUpgrades.includes('mint_seasonal_seed')) {
        const freeSeedBySeason: Record<SeasonId, string> = {
          spring: 'turnip_seed',
          summer: 'cotton_seed',
          autumn: 'pumpkin_seed',
          winter: 'frostberry_seed',
        };
        const bonusSeedId = freeSeedBySeason[nextSeason];
        next.inventory.push({
          uid: this.uid(),
          cardId: bonusSeedId,
          tier: 0,
          quality: 'normal',
        });
      }

      const seasonDef = SEASONS.find((s) => s.id === nextSeason)!;
      const assets = this.calculateAssetBreakdown(next);
      const debt = this.getDebtTarget(next);
      extraNotice = this.createBroadcast(
        'kamphon',
        `เข้าสู่ ${seasonDef.th} แล้ว! ทรัพย์สินฟาร์มตอนนี้ ${assets.total}/${debt}G เร่งมือเข้าล่ะ!`,
        'alert',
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

    this.persist(next);
    return Promise.resolve(next);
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

    if (next.flags.world.tutorialStep === 0) {
      next.flags.world.tutorialStep = next.activeScene === 'village' ? 2 : 1;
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
    const shouldAdvanceTutorial = state.flags.world.tutorialStep === 1 && scene === 'village';
    if (state.activeScene === scene && !shouldAdvanceTutorial) {
      return Promise.resolve(state);
    }
    const next = this.cloneState(state);
    next.activeScene = scene;
    if (shouldAdvanceTutorial) {
      next.flags.world.tutorialStep = 2;
    }
    next.updatedAt = new Date().toISOString();
    this.persist(next);
    return Promise.resolve(next);
  }

  completeQuestChainStep(state: GameSaveState, chainId: string): Promise<GameSaveState> {
    const chain = QUEST_CHAINS.find((c) => c.id === chainId);
    if (!chain) return Promise.resolve(state);

    const idx = state.flags.oneTimeQuests.questChainProgress[chainId] ?? 0;
    const step = chain.steps[idx];
    if (!step) return Promise.resolve(state);

    // Friendship hearts gate quest unlock
    const reqHearts = step.reqHearts ?? 0;
    const currentHearts = state.flags.npcFavor[step.npcId] ?? 0;
    if (currentHearts < reqHearts || !this.canFulfillReqs(state.inventory, step.reqs)) {
      return Promise.resolve(state);
    }

    const next = this.cloneState(state);
    this.consumeReqs(next, step.reqs);
    next.flags.oneTimeQuests.questChainProgress[chainId] = idx + 1;
    this.applyNpcHearts(next, step.hearts);
    this.grantQuestReward(next, step.reward);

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
    npcId: Exclude<NpcId, 'grandpa'>,
  ): Promise<GameSaveState> {
    const sq = state.shortQuests?.[npcId];
    if (!sq || sq.completed || !this.canFulfillReqs(state.inventory, sq.reqs)) {
      return Promise.resolve(state);
    }

    const next = this.cloneState(state);
    const nextSq = next.shortQuests[npcId];
    if (!nextSq) return Promise.resolve(state);

    this.consumeReqs(next, nextSq.reqs);
    nextSq.completed = true;

    const isFirstTime = !next.flags.oneTimeQuests.completedShortQuestIds.includes(nextSq.id);
    if (isFirstTime) {
      next.flags.oneTimeQuests.completedShortQuestIds.push(nextSq.id);
      this.applyNpcHearts(next, { [npcId]: 1 });
    }
    this.grantQuestReward(next, nextSq.reward);

    const npc = NPCS[npcId];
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
      let toRemove = req.qty;
      state.inventory = state.inventory.filter((card) => {
        if (toRemove > 0 && card.cardId === req.cardId) {
          toRemove--;
          return false;
        }
        return true;
      });
    }
  }

  private applyNpcHearts(
    state: GameSaveState,
    heartsMap: Partial<Record<Exclude<NpcId, 'grandpa'>, number>>,
  ): void {
    for (const [npcId, gain] of Object.entries(heartsMap) as Array<
      [Exclude<NpcId, 'grandpa'>, number]
    >) {
      if (!gain) continue;
      const oldH = state.flags.npcFavor[npcId] ?? 0;
      state.flags.npcFavor[npcId] = Math.min(5, oldH + gain);
    }
  }

  private grantQuestReward(state: GameSaveState, reward: QuestReward): void {
    if (reward.type === 'tool' && reward.id) {
      if (!state.tools.includes(reward.id)) {
        state.tools.push(reward.id);
        state.marketStock = state.marketStock.filter(
          (m) => !(CARDS[m.cardId]?.type === 'tool' && state.tools.includes(m.cardId)),
        );
      } else {
        state.flags.oneTimeQuests.legacyPoints += 5;
      }
    } else if (reward.type === 'card' && reward.id) {
      const def = CARDS[reward.id];
      const qty = reward.qty ?? 1;
      for (let i = 0; i < qty; i++) {
        state.inventory.push({
          uid: this.uid(),
          cardId: reward.id,
          tier: def?.tier ?? 0,
          quality: 'normal',
        });
      }
    } else if (reward.type === 'legacy') {
      state.flags.oneTimeQuests.legacyPoints += reward.legacy ?? 0;
    } else if (reward.type === 'meta') {
      if (reward.id && !state.flags.oneTimeQuests.unlockedUpgrades.includes(reward.id)) {
        state.flags.oneTimeQuests.unlockedUpgrades.push(reward.id);
      }
      if (reward.deck && !state.flags.oneTimeQuests.unlockedDecks.includes(reward.deck)) {
        state.flags.oneTimeQuests.unlockedDecks.push(reward.deck);
      }
    } else if (reward.type === 'deck_and_legacy') {
      if (reward.deck && !state.flags.oneTimeQuests.unlockedDecks.includes(reward.deck)) {
        state.flags.oneTimeQuests.unlockedDecks.push(reward.deck);
      }
      state.flags.oneTimeQuests.legacyPoints += reward.legacy ?? 0;
    }

    // Quest-earned permanent perks
    if (reward.perk && !state.flags.oneTimeQuests.unlockedUpgrades.includes(reward.perk)) {
      state.flags.oneTimeQuests.unlockedUpgrades.push(reward.perk);
      if (reward.perk === 'frostberry_stock') {
        state.marketStock = this.generateMarketStock(
          state.season,
          state.flags.oneTimeQuests.unlockedUpgrades,
          state.tools,
        );
      }
    }
  }

  goToSanctuary(state: GameSaveState): Promise<GameSaveState> {
    const next = this.cloneState(state);
    next.phase = 'sanctuary';
    next.updatedAt = new Date().toISOString();
    this.persist(next);
    return Promise.resolve(next);
  }

  buyMetaUpgrade(state: GameSaveState, upgradeId: string): Promise<GameSaveState> {
    const upg = META_UPGRADES.find((u) => u.id === upgradeId);
    if (!upg || state.flags.oneTimeQuests.unlockedUpgrades.includes(upgradeId)) {
      return Promise.resolve(state);
    }
    if (state.flags.oneTimeQuests.legacyPoints < upg.cost) {
      return Promise.resolve(state);
    }
    const next = this.cloneState(state);
    next.flags.oneTimeQuests.legacyPoints -= upg.cost;
    next.flags.oneTimeQuests.unlockedUpgrades.push(upgradeId);
    next.updatedAt = new Date().toISOString();
    this.persist(next);
    return Promise.resolve(next);
  }

  selectOrUnlockDeck(state: GameSaveState, deckId: string): Promise<GameSaveState> {
    const deck = STARTING_DECKS.find((d) => d.id === deckId);
    if (!deck) return Promise.resolve(state);

    const next = this.cloneState(state);
    if (!next.flags.oneTimeQuests.unlockedDecks.includes(deckId)) {
      const cost = deck.unlockCost ?? 0;
      if (next.flags.oneTimeQuests.legacyPoints < cost) {
        return Promise.resolve(state);
      }
      next.flags.oneTimeQuests.legacyPoints -= cost;
      next.flags.oneTimeQuests.unlockedDecks.push(deckId);
    }
    next.flags.oneTimeQuests.selectedDeck = deckId;
    next.updatedAt = new Date().toISOString();
    this.persist(next);
    return Promise.resolve(next);
  }

  startNextCycle(state: GameSaveState): Promise<GameSaveState> {
    const next = this.cloneState(state);
    const deckDef =
      STARTING_DECKS.find((d) => d.id === next.flags.oneTimeQuests.selectedDeck) ??
      STARTING_DECKS[0];

    const plots: PlotSlot[] = deckDef.stations.map((stationId) => ({
      id: this.uid(),
      stationId,
      kind: stationId === 'farm_plot' || stationId === 'greenhouse' ? 'crop' : 'tool_station',
      job: null,
    }));
    if (next.flags.oneTimeQuests.unlockedUpgrades.includes('extra_plot')) {
      plots.push({ id: this.uid(), stationId: 'farm_plot', kind: 'crop', job: null });
    }

    const inventory: InventoryCard[] = deckDef.deck.map((cardId) => ({
      uid: this.uid(),
      cardId,
      tier: CARDS[cardId]?.tier ?? 0,
      quality: 'normal',
    }));

    next.year += 1;
    next.season = 'spring';
    next.week = 1;
    next.plots = plots;
    next.tools = [...deckDef.tools];
    next.inventory = inventory;
    next.marketStock = this.generateMarketStock(
      'spring',
      next.flags.oneTimeQuests.unlockedUpgrades,
      next.tools,
    );
    next.villageVisitors = this.rollVillageVisitors(1);
    next.shortQuests = generateShortQuestsForSeason(0);
    next.flags.world.foragedThisWeek = false;
    next.flags.world.lastSeasonNotified = 'spring';
    next.flags.world.activeFestivalId = null;
    next.activeScene = 'farm';
    next.phase = 'playing';
    next.settlementReport = null;
    next.activeBroadcasts = this.buildBroadcasts(
      next,
      this.createBroadcast(
        'grandpa',
        `“ยินดีต้อนรับสู่ปีที่ ${next.year} นะหลาน! ขอให้ปีนี้ผลผลิตงอกงามยิ่งกว่าเดิม!”`,
        'festival',
        1,
      ),
    );
    next.updatedAt = new Date().toISOString();
    this.persist(next);
    return Promise.resolve(next);
  }

  importSaveState(state: GameSaveState): Promise<GameSaveState> {
    const next = this.cloneState(state);
    if (!next.shortQuests || Object.keys(next.shortQuests).length === 0) {
      const seasonIdx = Math.min(
        3,
        Math.max(0, Math.floor(((next.week || 1) - 1) / GAME_CONSTANTS.WEEKS_PER_SEASON)),
      );
      next.shortQuests = generateShortQuestsForSeason(seasonIdx);
    }
    this.persist(next);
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
      // Fresh game / post-reset tutorial ends at Week 2 with 2 Wheat harvested
      next.week = 2;
      next.season = this.getSeasonByWeek(2);
      next.flags.world.foragedThisWeek = false;
      next.villageVisitors = this.rollVillageVisitors(2);

      const wheatDef = CARDS['wheat'];
      for (let i = 0; i < 2; i++) {
        next.inventory.push({
          uid: this.uid(),
          cardId: 'wheat',
          tier: wheatDef?.tier ?? 1,
          quality: 'normal',
        });
      }

      next.activeBroadcasts = this.buildBroadcasts(
        next,
        this.createBroadcast(
          'grandpa',
          '“เยี่ยมมากหลาน! ผ่าน Tutorial เข้าสู่สัปดาห์ที่ 2 พร้อมรับ 🌾 ข้าวสาลี ×2 เข้ากระเป๋าเรียบร้อยแล้ว!”',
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
    return SEASONS[idx].id;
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
    const def = CARDS[cardId];
    if (!def) return 0;
    if (def.id === GAME_CONSTANTS.GOLD_CARD_ID) return 1;
    if (def.tier === 0 || def.subtype === 'seed') return 0;

    let val = def.sellValue;
    if (def.subtype === 'processed') {
      if (state.flags.oneTimeQuests.unlockedUpgrades.includes('artisan_seal')) val += 1;
      if (state.flags.oneTimeQuests.unlockedUpgrades.includes('mint_processed_bonus')) val += 1;
    }

    const mult = QUALITY_MULTIPLIERS[quality]?.mult ?? 1;
    return Math.round(val * mult);
  }

  /**
   * Card Bartering Buy Value:
   * - Enforces Buy > Sell for all non-currency goods
   * - Gold Card = 1G
   * - Quest perk somsri_seed_discount reduces Seed Buy Value by 1 (min 1)
   * - Quest perk tom_station_discount reduces Station Buy Value by 2 (min 2)
   */
  getBuyValue(state: GameSaveState, cardId: string): number {
    const def = CARDS[cardId];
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
      stationsValue += CARDS[plot.stationId]?.assetValue ?? 0;
      if (plot.job) {
        producingValue +=
          this.getSellValue(state, plot.job.outputId, plot.job.quality) * plot.job.qty;
      }
    }

    const toolsValue = state.tools.reduce((sum, tid) => sum + (CARDS[tid]?.assetValue ?? 0), 0);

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
    const hasTool = state.tools.includes(recipe.reqTool);
    const isWinterBlocked =
      season === 'winter' &&
      plot.stationId === 'farm_plot' &&
      !recipe.winterHardy &&
      !state.flags.oneTimeQuests.unlockedUpgrades.includes('winter_glass');

    const hasAllInputs = recipe.inputs.every(
      (inp) => state.inventory.filter((c) => c.cardId === inp.cardId).length >= inp.qty,
    );

    let turns = recipe.turns;
    if (plot.stationId === 'greenhouse') {
      turns = Math.max(1, turns - 1);
    }
    if (
      plot.kind === 'crop' &&
      state.flags.oneTimeQuests.unlockedUpgrades.includes('quick_hoe')
    ) {
      turns = Math.max(1, turns - 1);
    }
    if (recipe.favSeasons?.includes(season) && (season === 'spring' || season === 'summer')) {
      turns = Math.max(1, turns - 1);
    }

    let qty = recipe.qty;
    if (plot.kind === 'crop') {
      if (state.tools.includes('soil_lore')) qty += 1;
      if (season === 'autumn' && recipe.favSeasons?.includes('autumn')) qty += 1;
    }

    return {
      canStart: !plot.job && hasTool && hasAllInputs && !isWinterBlocked,
      hasTool,
      hasAllInputs,
      isWinterBlocked,
      turns,
      qty,
    };
  }

  // =========================================================================
  // Internal State Initialization & Persistence
  // =========================================================================

  private createInitialState(saveId: string): GameSaveState {
    const initialTools = ['hoe'];
    const initialPlots: PlotSlot[] = [
      { id: 'plot-1', stationId: 'farm_plot', kind: 'crop', job: null },
    ];

    // Start with empty bag to match prototype tutorial: forage Wild Herb -> barter for Wheat Seed -> plant -> harvest
    const initialInventory: InventoryCard[] = [];

    const baseState: GameSaveState = {
      saveId,
      year: 1,
      season: 'spring',
      week: 1,
      inventory: initialInventory,
      plots: initialPlots,
      tools: initialTools,
      marketStock: this.generateMarketStock('spring', [], initialTools),
      villageVisitors: this.rollVillageVisitors(1),
      shortQuests: generateShortQuestsForSeason(0),
      flags: {
        world: {
          foragedThisWeek: false,
          lastSeasonNotified: 'spring',
          activeFestivalId: null,
          tutorialStep: 0,
          tutorialDone: false,
          tutorialRewardClaimed: false,
          seenIntro: false,
        },
        npcFavor: {
          kamphon: 0,
          somsri: 0,
          tom: 0,
          mint: 0,
        },
        oneTimeQuests: {
          questChainProgress: {},
          completedShortQuestIds: [],
          unlockedUpgrades: [],
          unlockedDecks: ['classic'],
          selectedDeck: 'classic',
          legacyPoints: 0,
          victories: 0,
          bestAssetValue: 0,
        },
      },
      activeBroadcasts: [],
      activeScene: 'farm',
      phase: 'playing',
      settlementReport: null,
      updatedAt: new Date().toISOString(),
      version: GAME_CONSTANTS.SAVE_VERSION,
    };

    baseState.activeBroadcasts = this.buildBroadcasts(
      baseState,
      this.createBroadcast(
        'grandpa',
        '“ค่อยๆ ทำไปนะหลาน... ลองแตะแปลงปลูกเพื่อลงเมล็ดพันธุ์ หรือเก็บสมุนไพรริมป่าไปแลกของที่หมู่บ้านดูสิ!”',
        'whisper',
        1,
      ),
    );

    return baseState;
  }

  private resolveYearEndSettlement(next: GameSaveState): GameSaveState {
    const assets = this.calculateAssetBreakdown(next);
    const debtTarget = this.getDebtTarget(next);
    const paidOff = assets.total >= debtTarget;
    const legacyEarned = paidOff
      ? Math.max(15, Math.round((assets.total - debtTarget) * 0.5) + 15)
      : Math.max(6, Math.round(assets.total * 0.25));

    next.flags.oneTimeQuests.legacyPoints += legacyEarned;
    if (assets.total > next.flags.oneTimeQuests.bestAssetValue) {
      next.flags.oneTimeQuests.bestAssetValue = assets.total;
    }
    if (paidOff) {
      next.flags.oneTimeQuests.victories += 1;
    }

    next.phase = 'settlement';
    next.settlementReport = { assets, debtTarget, paidOff, legacyEarned };
    next.activeBroadcasts = [
      this.createBroadcast(
        'kamphon',
        paidOff
          ? `“ไม่เลวเลยหลาน! ทรัพย์สินครบ ${assets.total}/${debtTarget}G ข้ายกหนี้ให้ทั้งหมด!”`
          : `“ครบ 48 สัปดาห์แล้ว ทรัพย์สินมี ${assets.total}/${debtTarget}G เก็บแต้ม Legacy +${legacyEarned} ไว้สู้ปีหน้าละกัน!”`,
        'alert',
        next.week,
      ),
    ];
    next.updatedAt = new Date().toISOString();

    this.persist(next);
    return next;
  }

  private generateMarketStock(
    season: SeasonId,
    unlockedUpgrades: string[],
    ownedTools: string[],
  ): MarketStockItem[] {
    const stock: MarketStockItem[] = [];
    const seeds = [...SEASONAL_SEEDS_BY_SEASON[season]];
    if (unlockedUpgrades.includes('frostberry_stock') && !seeds.includes('frostberry_seed')) {
      seeds.push('frostberry_seed');
    }

    seeds.forEach((cardId) => stock.push({ cardId, stockTag: 'เมล็ด' }));
    ['farm_plot', 'mill', 'loom', 'greenhouse', 'juice_extractor', 'baking_station', 'spa_kit'].forEach(
      (cardId) => stock.push({ cardId, stockTag: 'พื้นที่/เครื่อง' }),
    );
    ['milling', 'weaving', 'soil_lore', 'frost_craft'].forEach((cardId) => {
      if (!ownedTools.includes(cardId)) {
        stock.push({ cardId, stockTag: 'ทักษะ' });
      }
    });

    return stock;
  }

  private rollVillageVisitors(week: number): Array<Exclude<NpcId, 'grandpa' | 'somsri'>> {
    if (FESTIVALS[week]) {
      return [...ROAMING_NPC_IDS];
    }
    const pool = [...ROAMING_NPC_IDS];
    // Deterministic-friendly rotation ensuring Kamphon visits at season starts & year end
    const count = (week % 3) + 1;
    const chosen = pool.slice(0, count);
    if (
      (week === 1 || week === 13 || week === 25 || week === 37 || week === GAME_CONSTANTS.MAX_WEEKS) &&
      !chosen.includes('kamphon')
    ) {
      chosen[0] = 'kamphon';
    }
    return chosen;
  }

  private buildBroadcasts(
    state: GameSaveState,
    primary?: BroadcastMessage | null,
  ): BroadcastMessage[] {
    const list: BroadcastMessage[] = [];
    if (primary) {
      list.push(primary);
    } else {
      const seasonDef = SEASONS.find((s) => s.id === state.season)!;
      const grandpaQuotes = NPCS.grandpa.dialogues;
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
      speakerName: NPCS[speakerId]?.name ?? speakerId,
      text,
      tone,
      createdAtWeek: week,
    };
  }

  private storageKey(saveId: string): string {
    return `${GAME_CONSTANTS.STORAGE_PREFIX}${saveId}`;
  }

  private persist(state: GameSaveState): void {
    try {
      localStorage.setItem(this.storageKey(state.saveId), JSON.stringify(state));
    } catch {
      // Ignore storage quota / private-mode errors gracefully
    }
  }

  private cloneState(state: GameSaveState): GameSaveState {
    return structuredClone(state);
  }

  private uid(): string {
    return Math.random().toString(36).slice(2, 9);
  }
}
