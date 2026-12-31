export type SeasonId = 'spring' | 'summer' | 'autumn' | 'winter';
export type SceneId = 'farm' | 'village';
export type GamePhase = 'playing';
export type CardQuality = 'normal' | 'silver' | 'gold';
export type CardCategory = 'station' | 'tool' | 'good' | 'currency';
export type GoodSubtype = 'seed' | 'crop' | 'processed';
export type CardTier = 0 | 1 | 2 | 3;

export type NpcId = 'grandpa' | 'kamphon' | 'somsri' | 'tom' | 'mint';

export interface InventoryCard {
  uid: string;
  cardId: string;
  tier: CardTier;
  quality: CardQuality;
}

export interface InventoryStack {
  key: string;
  cardId: string;
  tier: CardTier;
  quality: CardQuality;
  count: number;
  uids: string[];
  unitSellValue: number;
}

export interface RecipeOutput {
  cardId: string;
  qty: number;
}

export interface ActivePlotJob {
  recipeId: string;
  /** Primary output card ID (used for plot sprite/icon & backward compatibility) */
  outputId: string;
  /** Primary output quantity */
  qty: number;
  /** Full list of outputs when a recipe yields multiple items */
  outputs?: RecipeOutput[];
  remainingWeeks: number;
  totalWeeks: number;
  quality: CardQuality;
  /** Year & week (1-48) when this job was ordered — used to refund inputs only if cancelled in the same week */
  startedYear?: number;
  startedWeek?: number;
  /** Exact input cards consumed when starting this job */
  consumedInputs?: Array<{ cardId: string; qty: number }>;
}

export function getJobOutputs(
  job: Pick<ActivePlotJob, 'outputId' | 'qty' | 'outputs'>,
): RecipeOutput[] {
  if (job.outputs && job.outputs.length > 0) {
    return job.outputs;
  }
  return [{ cardId: job.outputId, qty: job.qty }];
}

export interface PlotSlot {
  id: string;
  stationId: string; // e.g., 'farm_plot' | 'greenhouse' | 'mill' | 'loom' | 'juice_extractor' | 'baking_station' | 'spa_kit'
  kind: 'crop' | 'tool_station';
  job: ActivePlotJob | null;
  /** Remaining weeks while digging a newly added farm plot (ready to plant when 0/undefined) */
  diggingWeeks?: number;
  /** Year & week (1-48) when digging started — used to allow cancelling & re-digging in the same week */
  digStartedYear?: number;
  digStartedWeek?: number;
}

export interface MarketStockItem {
  cardId: string;
  stockTag: string;
}

export interface QuestReward {
  type: 'tool' | 'card' | 'meta';
  id?: string;
  qty?: number;
  /** Permanent gameplay perk unlocked in flags.oneTimeQuests.unlockedUpgrades upon quest completion */
  perk?: string;
  label: string;
}

export interface QuestRequirement {
  cardId: string;
  qty: number;
}

export interface ShortQuestState {
  id: string;
  npcId: NpcId;
  season?: SeasonId;
  /** Minimum hearts with npcId required to unlock this basic quest (0, 2, or 5) */
  reqHearts?: number;
  title: string;
  desc?: string;
  reqs: QuestRequirement[];
  reward: QuestReward;
  completed: boolean;
}

export interface QuestChainStep {
  npcId: NpcId;
  /** Minimum hearts with npcId required to unlock and submit this quest step */
  reqHearts?: number;
  /** Minimum number of ready (finished digging) farm plots required to complete this step */
  reqReadyPlots?: number;
  title: string;
  desc: string;
  reqs: QuestRequirement[];
  hearts: Partial<Record<NpcId, number>>;
  reward: QuestReward;
  doneText: string;
}

export interface QuestChainDefinition {
  id: string;
  title: string;
  icon: string;
  steps: QuestChainStep[];
}

export type SeasonalMissionObjectiveType = 'deliver_value' | 'deliver_items' | 'assets';
export type SeasonalMissionShortfallPolicy = 'take_matching' | 'none';

export interface SeasonalMissionDeliveryRule {
  /** Whitelist of card IDs accepted (omit or leave empty for any sellable item) */
  allowedCardIds?: string[];
  /** Fixed target value (deliver_value) or fixed item count (deliver_items); omit for dynamic calculation */
  fixedTarget?: number;
  /** Behavior when player has fewer items/value than target on season-end day (defaults to 'take_matching') */
  shortfallPolicy?: SeasonalMissionShortfallPolicy;
}

export type DialogSceneId = 'farm' | 'office' | 'greenhouse' | 'shop' | 'workshop';

export interface DialogueLine {
  npcId: NpcId;
  text: string;
  /** Optional dialog backdrop scene; defaults to the speaker's home scene when omitted */
  scene?: DialogSceneId;
}

