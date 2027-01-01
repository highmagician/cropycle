import { NgClass, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import {
  GAME_ASSETS,
  getDialogSceneBackground,
  getFarmGroundTile,
  getNpcBustSprite,
  getNpcDefaultDialogScene,
} from '../../../../core/constants/game-assets.constants';
import {
  ActiveSeasonalMissionState,
  DialogSceneId,
  DialogueLine,
  InventoryStack,
  NpcId,
  PlotSlot,
  RecipeDefinition,
  SceneId,
  TradeOfferItem,
  TradePurchaseItem,
  getRecipeOutputs,
  getRecipeReqAttributes,
} from '../../../../core/models/game-save.models';
import { GameStateService } from '../../../../core/services/game-state.service';
import { BottomActionBarComponent } from '../bottom-action-bar/bottom-action-bar.component';
import { DioramaSceneComponent } from '../diorama-scene/diorama-scene.component';
import { FarmingGridComponent } from '../farming-grid/farming-grid.component';
import { GameMainMenuDrawerComponent } from '../game-main-menu-drawer/game-main-menu-drawer.component';
import { HudOverlayComponent } from '../hud-overlay/hud-overlay.component';
import { ItemDetailModalComponent } from '../item-detail-modal/item-detail-modal.component';
import {
  ItemGridTile,
  ItemStackGridComponent,
} from '../item-stack-grid/item-stack-grid.component';
import { MissionInfoModalComponent } from '../mission-info-modal/mission-info-modal.component';
import {
  NpcDialogBadge,
  NpcDialogConfig,
  NpcDialogModalComponent,
} from '../npc-dialog-modal/npc-dialog-modal.component';
import { RecipeDetailModalComponent } from '../recipe-detail-modal/recipe-detail-modal.component';
import { TutorialSpotlightComponent } from '../tutorial-spotlight/tutorial-spotlight.component';
import { GameIconComponent } from '../../../../shared/components/game-icon/game-icon.component';

type ActiveDrawer = 'none' | 'bag' | 'plot' | 'quests' | 'recipes' | 'settings' | 'market' | 'npc';

type NpcDialogView =
  | { mode: 'choices' }
  | { mode: 'seasonal-mission' }
  | { mode: 'chain-quest'; chainId: string }
  | { mode: 'short-quest'; questId: string }
  | { mode: 'shop' };

interface StoryCompletionModal {
  title: string;
  lines: DialogueLine[];
  currentIdx: number;
  footer: string;
  defaultScene?: DialogSceneId;
}

type ActiveNpcDialog =
  | {
      kind: 'story';
      config: NpcDialogConfig;
      story: StoryCompletionModal;
      isLastLine: boolean;
    }
  | {
      kind: 'season-end';
      config: NpcDialogConfig;
      mission: ActiveSeasonalMissionState;
      npcName: string;
    }
  | {
      kind: 'season-intro';
      config: NpcDialogConfig;
      mission: ActiveSeasonalMissionState;
      isLastLine: boolean;
    }
  | {
      kind: 'npc';
      config: NpcDialogConfig;
      npcId: NpcId;
      npcName: string;
    };

@Component({
  selector: 'app-game-shell',
  standalone: true,
  imports: [
    NgClass,
    NgTemplateOutlet,
    HudOverlayComponent,
    DioramaSceneComponent,
    FarmingGridComponent,
    BottomActionBarComponent,
    GameMainMenuDrawerComponent,
    ItemDetailModalComponent,
    ItemStackGridComponent,
    MissionInfoModalComponent,
    NpcDialogModalComponent,
    RecipeDetailModalComponent,
    TutorialSpotlightComponent,
    GameIconComponent,
  ],
  templateUrl: './game-shell.component.html',
  styleUrl: './game-shell.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GameShellComponent implements OnInit {
  readonly store = inject(GameStateService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly dioramaRef = viewChild(DioramaSceneComponent);

  get questChains() {
    return this.store.content.questChains();
  }
  get questPerks() {
    return this.store.content.questPerks();
  }
  get allRecipes() {
    return this.store.content.recipes();
  }
  readonly villagerIds: Array<Exclude<NpcId, 'grandpa'>> = ['somsri', 'tom', 'mint', 'kamphon'];
  readonly farmGroundTileUrl = computed(() => getFarmGroundTile(this.store.seasonId()));

  readonly activeDrawer = signal<ActiveDrawer>('none');
  readonly selectedPlot = signal<PlotSlot | null>(null);
  readonly cancelTargetPlot = signal<PlotSlot | null>(null);
  readonly selectedNpcId = signal<NpcId | null>(null);
  readonly npcDialogView = signal<NpcDialogView>({ mode: 'choices' });
  readonly seasonEndView = signal<'choices' | 'deliver'>('choices');
  readonly storyModal = signal<StoryCompletionModal | null>(null);
  readonly seasonIntroLineIdx = signal<number>(0);

  readonly settingsNotice = signal<string | null>(null);

  // Value-Matching Barter Shop selection state
  readonly tradeOfferQty = signal<Record<string, number>>({});
  readonly tradeCartQty = signal<Record<string, number>>({});

  // Value-Matching Seasonal Mission Delivery selection state
  readonly missionOfferQty = signal<Record<string, number>>({});

  // Filtered Quest Turn-In (Chain Quest / Short Quest) selection state
  readonly questOfferQty = signal<Record<string, number>>({});

  readonly tradeableStacks = computed(() =>
    this.store.inventoryStacks().filter((st) => st.unitSellValue > 0),
  );

  readonly isDeliveryMission = computed(() => {
    const t = this.store.seasonalMission()?.objectiveType;
    return t === 'deliver_value' || t === 'deliver_items';
  });

  readonly missionOfferSum = computed(() => {
    const m = this.store.seasonalMission();
    const qtyMap = this.missionOfferQty();
    const isItemCount = m?.objectiveType === 'deliver_items';
    return this.store.eligibleMissionStacks().reduce((sum, st) => {
      const qty = Math.min(st.count, qtyMap[st.key] ?? 0);
      return sum + (isItemCount ? qty : st.unitSellValue * qty);
    }, 0);
  });

  readonly canSubmitMissionDelivery = computed(() => {
    const m = this.store.seasonalMission();
    return Boolean(
      m &&
        m.status === 'active' &&
        this.isDeliveryMission() &&
        this.missionOfferSum() >= m.targetAssets,
    );
  });

  readonly hasSelectedAllEligible = computed(() => {
    const qtyMap = this.missionOfferQty();
    return this.store.eligibleMissionStacks().every((st) => (qtyMap[st.key] ?? 0) >= st.count);
  });

  readonly canSubmitShortfall = computed(() => {
    const m = this.store.seasonalMission();
    const policy = m?.deliveryRule?.shortfallPolicy ?? 'take_matching';
    return Boolean(
      m &&
        m.status === 'active' &&
        this.isDeliveryMission() &&
        policy === 'take_matching' &&
        this.missionOfferSum() < m.targetAssets &&
        this.hasSelectedAllEligible(),
    );
  });

  readonly showSeasonEndSkipButton = computed(() => {
    const m = this.store.seasonalMission();
    if (!m) return false;
    if (!this.isDeliveryMission()) return true;
    return (m.deliveryRule?.shortfallPolicy ?? 'take_matching') === 'none';
  });

  readonly offerSum = computed(() => {
    const qtyMap = this.tradeOfferQty();
    return this.tradeableStacks().reduce((sum, st) => {
      const qty = Math.min(st.count, qtyMap[st.key] ?? 0);
      return sum + st.unitSellValue * qty;
    }, 0);
  });

  readonly cartSum = computed(() => {
    const qtyMap = this.tradeCartQty();
    return this.store.marketStock().reduce((sum, item) => {
      const qty = qtyMap[item.cardId] ?? 0;
      if (qty <= 0) return sum;
      return sum + this.store.getBuyValue(item.cardId) * qty;
    }, 0);
  });

  readonly cartCount = computed(() =>
    Object.values(this.tradeCartQty()).reduce((sum, qty) => sum + qty, 0),
  );

  readonly canConfirmTrade = computed(
    () => this.cartCount() > 0 && this.offerSum() >= this.cartSum(),
  );

  readonly hasFarmingSkill = computed(() => this.store.ownedTools().includes('farming'));

  readonly activeNpcQuests = computed(() => {
    const id = this.selectedNpcId();
    if (!id) {
      return { chainSteps: [], shortQuests: [], shortQuest: null };
    }
    return this.store.getNpcActiveQuests(id);
  });

  readonly activeNpcSeasonalMission = computed(() => {
    const id = this.selectedNpcId();
    const sm = this.store.seasonalMission();
    if (!id || !sm || sm.npcId !== id || sm.status !== 'active') return null;
    return sm;
  });

  readonly selectedChainQuest = computed(() => {
    const view = this.npcDialogView();
    if (view.mode !== 'chain-quest') return null;
    return this.activeNpcQuests().chainSteps.find((q) => q.chain.id === view.chainId) ?? null;
  });

  readonly selectedShortQuest = computed(() => {
    const view = this.npcDialogView();
    if (view.mode !== 'short-quest') return null;
    return (
      this.activeNpcQuests().shortQuests.find((q) => q.id === view.questId) ??
      this.activeNpcQuests().shortQuest
    );
  });

  readonly activeQuestReqs = computed(() => {
    const view = this.npcDialogView();
    if (view.mode === 'chain-quest') {
      const q = this.selectedChainQuest();
      return q && q.unlockedByHearts ? q.step.reqs : [];
    }
    if (view.mode === 'short-quest') {
      return this.selectedShortQuest()?.reqs ?? [];
    }
    return [];
  });

  readonly eligibleQuestStacks = computed(() => {
    const reqs = this.activeQuestReqs();
    if (!reqs.length) return [];
    const allowed = new Set(reqs.map((r) => r.cardId));
    return this.store.inventoryStacks().filter((st) => allowed.has(st.cardId));
  });

  readonly questDeliveryTiles = computed<ItemGridTile[]>(() => {
    const reqs = this.activeQuestReqs();
    if (!reqs.length) return [];
    const reqMap = new Map(reqs.map((r) => [r.cardId, r.qty]));
    const qtyMap = this.questOfferQty();
    const cards = this.store.content.cards();
    return this.eligibleQuestStacks().map((st) => {
      const card = cards[st.cardId];
      const reqQty = reqMap.get(st.cardId) ?? st.count;
      const selected = Math.min(st.count, qtyMap[st.key] ?? 0);
      const totalSelectedForCard = this.getQuestSelectedForCard(st.cardId);
      const remainingNeed = Math.max(0, reqQty - (totalSelectedForCard - selected));
      const maxQty = Math.min(st.count, remainingNeed);
      return {
        key: st.key,
        cardId: st.cardId,
        icon: card?.icon ?? '📦',
        name: card?.th ?? st.cardId,
        maxQty,
        selectedQty: Math.min(maxQty, selected),
        ownedCount: st.count,
        priceText: st.unitSellValue > 0 ? `${st.unitSellValue}G` : `เป้า ${reqQty}`,
        priceKind: st.unitSellValue > 0 ? 'sell' : 'quest',
        tone: 'amber',
      };
    });
  });

  readonly canSubmitQuestDelivery = computed(() => {
    const view = this.npcDialogView();
    if (view.mode === 'chain-quest') {
      const q = this.selectedChainQuest();
      if (!q || !q.unlockedByHearts) return false;
      const reqReadyPlots = q.step.reqReadyPlots ?? 0;
      if (this.store.countReadyFarmPlots() < reqReadyPlots) return false;
      const reqs = q.step.reqs;
      if (!reqs.length) return reqReadyPlots > 0;
      return reqs.every((r) => this.getQuestSelectedForCard(r.cardId) >= r.qty);
    }
    const reqs = this.activeQuestReqs();
    if (!reqs.length) return false;
    return reqs.every((r) => this.getQuestSelectedForCard(r.cardId) >= r.qty);
  });

  readonly missionDeliveryTiles = computed<ItemGridTile[]>(() => {
    const m = this.store.seasonalMission();
    const qtyMap = this.missionOfferQty();
    const isItemCount = m?.objectiveType === 'deliver_items';
    const cards = this.store.content.cards();
    return this.store.eligibleMissionStacks().map((st) => {
      const card = cards[st.cardId];
      return {
        key: st.key,
        cardId: st.cardId,
        icon: card?.icon ?? '📦',
        name: card?.th ?? st.cardId,
        maxQty: st.count,
        selectedQty: Math.min(st.count, qtyMap[st.key] ?? 0),
        ownedCount: st.count,
        priceText: isItemCount ? '1 ชิ้น' : `${st.unitSellValue}G`,
        priceKind: isItemCount ? 'quest' : 'sell',
        tone: 'amber',
      };
    });
  });

  readonly tradeOfferTiles = computed<ItemGridTile[]>(() => {
    const qtyMap = this.tradeOfferQty();
    const cards = this.store.content.cards();
    return this.tradeableStacks().map((st) => {
      const card = cards[st.cardId];
      return {
        key: st.key,
        cardId: st.cardId,
        icon: card?.icon ?? '📦',
        name: card?.th ?? st.cardId,
        maxQty: st.count,
        selectedQty: Math.min(st.count, qtyMap[st.key] ?? 0),
        ownedCount: st.count,
        priceText: `${st.unitSellValue}G`,
        priceKind: 'sell',
        tone: 'amber',
      };
    });
  });

  readonly tradeCartTiles = computed<ItemGridTile[]>(() => {
    const qtyMap = this.tradeCartQty();
    const cards = this.store.content.cards();
    const seasonPurchases = this.store.state()?.flags.world.seasonPurchases ?? {};
    return this.store.marketStock().map((item) => {
      const card = cards[item.cardId];
      let maxQty = card?.type === 'tool' ? 1 : 99;
      if (card?.shopMaxPerSeason && card.shopMaxPerSeason > 0) {
        const bought = seasonPurchases[item.cardId] ?? 0;
        maxQty = Math.max(0, Math.min(maxQty, card.shopMaxPerSeason - bought));
      }
      return {
        key: item.cardId,
        cardId: item.cardId,
        icon: card?.icon ?? '📦',
        name: card?.th ?? item.cardId,
        maxQty,
        selectedQty: Math.min(maxQty, qtyMap[item.cardId] ?? 0),
        ownedCount:
          card?.type === 'tool'
            ? 1
            : card?.shopMaxPerSeason
              ? maxQty
              : null,
        priceText: `${this.store.getBuyValue(item.cardId)}G`,
        priceKind: 'buy',
        tone: 'emerald',
      };
    });
  });

  readonly plotSeedTiles = computed<ItemGridTile[]>(() => {
    const cards = this.store.content.cards();
    const recipes = this.store.content.recipes();
    return this.store
      .availableSeeds()
      .filter((seed) => {
        const growRecipe = recipes.find((r) => r.inputs.some((inp) => inp.cardId === seed.cardId));
        if (!growRecipe) return true;
        return growRecipe.inputs.every((inp) => this.store.countInInventory(inp.cardId) >= 1);
      })
      .map((seed) => {
        const card = cards[seed.cardId];
        const growRecipe = recipes.find((r) => r.inputs.some((inp) => inp.cardId === seed.cardId));
        const turns = growRecipe?.turns;
        return {
          key: seed.cardId,
          cardId: seed.cardId,
          icon: card?.icon ?? '🌱',
          name: card?.th ?? seed.cardId,
          maxQty: seed.count,
          selectedQty: 0,
          ownedCount: seed.count,
          priceText: turns ? `⏳ ${turns}w` : `×${seed.count}`,
          priceKind: 'buy',
          tone: 'emerald',
          actionLabel: 'ลงปลูก',
          dataModalRecipe: growRecipe?.id ?? this.getSeedRecipeId(seed.cardId) ?? undefined,
        };
      });
  });

  readonly plotCraftTiles = computed<ItemGridTile[]>(() => {
    const plot = this.selectedPlot();
    if (!plot || plot.kind === 'crop') return [];
    const cards = this.store.content.cards();
    return this.store
      .getRecipesForStation(plot.stationId)
      .filter((recipe) =>
        recipe.inputs.every((inp) => this.store.countInInventory(inp.cardId) >= 1),
      )
      .map((recipe) => {
        const outCard = cards[recipe.outputCardId];
        return {
          key: recipe.id,
          cardId: recipe.outputCardId,
          icon: outCard?.icon ?? '⚙️',
          name: outCard?.th ?? recipe.outputCardId,
          maxQty: 1,
          selectedQty: 0,
          priceText: `⏳ ${recipe.turns}w`,
          priceKind: 'sell',
          tone: 'amber',
          actionLabel: 'ผลิต',
          dataModalRecipe: recipe.id,
        };
      });
  });

  readonly bagTiles = computed<ItemGridTile[]>(() => {
    const cards = this.store.content.cards();
    return this.store.inventoryStacks().map((st) => {
      const card = cards[st.cardId];
      return {
        key: st.key,
        cardId: st.cardId,
        icon: card?.icon ?? '📦',
        name: card?.th ?? st.cardId,
        maxQty: st.count,
        selectedQty: 0,
        ownedCount: st.count,
        priceText: '',
        priceKind: 'quest',
        tone: 'amber',
      };
    });
  });

  readonly missionInfoOpen = signal<boolean>(false);

  openMissionInfo(): void {
    this.missionInfoOpen.set(true);
  }

  closeMissionInfo(): void {
    this.missionInfoOpen.set(false);
  }

  readonly inspectedCardId = signal<string | null>(null);

  onOpenItemInfo(cardId: string): void {
    this.inspectedCardId.set(cardId);
  }

  closeItemInfo(): void {
    this.inspectedCardId.set(null);
  }

  readonly inspectedRecipe = signal<{ recipe: RecipeDefinition; plot: PlotSlot | null } | null>(
    null,
  );

  onInspectPlotSeed(seedId: string): void {
    const plot = this.selectedPlot();
    if (!plot) return;
    const growRecipe = this.store.content
      .recipes()
      .find((r) => r.inputs.some((inp) => inp.cardId === seedId));
    if (!growRecipe) {
      this.onPlantSeed(seedId);
      return;
    }
    this.inspectedRecipe.set({ recipe: growRecipe, plot });
  }

  onInspectPlotRecipe(recipeId: string): void {
    const plot = this.selectedPlot();
    if (!plot) return;
    const recipe = this.store.content.recipes().find((r) => r.id === recipeId);
    if (!recipe) return;
    this.inspectedRecipe.set({ recipe, plot });
  }

  onOpenRecipeDetail(recipe: RecipeDefinition): void {
    this.inspectedRecipe.set({ recipe, plot: null });
  }

  closeRecipeDetail(): void {
    this.inspectedRecipe.set(null);
  }

  onStartRecipeFromModal(recipe: RecipeDefinition): void {
    const current = this.inspectedRecipe();
    const plot = current?.plot;
    if (!plot) return;
    this.inspectedRecipe.set(null);
    void this.store.craftItem({ plotId: plot.id, recipeId: recipe.id });
    this.closeDrawer();
  }

  readonly presentVillageNpcs = computed<Array<Exclude<NpcId, 'grandpa'>>>(() => [
    'somsri',
    ...this.store.villageVisitors(),
  ]);

  /**
   * Unified resolver for all NPC quest and event popup dialogs so every dialog
   * shares a single modal component, layout, and configuration builder.
   */
  readonly activeNpcDialog = computed<ActiveNpcDialog | null>(() => {
    // 1. Multi-NPC Story / Outcome Event Modal (highest priority)
    const story = this.storyModal();
    if (story) {
      const curLine = story.lines[story.currentIdx];
      if (!curLine) return null;
      const speaker = this.getNpc(curLine.npcId);
      const isLastLine = story.currentIdx >= story.lines.length - 1;
      const badges: NpcDialogBadge[] =
        story.lines.length > 1
          ? [{ label: `${story.currentIdx + 1}/${story.lines.length}`, tone: 'dark' }]
          : [];
      return {
        kind: 'story',
        story,
        isLastLine,
        config: this.buildNpcDialogConfig(curLine.npcId, {
          scene: curLine.scene ?? story.defaultScene,
          dialogue: curLine.text,
          eyebrow: story.title,
          title: speaker.name,
          badges,
          accentBorder: 'gold',
          zIndex: 60,
          backdropDismiss: true,
        }),
      };
    }

    // 2. Season-End NPC Visit Event Modal
    const mission = this.store.seasonalMission();
    if (this.store.tutorialStep() === null && this.store.pendingSeasonEnd() && mission) {
      const endNpc = this.getNpc(mission.npcId);
      const season = this.store.season();
      return {
        kind: 'season-end',
        mission,
        npcName: endNpc.name,
        config: this.buildNpcDialogConfig(mission.npcId, {
          scene: mission.scene,
          dialogue: mission.seasonEndPrompt,
          eyebrow: `${season.icon} สิ้นสุด${season.th} (สัปดาห์ที่ ${this.store.week()})`,
          title: `${mission.icon} ${mission.title}`,
          badges: [
            {
              label: `เป้า ${mission.targetAssets}${this.store.seasonalMissionUnit()}`,
              tone: 'amber',
            },
          ],
          backLabel: this.seasonEndView() === 'deliver' ? 'กลับ' : undefined,
          zIndex: 55,
          backdropDismiss: false,
        }),
      };
    }

    // 3. Season Intro NPC Story Event Modal
    if (this.store.pendingSeasonIntro() && mission) {
      const introLine = this.getSeasonIntroLine(mission);
      const introSpeaker = this.getNpc(introLine.npcId);
      const isLastLine = this.isSeasonIntroLastLine(mission);
      const season = this.store.season();
      const badges: NpcDialogBadge[] = [];
      if (mission.introLines.length > 1) {
        badges.push({
          label: `${this.seasonIntroLineIdx() + 1}/${mission.introLines.length}`,
          tone: 'dark',
        });
      }
      if (mission.storyOrder) {
        badges.push({ label: `บทที่ ${mission.storyOrder}`, tone: 'amber' });
      }
      return {
        kind: 'season-intro',
        mission,
        isLastLine,
        config: this.buildNpcDialogConfig(introLine.npcId, {
          scene: introLine.scene ?? mission.scene,
          dialogue: introLine.text,
          eyebrow: `${season.icon} ปีที่ ${this.store.year()} · ${season.th}`,
          title: `${introSpeaker.name} — ${introSpeaker.role}`,
          badges,
          zIndex: 55,
          backdropDismiss: false,
        }),
      };
    }

    // 4. NPC Dialogue & Quest Modal
    const npcId = this.selectedNpcId();
    if (this.activeDrawer() === 'npc' && npcId) {
      const npc = this.getNpc(npcId);
      const hearts = this.getNpcHearts(npcId);
      const view = this.npcDialogView();
      return {
        kind: 'npc',
        npcId,
        npcName: npc.name,
        config: this.buildNpcDialogConfig(npcId, {
          scene:
            view.mode === 'shop'
              ? 'shop'
              : this.store.activeScene() === 'farm'
                ? 'farm'
                : undefined,
          dialogue: this.getActiveNpcDialogue(npcId),
          title: view.mode === 'shop' ? 'ร้านแลกเปลี่ยนป้าสมศรี' : npc.name,
          hearts,
          showClose: true,
          backLabel: view.mode !== 'choices' ? 'กลับ' : undefined,
          zIndex: 50,
          backdropDismiss: true,
        }),
      };
    }

    return null;
  });

  private getActiveNpcDialogue(npcId: NpcId): string {
    const view = this.npcDialogView();
    if (view.mode === 'shop') {
      return '“เชิญเลือกของในกระเป๋ามาวางแลก แล้วเลือกสินค้าในร้านป้าได้เลยจ้ะ! แตะที่ไอเทมหรือปุ่ม +/- เพื่อปรับจำนวนนะ”';
    }
    if (view.mode === 'seasonal-mission') {
      const sm = this.activeNpcSeasonalMission();
      if (sm) {
        return `“${sm.desc}”`;
      }
    }
    if (view.mode === 'chain-quest') {
      const q = this.selectedChainQuest();
      if (q) {
        if (!q.unlockedByHearts) {
          return `“เรื่องนี้ไว้เราสนิทกันมากกว่านี้ก่อนนะ ค่อยมาคุยกันใหม่!”`;
        }
        if (q.step.reqs.length === 0) {
          return `“${q.step.desc}”`;
        }
        const reqText = this.formatQuestReqsText(q.step.reqs);
        return `“${q.step.desc} ถ้าหามาได้ช่วยวาง ${reqText} ให้หน่อยนะ!”`;
      }
    }
    if (view.mode === 'short-quest') {
      const sq = this.selectedShortQuest();
      if (sq) {
        if (sq.desc) {
          return `“${sq.desc}”`;
        }
        const reqText = this.formatQuestReqsText(sq.reqs);
        return `“ช่วงนี้กำลังอยากได้ ${reqText} อยู่พอดีเลย ถ้ามีในกระเป๋าช่วยวางส่งให้หน่อยนะ!”`;
      }
    }
    return this.getNpcDialogue(npcId);
  }

  private formatQuestReqsText(reqs: Array<{ cardId: string; qty: number }>): string {
    const cards = this.store.content.cards();
    return reqs
      .map((r) => {
        const c = cards[r.cardId];
        return `${c?.icon ?? ''} ${c?.th ?? r.cardId} ×${r.qty}`.trim();
      })
      .join(' และ ');
  }

  getQuestSelectedForCard(cardId: string): number {
    const qtyMap = this.questOfferQty();
    return this.eligibleQuestStacks()
      .filter((st) => st.cardId === cardId)
      .reduce((sum, st) => sum + Math.min(st.count, qtyMap[st.key] ?? 0), 0);
  }

  setNpcDialogView(view: NpcDialogView): void {
    if (view.mode === 'shop') {
      this.clearTradeSelection();
    } else if (view.mode === 'seasonal-mission') {
      this.missionOfferQty.set({});
    } else if (view.mode === 'chain-quest' || view.mode === 'short-quest') {
      this.questOfferQty.set({});
    }
    this.npcDialogView.set(view);
  }

  setSeasonEndView(view: 'choices' | 'deliver'): void {
    if (view === 'deliver') {
      this.missionOfferQty.set({});
    }
    this.seasonEndView.set(view);
  }

  onAdjustMissionTile(event: { key: string; delta: number }): void {
    const stack = this.store.eligibleMissionStacks().find((st) => st.key === event.key);
    if (!stack) return;
    this.adjustMissionOfferQty(stack, event.delta);
  }

  onAdjustQuestTile(event: { key: string; delta: number }): void {
    const stack = this.eligibleQuestStacks().find((st) => st.key === event.key);
    if (!stack) return;
    const req = this.activeQuestReqs().find((r) => r.cardId === stack.cardId);
    if (!req) return;
    const current = this.questOfferQty()[stack.key] ?? 0;
    const otherSelected = this.getQuestSelectedForCard(stack.cardId) - current;
    const maxAllowed = Math.min(stack.count, Math.max(0, req.qty - otherSelected));
    const next = Math.max(0, Math.min(maxAllowed, current + event.delta));
    this.questOfferQty.update((prev) => ({ ...prev, [stack.key]: next }));
  }

  onAdjustTradeOfferTile(event: { key: string; delta: number }): void {
    const stack = this.tradeableStacks().find((st) => st.key === event.key);
    if (!stack) return;
    this.adjustOfferQty(stack, event.delta);
  }

  onAdjustTradeCartTile(event: { key: string; delta: number }): void {
    this.adjustCartQty(event.key, event.delta);
  }

  onSubmitActiveQuest(npcId: NpcId): void {
    const view = this.npcDialogView();
    if (view.mode === 'chain-quest') {
      void this.onCompleteChainStep(view.chainId);
    } else if (view.mode === 'short-quest') {
      void this.onCompleteShortQuest(npcId, view.questId);
    }
  }

  private buildNpcDialogConfig(
    npcId: NpcId,
    options: Omit<NpcDialogConfig, 'speakerName' | 'backgroundSrc' | 'characterSrc'> & {
      scene?: DialogSceneId;
    },
  ): NpcDialogConfig {
    const { scene, ...rest } = options;
    const npc = this.getNpc(npcId);
    const resolvedScene = scene ?? getNpcDefaultDialogScene(npcId);
    return {
      speakerName: npc.name,
      backgroundSrc: getDialogSceneBackground(resolvedScene),
      characterSrc: getNpcBustSprite(npcId),
      ...rest,
    };
  }

  onNpcDialogBackdrop(): void {
    const dialog = this.activeNpcDialog();
    if (!dialog) return;
    if (dialog.kind === 'story') {
      this.onAdvanceStoryModal();
    } else if (dialog.kind === 'npc') {
      this.closeDrawer();
    }
  }

  onNpcDialogClose(): void {
    const dialog = this.activeNpcDialog();
    if (!dialog) return;
    if (dialog.kind === 'npc') {
      this.closeDrawer();
    } else if (dialog.kind === 'story') {
      this.closeStoryModal();
    }
  }

  onNpcDialogBack(): void {
    const dialog = this.activeNpcDialog();
    if (!dialog) return;
    if (dialog.kind === 'npc' && this.npcDialogView().mode !== 'choices') {
      this.setNpcDialogView({ mode: 'choices' });
    } else if (dialog.kind === 'season-end' && this.seasonEndView() === 'deliver') {
      this.setSeasonEndView('choices');
    }
  }

  private allowExitNavigation = false;
  private hasVillageHistoryEntry = false;

  ngOnInit(): void {
    this.setupBackButtonInterception();
    void this.initAndSyncRoute();
  }

  /**
   * Called by Angular Router's canDeactivate guard whenever browser/Android Back
   * attempts to leave /play/:scene (e.g. back to the landing page '/').
   * Returning false cancels the exit and keeps the player in-game.
   */
  canDeactivateGame(nextUrl?: string): boolean {
    if (this.allowExitNavigation) {
      return true;
    }

    // Never block imperative in-app navigation (tab clicks, swipe, reset, etc.)
    const nav = this.router.getCurrentNavigation();
    if (nav && nav.trigger !== 'popstate') {
      return true;
    }

    // Allow in-game back navigation (e.g. /play/village -> /play/farm)
    if (nextUrl?.startsWith('/play/')) {
      return true;
    }

    if (this.store.activeScene() !== 'farm') {
      this.closeDrawer();
      this.closeStoryModal();
      void this.store.switchScene('farm');
      this.hasVillageHistoryEntry = false;
      void this.router.navigate(['/play/farm'], { replaceUrl: true });
      return false;
    }

    // Already on farm scene: only close any open popup/drawer and stay in the game
    this.closeTopmostPopup();
    return false;
  }

  private closeTopmostPopup(): void {
    if (this.cancelTargetPlot()) {
      this.closeCancelPlotModal();
    } else if (this.inspectedRecipe()) {
      this.closeRecipeDetail();
    } else if (this.inspectedCardId()) {
      this.closeItemInfo();
    } else if (this.missionInfoOpen()) {
      this.closeMissionInfo();
    } else if (this.storyModal()) {
      this.closeStoryModal();
    } else if (this.activeDrawer() !== 'none') {
      this.closeDrawer();
    }
  }

  readonly cancelTargetInfo = computed(() => {
    const plot = this.cancelTargetPlot();
    if (!plot) return null;

    const year = this.store.year();
    const week = this.store.week();
    const isDigging = (plot.diggingWeeks ?? 0) > 0;

    if (isDigging) {
      const sameWeek = plot.digStartedYear === year && plot.digStartedWeek === week;
      return {
        plot,
        isDigging: true,
        icon: 'hoe',
        title: 'ยกเลิกการขุดแปลงปลูกใหม่?',
        subtitle: `เหลือเวลาขุด ${plot.diggingWeeks ?? 1} สัปดาห์ · ใช้ 1 MD`,
        sameWeek,
        refundInputs: [] as Array<{ cardId: string; qty: number }>,
      };
    }

    const job = plot.job;
    if (!job || job.remainingWeeks <= 0) return null;
    const outCard = this.store.content.cards()[job.outputId];
    const sameWeek = job.startedYear === year && job.startedWeek === week;
    const refundInputs = sameWeek
      ? (job.consumedInputs ?? this.allRecipes.find((r) => r.id === job.recipeId)?.inputs ?? [])
      : [];

    return {
      plot,
      isDigging: false,
      icon: job.outputId,
      title: `ยกเลิกการ${plot.kind === 'crop' ? 'ปลูก' : 'ผลิต'} ${outCard?.th ?? job.outputId}?`,
      subtitle: `เหลือเวลา ${job.remainingWeeks} สัปดาห์ · ใช้ 1 MD`,
      sameWeek,
      refundInputs,
    };
  });

  private setupBackButtonInterception(): void {
    if (typeof window === 'undefined' || !window.history?.pushState) return;

    // Chrome/Android History Manipulation Intervention ignores pushState entries
    // created without a real user gesture. Arm the same-document guard inside a
    // genuine user interaction (pointerdown / keydown) for cold-load / PWA sessions.
    const armOnUserGesture = () => {
      if (this.allowExitNavigation) return;
      const state = window.history.state as { cropycleGuard?: boolean } | null;
      if (!state?.cropycleGuard && window.location.pathname.startsWith('/play')) {
        window.history.pushState(
          { ...state, cropycleGuard: true },
          '',
          window.location.href,
        );
      }
    };

    const onPopState = () => {
      if (this.allowExitNavigation) return;
      // If browser stepped back to a non-/play route (e.g. '/'), let canDeactivateGame handle it
      if (!window.location.pathname.startsWith('/play')) {
        return;
      }

      const currentScene = this.store.activeScene();
      if (currentScene !== 'farm') {
        this.closeDrawer();
        this.closeStoryModal();
        this.hasVillageHistoryEntry = false;
        void this.store.switchScene('farm');
        if (window.location.pathname !== '/play/farm') {
          void this.router.navigate(['/play/farm'], { replaceUrl: true });
        }
        return;
      }

      // Same-URL popstate on /play/farm (from user-gesture guard): only close open popup
      this.closeTopmostPopup();
    };

    window.addEventListener('pointerdown', armOnUserGesture, { capture: true, passive: true });
    window.addEventListener('keydown', armOnUserGesture, { capture: true, passive: true });
    window.addEventListener('popstate', onPopState);

    this.destroyRef.onDestroy(() => {
      window.removeEventListener('pointerdown', armOnUserGesture, true);
      window.removeEventListener('keydown', armOnUserGesture, true);
      window.removeEventListener('popstate', onPopState);
    });
  }

  private async initAndSyncRoute(): Promise<void> {
    await this.store.load('default');

    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const sceneParam = params.get('scene');
        if (sceneParam === 'farm' || sceneParam === 'village') {
          if (sceneParam === 'farm' && this.store.activeScene() !== 'farm') {
            this.closeDrawer();
            this.hasVillageHistoryEntry = false;
          }
          if (this.store.activeScene() !== sceneParam) {
            void this.store.switchScene(sceneParam);
          }
        } else {
          void this.router.navigate(['/play/farm'], { replaceUrl: true });
        }
      });
  }

  onSwitchScene(scene: SceneId): void {
    this.closeDrawer();
    this.closeItemInfo();
    this.closeMissionInfo();
    this.closeCancelPlotModal();
    if (this.store.activeScene() !== scene) {
      void this.store.switchScene(scene);
    }
    if (scene === 'village' && !this.hasVillageHistoryEntry) {
      // Push /play/village on top of /play/farm inside this real user gesture so
      // Chrome/Android Back naturally steps back from village -> farm.
      this.hasVillageHistoryEntry = true;
      void this.router.navigate(['/play/village']);
      return;
    }
    if (scene === 'farm') {
      this.hasVillageHistoryEntry = false;
    }
    void this.router.navigate(['/play', scene], { replaceUrl: true });
  }

  onReturnHome(): void {
    this.allowExitNavigation = true;
    this.closeDrawer();
    if (typeof window !== 'undefined') {
      window.location.assign('/');
    }
  }

  onPlotSelect(plot: PlotSlot): void {
    if (plot.job || (plot.diggingWeeks ?? 0) > 0) return;
    this.selectedPlot.set(plot);
    this.activeDrawer.set('plot');
  }

  onHarvest(plotId: string): void {
    void this.store.harvestPlot(plotId);
  }

  onDigFarmPlot(): void {
    void this.store.digFarmPlot();
  }

  onRequestCancelPlot(plot: PlotSlot): void {
    this.cancelTargetPlot.set(plot);
  }

  closeCancelPlotModal(): void {
    this.cancelTargetPlot.set(null);
  }

  onConfirmCancelPlot(): void {
    const plot = this.cancelTargetPlot();
    if (!plot) return;
    this.cancelTargetPlot.set(null);
    void this.store.cancelPlotAction(plot.id);
  }

  onPlantSeed(seedId: string): void {
    const plot = this.selectedPlot();
    if (!plot) return;
    void this.store.plantCrop(plot.id, seedId);
    this.closeDrawer();
  }

  onCraftRecipe(recipeId: string): void {
    const plot = this.selectedPlot();
    if (!plot) return;
    void this.store.craftItem({ plotId: plot.id, recipeId });
    this.closeDrawer();
  }

  // =========================================================================
  // NPC Quest Completion (1:1 Prototype Flow)
  // =========================================================================

  async onCompleteChainStep(chainId: string): Promise<void> {
    const chain = this.questChains.find((c) => c.id === chainId);
    const s = this.store.state();
    if (!chain || !s) return;

    const idx = s.flags.oneTimeQuests.questChainProgress[chainId] ?? 0;
    const step = chain.steps[idx];
    if (!step) return;

    await this.store.completeQuestChainStep(chainId);

    const npcs = this.store.content.npcs();
    const heartNotes = (
      Object.entries(step.hearts) as Array<[Exclude<NpcId, 'grandpa'>, number]>
    )
      .map(([id, g]) => `${npcs[id]?.avatar ?? ''} ${npcs[id]?.name ?? id} +${g}❤️`)
      .join(' · ');

    const nextStep = chain.steps[idx + 1];
    const nextNpc = nextStep ? npcs[nextStep.npcId] : undefined;
    const nextHint = nextStep
      ? `\n\n➡️ ขั้นต่อไป (${idx + 2}/${chain.steps.length}): ไปคุยกับ ${nextNpc?.avatar ?? ''} ${nextNpc?.name ?? nextStep.npcId}`
      : `\n\n🎉 สำเร็จภารกิจต่อเนื่อง "${chain.title}" ครบทุกขั้นตอนแล้ว!`;

    this.closeDrawer();
    const rewardFooter = heartNotes
      ? `ความสนิท: ${heartNotes}\n🎁 ได้รับ: ${step.reward.label}`
      : `🎁 ได้รับ: ${step.reward.label}`;
    this.openStorySequence(
      `${chain.icon} ${step.title} — สำเร็จ!`,
      [{ npcId: step.npcId, text: `${step.doneText}${nextHint}` }],
      rewardFooter,
    );
  }

  async onCompleteShortQuest(npcId: NpcId, questId: string): Promise<void> {
    const sq = this.activeNpcQuests().shortQuests.find((q) => q.id === questId);
    if (!sq) return;

    await this.store.completeShortQuest(npcId, questId);

    const npc = this.store.content.npcs()[npcId];
    const hearts = this.getNpcHearts(npcId);
    const heartLine = `ความสนิท: ${npc?.avatar ?? ''} ${npc?.name ?? npcId} +1❤️ (ปัจจุบัน ${hearts}/5)`;

    this.closeDrawer();
    this.openStorySequence(
      `✅ ${sq.title} — สำเร็จ!`,
      [{ npcId, text: npc?.dialogues[Math.min((npc.dialogues.length || 1) - 1, hearts)] ?? '' }],
      `${heartLine}\n🎁 ได้รับ: ${sq.reward.label}`,
    );
  }

  getMissionOfferQty(stackKey: string): number {
    return this.missionOfferQty()[stackKey] ?? 0;
  }

  adjustMissionOfferQty(stack: InventoryStack, delta: number): void {
    const current = this.getMissionOfferQty(stack.key);
    const next = Math.max(0, Math.min(stack.count, current + delta));
    this.missionOfferQty.update((prev) => ({ ...prev, [stack.key]: next }));
  }

  getSeasonalMissionProgressPct(): number {
    const m = this.store.seasonalMission();
    if (!m || m.targetAssets <= 0) return 0;
    const currentVal = this.isDeliveryMission()
      ? this.missionOfferSum() > 0
        ? this.missionOfferSum()
        : this.store.seasonalMissionCurrentValue()
      : this.store.assetBreakdown().total;
    return Math.min(100, Math.round((currentVal / m.targetAssets) * 100));
  }

  async onClaimSeasonalMission(): Promise<void> {
    const m = this.store.seasonalMission();
    if (!m || m.status !== 'active') return;

    let offer: TradeOfferItem[] | undefined;
    if (this.isDeliveryMission()) {
      if (!this.canSubmitMissionDelivery()) return;
      offer = this.store
        .eligibleMissionStacks()
        .map((st) => ({
          cardId: st.cardId,
          quality: st.quality,
          qty: Math.min(st.count, this.getMissionOfferQty(st.key)),
        }))
        .filter((item) => item.qty > 0);
      if (!offer.length) return;
    } else if (!this.store.isSeasonalMissionReady()) {
      return;
    }

    const baseGold = m.baseGoldReward ?? 5;
    const bonusText =
      m.onTimeBonusGold > 0
        ? ` + 🪙 ${m.onTimeBonusGold}G (โบนัสสำเร็จในฤดู!)`
        : '';
    const npc = this.getNpc(m.npcId);

    await this.store.claimSeasonalMission(offer);
    this.missionOfferQty.set({});
    this.closeDrawer();
    this.openStorySequence(
      `${m.icon} ${m.title} — สำเร็จ!`,
      m.doneLines,
      `ความสนิท: ${npc.avatar} ${npc.name} +${m.heartGain}❤️\n🎁 ได้รับ: 🪙 +${baseGold}G${bonusText}`,
      m.scene,
    );
  }

  getSeasonIntroLine(mission: ActiveSeasonalMissionState): DialogueLine {
    const lines = mission.introLines;
    if (!lines || lines.length === 0) {
      return { npcId: mission.npcId, text: mission.desc, scene: mission.scene };
    }
    const idx = Math.min(this.seasonIntroLineIdx(), lines.length - 1);
    return lines[idx];
  }

  isSeasonIntroLastLine(mission: ActiveSeasonalMissionState): boolean {
    const total = mission.introLines?.length ?? 1;
    return this.seasonIntroLineIdx() >= total - 1;
  }

  async onAdvanceSeasonIntro(mission: ActiveSeasonalMissionState): Promise<void> {
    if (!this.isSeasonIntroLastLine(mission)) {
      this.seasonIntroLineIdx.update((idx) => idx + 1);
      return;
    }
    this.seasonIntroLineIdx.set(0);
    await this.store.dismissSeasonIntro();
  }

  async onResolveSeasonEnd(accepted: boolean): Promise<void> {
    const m = this.store.seasonalMission();
    if (!m || m.status !== 'active') return;

    const isDelivery = this.isDeliveryMission();
    let offer: TradeOfferItem[] | undefined;
    if (accepted) {
      if (isDelivery) {
        if (!this.canSubmitMissionDelivery()) return;
        offer = this.store
          .eligibleMissionStacks()
          .map((st) => ({
            cardId: st.cardId,
            quality: st.quality,
            qty: Math.min(st.count, this.getMissionOfferQty(st.key)),
          }))
          .filter((item) => item.qty > 0);
        if (!offer.length) return;
      } else if (!this.store.isSeasonalMissionReady()) {
        return;
      }
    }

    const npc = this.getNpc(m.npcId);
    const baseGold = m.baseGoldReward ?? 5;
    const bonusText =
      m.onTimeBonusGold > 0
        ? ` + 🪙 ${m.onTimeBonusGold}G (โบนัสสำเร็จในฤดู!)`
        : '';

    await this.store.resolveSeasonEnd({ accepted, offer });
    this.missionOfferQty.set({});
    this.seasonIntroLineIdx.set(0);
    this.closeDrawer();
    this.syncRouteToActiveScene();

    // Show follow-up multi-NPC dialogue based on outcome; closing it proceeds to the next season intro
    if (accepted) {
      this.openStorySequence(
        `${m.icon} ${m.title} — สำเร็จ!`,
        m.doneLines,
        `ความสนิท: ${npc.avatar} ${npc.name} +${m.heartGain}❤️\n🎁 ได้รับ: 🪙 +${baseGold}G${bonusText}`,
        m.scene,
      );
    } else {
      const policy = m.deliveryRule?.shortfallPolicy ?? (isDelivery ? 'take_matching' : 'none');
      const isAllSellable = !m.deliveryRule?.allowedCardIds?.length;
      const failFooter =
        isDelivery && policy === 'take_matching'
          ? isAllSellable
            ? `🎒 มอบของทั้งหมดเท่าที่มีให้ ${npc.name} แล้ว — เริ่มฤดูถัดไปใหม่ (กด 🌿 เก็บสมุนไพรป่าตั้งตัวใหม่ได้!)`
            : `🎒 มอบของตามเงื่อนไขทั้งหมดเท่าที่มีให้ ${npc.name} แล้ว (ของชนิดอื่นยังอยู่ในกระเป๋า) — ไม่ได้รับรางวัลในฤดูนี้`
          : 'ภารกิจประจำฤดูนี้สิ้นสุดลงแล้ว — เตรียมพบภารกิจใหม่ในฤดูถัดไป!';
      this.openStorySequence(
        `${m.icon} ${m.title} — ไม่สำเร็จในฤดูนี้`,
        m.failLines,
        failFooter,
        m.scene,
      );
    }
  }

  openStorySequence(
    title: string,
    lines: DialogueLine[],
    footer: string,
    defaultScene?: DialogSceneId,
  ): void {
    if (!lines.length) return;
    this.storyModal.set({ title, lines, currentIdx: 0, footer, defaultScene });
  }

  onAdvanceStoryModal(): void {
    const modal = this.storyModal();
    if (!modal) return;
    if (modal.currentIdx < modal.lines.length - 1) {
      this.storyModal.set({ ...modal, currentIdx: modal.currentIdx + 1 });
    } else {
      this.storyModal.set(null);
    }
  }

  closeStoryModal(): void {
    this.storyModal.set(null);
  }

  // =========================================================================
  // Barter Market Controls
  // =========================================================================

  getOfferQty(stackKey: string): number {
    return this.tradeOfferQty()[stackKey] ?? 0;
  }

  adjustOfferQty(stack: InventoryStack, delta: number): void {
    const current = this.tradeOfferQty();
    const nextQty = Math.max(0, Math.min(stack.count, (current[stack.key] ?? 0) + delta));
    this.tradeOfferQty.set({ ...current, [stack.key]: nextQty });
  }

  getCartQty(cardId: string): number {
    return this.tradeCartQty()[cardId] ?? 0;
  }

  adjustCartQty(cardId: string, delta: number): void {
    const def = this.store.content.cards()[cardId];
    const maxQty = def?.type === 'tool' ? 1 : 99;
    const current = this.tradeCartQty();
    const nextQty = Math.max(0, Math.min(maxQty, (current[cardId] ?? 0) + delta));
    this.tradeCartQty.set({ ...current, [cardId]: nextQty });
  }

  async onConfirmBarterTrade(): Promise<void> {
    if (!this.canConfirmTrade()) return;

    const offerMap = this.tradeOfferQty();
    const offer: TradeOfferItem[] = this.tradeableStacks()
      .map((st) => ({
        cardId: st.cardId,
        quality: st.quality,
        qty: Math.min(st.count, offerMap[st.key] ?? 0),
      }))
      .filter((o) => o.qty > 0);

    const buy: TradePurchaseItem[] = Object.entries(this.tradeCartQty())
      .map(([cardId, qty]) => ({ cardId, qty }))
      .filter((b) => b.qty > 0);

    await this.store.executeTrade({ offer, buy });
    this.clearTradeSelection();
    if (this.store.tutorialStep() === 8) {
      this.closeDrawer();
    }
  }

  clearTradeSelection(): void {
    this.tradeOfferQty.set({});
    this.tradeCartQty.set({});
  }

  // =========================================================================
  // Cloud Sync, Save Backup, Turn, Tutorial & Sanctuary Actions
  // =========================================================================

  async onSignInGoogle(): Promise<void> {
    this.settingsNotice.set(null);
    const ok = await this.store.cloudSync.signInWithGoogle();
    if (ok) {
      this.settingsNotice.set('☁️ เข้าสู่ระบบ Google และซิงก์เซฟเรียบร้อยแล้ว!');
    }
  }

  async onSyncNow(): Promise<void> {
    this.settingsNotice.set('กำลังซิงก์ข้อมูลกับ Firestore...');
    await this.store.cloudSync.syncNow();
    const status = this.store.cloudSync.status();
    this.settingsNotice.set(
      status === 'synced' ? '☁️ ซิงก์ข้อมูลล่าสุดกับ Firestore สำเร็จ!' : 'ไม่สามารถซิงก์ได้ในขณะนี้',
    );
  }

  async onRefreshContent(): Promise<void> {
    this.settingsNotice.set('กำลังโหลดข้อมูลเกมล่าสุดจาก Firestore...');
    const ok = await this.store.content.refreshContent();
    const meta = this.store.content.meta();
    this.settingsNotice.set(
      ok
        ? `📦 อัปเดตข้อมูลเกมเรียบร้อย (${meta?.source === 'firestore' ? `Firestore ${meta.env}` : 'Static'})`
        : 'ไม่สามารถอัปเดตข้อมูลเกมได้ในขณะนี้',
    );
  }

  async onSignOutGoogle(): Promise<void> {
    await this.store.cloudSync.signOutUser();
    this.settingsNotice.set('ออกจากระบบ Google แล้ว (เซฟในเครื่องยังคงอยู่)');
  }

  onForage(): void {
    void this.store.forageWildHerb();
  }

  async onEndWeek(): Promise<void> {
    this.closeDrawer();
    this.seasonEndView.set('choices');
    await this.store.endWeek();
    this.syncRouteToActiveScene();
  }

  private syncRouteToActiveScene(): void {
    const activeScene = this.store.activeScene();
    if (activeScene === 'farm') {
      this.hasVillageHistoryEntry = false;
    }
    if (this.route.snapshot.paramMap.get('scene') !== activeScene) {
      void this.router.navigate(['/play', activeScene], { replaceUrl: true });
    }
  }

  onSkipTutorial(): void {
    void this.store.skipTutorial();
  }

  async onResetProgress(): Promise<void> {
    this.closeDrawer();
    await this.store.resetProgress('default');
    void this.router.navigate(['/play/farm']);
  }

  onOpenDrawer(drawer: ActiveDrawer): void {
    this.settingsNotice.set(null);
    if (drawer === 'market') {
      this.clearTradeSelection();
      this.missionOfferQty.set({});
      this.selectedNpcId.set('somsri');
      this.npcDialogView.set({ mode: 'shop' });
      this.activeDrawer.set('npc');
      return;
    }
    if (drawer === 'quests') {
      this.missionOfferQty.set({});
    }
    this.activeDrawer.set(drawer);
  }

  onNpcSelect(npcId: NpcId): void {
    this.missionOfferQty.set({});
    this.questOfferQty.set({});
    this.clearTradeSelection();
    this.selectedNpcId.set(npcId);
    this.npcDialogView.set({ mode: 'choices' });
    this.activeDrawer.set('npc');
  }

  onMenuNpcSelect(npcId: NpcId): void {
    const diorama = this.dioramaRef();
    if (diorama) {
      diorama.walkToNpc(npcId, () => this.onNpcSelect(npcId));
    } else {
      this.onNpcSelect(npcId);
    }
  }

  onMenuMarketClick(): void {
    const diorama = this.dioramaRef();
    if (diorama) {
      diorama.walkToNpc('somsri', () => this.onOpenDrawer('market'));
    } else {
      this.onOpenDrawer('market');
    }
  }

  closeDrawer(): void {
    this.activeDrawer.set('none');
    this.selectedPlot.set(null);
    this.inspectedRecipe.set(null);
    this.selectedNpcId.set(null);
    this.npcDialogView.set({ mode: 'choices' });
    this.clearTradeSelection();
    this.missionOfferQty.set({});
    this.questOfferQty.set({});
  }

  getCard(cardId: string) {
    return this.store.content.cards()[cardId];
  }

  getNpc(npcId: NpcId) {
    return this.store.content.npcs()[npcId]!;
  }

  getNpcPortrait(npcId: NpcId): string {
    return GAME_ASSETS.SPRITES.portraits[npcId] ?? GAME_ASSETS.SPRITES.portraits.grandpa;
  }

  getNpcHearts(npcId: NpcId): number {
    return this.store.state()?.flags.npcFavor[npcId] ?? 0;
  }

  getNpcDialogue(npcId: NpcId): string {
    const npc = this.store.content.npcs()[npcId];
    if (!npc || npc.dialogues.length === 0) return '';
    if (npcId === 'grandpa') {
      const idx = (this.store.week() - 1) % npc.dialogues.length;
      return npc.dialogues[idx];
    }
    const hearts = this.getNpcHearts(npcId);
    return npc.dialogues[Math.min(npc.dialogues.length - 1, hearts)];
  }

  formatHeartsMap(hearts: Partial<Record<NpcId, number>>): string {
    const npcs = this.store.content.npcs();
    return (Object.entries(hearts) as Array<[NpcId, number]>)
      .map(([id, g]) => `${npcs[id]?.name ?? id} +${g}❤️`)
      .join(', ');
  }

  getChainProgress(chainId: string): number {
    return this.store.state()?.flags.oneTimeQuests.questChainProgress[chainId] ?? 0;
  }

  hasMetaUpgrade(upgradeId: string): boolean {
    return this.store.state()?.flags.oneTimeQuests.unlockedUpgrades.includes(upgradeId) ?? false;
  }

  getSeedRecipeId(seedCardId: string): string {
    return `grow_${seedCardId.replace('_seed', '')}`;
  }

  getRecipeOutputs(recipe: RecipeDefinition) {
    return getRecipeOutputs(recipe);
  }

  getRecipeReqAttributes(recipe: RecipeDefinition): string[] {
    return getRecipeReqAttributes(recipe);
  }

  getAttributeDisplay(attrId: string) {
    return this.store.content.getAttributeDisplay(attrId);
  }
}