export interface SeasonalMissionDefinition {
  id: string;
  storyOrder?: number;
  season?: SeasonId;
  /** Default dialog scene used for this mission's intro/season-end/outcome dialogues */
  scene?: DialogSceneId;
  objectiveType: SeasonalMissionObjectiveType;
  deliveryRule?: SeasonalMissionDeliveryRule;
  npcId: Exclude<NpcId, 'grandpa'>;
  icon: string;
  title: string;
  desc: string;
  introLines: DialogueLine[];
  seasonEndPrompt: string;
  doneLines: DialogueLine[];
  failLines: DialogueLine[];
  baseGoldReward: number;
  heartGain: number;
  onTimeBonusGold: number;
}

export interface ActiveSeasonalMissionState {
  id: string;
  storyOrder?: number;
  scene?: DialogSceneId;
  objectiveType: SeasonalMissionObjectiveType;
  deliveryRule?: SeasonalMissionDeliveryRule;
  npcId: Exclude<NpcId, 'grandpa'>;
  icon: string;
  title: string;
  desc: string;
  introLines: DialogueLine[];
  seasonEndPrompt: string;
  doneLines: DialogueLine[];
  failLines: DialogueLine[];
  targetAssets: number;
  baselineAssets: number;
  startedYear: number;
  startedSeason: SeasonId;
  status: 'active' | 'completed' | 'failed';
  baseGoldReward: number;
  heartGain: number;
  onTimeBonusGold: number;
}

export interface SeasonEndResolvePayload {
  accepted: boolean;
  offer?: TradeOfferItem[];
}

export interface GameFlags {
  /** World & Season progression flags */
  world: {
    foragedThisWeek: boolean;
    dugPlotThisWeek?: boolean;
    lastSeasonNotified: SeasonId;
    activeFestivalId: string | null;
    tutorialStep: number | null;
    tutorialDone: boolean;
    tutorialRewardClaimed: boolean;
    seenIntro: boolean;
    pendingSeasonIntro?: boolean;
    pendingSeasonEnd?: boolean;
    /** Basic seasonal NPC quests completed in the current year (resets on Year rollover) */
    completedShortQuestIdsThisYear?: string[];
    /** Per-season purchase counts for limited shop items (e.g. Greenhouse max 1/season; resets each season) */
    seasonPurchases?: Record<string, number>;
  };
  /** NPC & Creditor Favor (0-5 hearts, including Grandpa) */
  npcFavor: Partial<Record<NpcId, number>> & Record<Exclude<NpcId, 'grandpa'>, number>;
  /** One-Time Quests & Permanent Perks */
  oneTimeQuests: {
    questChainProgress: Record<string, number>;
    completedShortQuestIds: string[];
    completedSeasonalMissionIds?: string[];
    failedSeasonalMissionIds?: string[];
    unlockedUpgrades: string[];
    victories: number;
    bestAssetValue: number;
  };
}

export interface BroadcastMessage {
  id: string;
  speakerId: NpcId;
  speakerName: string;
  text: string;
  tone: 'whisper' | 'tip' | 'festival' | 'alert';
  createdAtWeek: number;
}

export interface AssetBreakdown {
  stationsValue: number;
  toolsValue: number;
  goodsValue: number;
  goldValue: number;
  total: number;
}

export interface GameSaveState {
  saveId: string;
  year: number;
  season: SeasonId;
  /** 1-48 across 4 seasons (12 weeks per season) */
  week: number;
  /** Tier 0 seeds, Tier 1 crops, Tier 2/3 processed goods, and Gold cards */
  inventory: InventoryCard[];
  /** Crop plots and modular crafting tool slots */
  plots: PlotSlot[];
  /** Owned tool/skill IDs (e.g., 'hoe', 'milling', 'weaving', 'soil_lore', 'frost_craft') */
  tools: string[];
  /** Active market stock refreshed each season */
  marketStock: MarketStockItem[];
  /** Roaming villagers present in the village this week */
  villageVisitors: Array<Exclude<NpcId, 'grandpa'>>;
  /** Seasonal short quests per NPC */
  shortQuests: Partial<Record<Exclude<NpcId, 'grandpa'>, ShortQuestState>>;
  /** Active or completed seasonal story/prosperity mission */
  seasonalMission?: ActiveSeasonalMissionState | null;
  /** World/Season, NPC/Creditor Favor, One-Time Quests */
  flags: GameFlags;
  /** Active NPC chat bubbles / whispers */
  activeBroadcasts: BroadcastMessage[];
  activeScene: SceneId;
  phase: GamePhase;
  updatedAt: string;
  version: number;
}

// ============================================================================
// Command Payloads (Engine API)
// ============================================================================

export interface CraftPayload {
  plotId: string;
  recipeId: string;
}

export interface TradeOfferItem {
  cardId: string;
  quality?: CardQuality;
  qty: number;
}

export interface TradePurchaseItem {
  cardId: string;
  qty: number;
}

export interface TradePayload {
  /** Cards offered by the player (Sell Value sum must be >= Buy Value sum) */
  offer: TradeOfferItem[];
  /** Cards purchased from the village barter market */
  buy: TradePurchaseItem[];
}

// ============================================================================
// Static Definition Interfaces
// ============================================================================

export interface CardDefinition {
  id: string;
  type: CardCategory;
  subtype?: GoodSubtype;
  tier: CardTier;
  name: string;
  th: string;
  icon: string;
  sellValue: number;
  buyValue: number;
  assetValue?: number;
  reqTool?: string;
  seasons?: SeasonId[];
  /** Seasons in which this item is listed in the village shop (omit/empty = not sold in shop) */
  shopSeasons?: SeasonId[];
  /**
   * Optional player attribute/condition required to unlock this item in the village shop.
   * Supports tool/skill IDs, quest perks/story flags/key items, NPC favor (`favor:<npcId>>=<1-5>`),
   * or completed quests/missions (`mission:<id>`).
   */
  shopUnlockAttribute?: string;
  /** Maximum quantity that can be purchased per season in the village shop (e.g. 1 for Greenhouse) */
  shopMaxPerSeason?: number;
  rare?: boolean;
  desc: string;
}

export type PlayerAttributeCategory = 'skill' | 'perk' | 'lore' | 'key_item';

export interface PlayerAttributeDefinition {
  id: string;
  category: PlayerAttributeCategory;
  name: string;
  th: string;
  icon: string;
  assetValue?: number;
  desc: string;
}

export interface RecipeDefinition {
  id: string;
  stations: string[];
  /** Legacy single required tool/skill ID (prefer `reqAttributes`) */
  reqTool?: string;
  /** Required player attributes to start this recipe (empty/omitted = no requirement) */
  reqAttributes?: string[];
  inputs: Array<{ cardId: string; qty: number }>;
  /** Primary output card ID (used for plot sprite/icon & backward compatibility) */
  outputCardId: string;
  /** Primary output quantity */
  qty: number;
  /** Optional multi-output list (when present & non-empty, supersedes single outputCardId/qty) */
  outputs?: RecipeOutput[];
  turns: number;
  favSeasons?: SeasonId[];
  winterHardy?: boolean;
}

export function getRecipeReqAttributes(
  recipe: Pick<RecipeDefinition, 'reqTool' | 'reqAttributes'>,
): string[] {
  if (Array.isArray(recipe.reqAttributes)) {
    return recipe.reqAttributes.map((s) => s.trim()).filter(Boolean);
  }
  return recipe.reqTool?.trim() ? [recipe.reqTool.trim()] : [];
}

export function getRecipeOutputs(
  recipe: Pick<RecipeDefinition, 'outputCardId' | 'qty' | 'outputs'>,
): RecipeOutput[] {
  if (recipe.outputs && recipe.outputs.length > 0) {
    return recipe.outputs;
  }
  return [{ cardId: recipe.outputCardId, qty: recipe.qty }];
}

export interface SeasonDefinition {
  id: SeasonId;
  name: string;
  th: string;
  icon: string;
  themeClass: string;
  desc: string;
}

export interface FestivalDefinition {
  id: string;
  week: number;
  name: string;
  icon: string;
  lantern: string;
  particle: string;
  colors: string[];
  desc: string;
}

export interface NpcPlacement {
  /** Home scene where this NPC appears (or 'village' when visiting) */
  scene: SceneId;
  /** 'fixed' uses static left/bottom coordinates; 'stroll' uses animated path */
  mode: 'fixed' | 'stroll';
  left?: string;
  bottom?: string;
  strollClass?: string;
  /** Primary tap interaction on the diorama figurine */
  interaction: 'dialogue' | 'shop';
}

export interface NpcDefinition {
  id: NpcId;
  name: string;
  role: string;
  avatar: string;
  dialogues: string[];
  placement: NpcPlacement;
}

export interface QuestPerkDefinition {
  id: string;
  icon: string;
  label: string;
}

export type ShortQuestPool = Partial<
  Record<NpcId, Array<Omit<ShortQuestState, 'completed'>>>
>;

export interface MetaUpgradeDefinition {
  id: string;
  name: string;
  th: string;
  icon: string;
  cost: number;
  desc: string;
}

export interface StartingDeckDefinition {
  id: string;
  name: string;
  th: string;
  icon: string;
  unlockedByDefault: boolean;
  unlockCost?: number;
  unlockHint: string;
  stations: string[];
  tools: string[];
  deck: string[];
}
