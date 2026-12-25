import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { GAME_ASSETS } from '../../../../core/constants/game-assets.constants';
import { CARDS, NPCS } from '../../../../core/constants/game-data.constants';
import {
  InventoryStack,
  NpcId,
  PlotSlot,
  SceneId,
  TradeOfferItem,
  TradePurchaseItem,
} from '../../../../core/models/game-save.models';
import { GameStateService } from '../../../../core/services/game-state.service';
import { BottomActionBarComponent } from '../bottom-action-bar/bottom-action-bar.component';
import { ChatBubbleComponent } from '../chat-bubble/chat-bubble.component';
import { DioramaSceneComponent } from '../diorama-scene/diorama-scene.component';
import { FarmingGridComponent } from '../farming-grid/farming-grid.component';
import { HudOverlayComponent } from '../hud-overlay/hud-overlay.component';
import { TutorialSpotlightComponent } from '../tutorial-spotlight/tutorial-spotlight.component';

type ActiveDrawer = 'none' | 'bag' | 'plot' | 'quests' | 'market' | 'npc';

@Component({
  selector: 'app-game-shell',
  standalone: true,
  imports: [
    CommonModule,
    HudOverlayComponent,
    DioramaSceneComponent,
    ChatBubbleComponent,
    FarmingGridComponent,
    BottomActionBarComponent,
    TutorialSpotlightComponent,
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

  readonly activeDrawer = signal<ActiveDrawer>('none');
  readonly selectedPlot = signal<PlotSlot | null>(null);
  readonly selectedNpcId = signal<NpcId | null>(null);

  // Value-Matching Barter Shop selection state
  readonly tradeOfferQty = signal<Record<string, number>>({});
  readonly tradeCartQty = signal<Record<string, number>>({});

  readonly tradeableStacks = computed(() =>
    this.store.inventoryStacks().filter((st) => st.unitSellValue > 0),
  );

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

  readonly hasWheatInCart = computed(() => (this.tradeCartQty()['wheat_seed'] ?? 0) > 0);
  readonly wheatSeedCost = computed(() => this.store.getBuyValue('wheat_seed'));

  ngOnInit(): void {
    void this.initAndSyncRoute();
  }

  private async initAndSyncRoute(): Promise<void> {
    await this.store.load('default');

    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const sceneParam = params.get('scene');
        if (sceneParam === 'farm' || sceneParam === 'village') {
          void this.store.switchScene(sceneParam);
        } else {
          void this.router.navigate(['/play/farm'], { replaceUrl: true });
        }
      });
  }

  onSwitchScene(scene: SceneId): void {
    this.closeDrawer();
    void this.router.navigate(['/play', scene]);
  }

  onReturnHome(): void {
    this.closeDrawer();
    void this.router.navigate(['/']);
  }

  onPlotSelect(plot: PlotSlot): void {
    if (plot.job) return;
    this.selectedPlot.set(plot);
    this.activeDrawer.set('plot');
  }

  onHarvest(plotId: string): void {
    void this.store.harvestPlot(plotId);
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
    const def = CARDS[cardId];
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

    const prevTut = this.store.tutorialStep();
    await this.store.executeTrade({ offer, buy });
    this.clearTradeSelection();

    // Auto-close market drawer when Tutorial Step 3 finishes so Step 4 highlights "Return to Farm"
    if (prevTut === 2 && this.store.tutorialStep() === 3) {
      this.closeDrawer();
    }
  }

  clearTradeSelection(): void {
    this.tradeOfferQty.set({});
    this.tradeCartQty.set({});
  }

  // =========================================================================
  // Turn, Forage & Tutorial Actions
  // =========================================================================

  onForage(): void {
    void this.store.forageWildHerb();
  }

  onEndWeek(): void {
    this.closeDrawer();
    void this.store.endWeek();
  }

  onSkipTutorial(): void {
    void this.store.skipTutorial();
  }

  onCompleteTutorial(): void {
    void this.store.completeTutorial();
  }

  async onRestartTutorial(): Promise<void> {
    this.closeDrawer();
    await this.store.restartTutorial();
  }

  async onResetProgress(): Promise<void> {
    this.closeDrawer();
    await this.store.resetProgress('default');
    void this.router.navigate(['/play/farm']);
  }

  onOpenDrawer(drawer: ActiveDrawer): void {
    if (drawer === 'market') {
      this.clearTradeSelection();
    }
    this.activeDrawer.set(drawer);
  }

  onNpcSelect(npcId: NpcId): void {
    this.selectedNpcId.set(npcId);
    this.activeDrawer.set('npc');
  }

  closeDrawer(): void {
    this.activeDrawer.set('none');
    this.selectedPlot.set(null);
    this.selectedNpcId.set(null);
    this.clearTradeSelection();
  }

  getCard(cardId: string) {
    return CARDS[cardId];
  }

  getNpc(npcId: NpcId) {
    return NPCS[npcId];
  }

  getNpcPortrait(npcId: NpcId): string {
    return GAME_ASSETS.SPRITES.portraits[npcId] ?? GAME_ASSETS.SPRITES.portraits.grandpa;
  }

  getNpcBanner(npcId: NpcId): string {
    return GAME_ASSETS.SPRITES.banners[npcId] ?? GAME_ASSETS.SPRITES.banners.grandpa;
  }

  getNpcHearts(npcId: NpcId): number {
    if (npcId === 'grandpa') return 5;
    return this.store.state()?.flags.npcFavor[npcId] ?? 0;
  }

  getNpcDialogue(npcId: NpcId): string {
    const npc = NPCS[npcId];
    if (!npc || npc.dialogues.length === 0) return '';
    if (npcId === 'grandpa') {
      const idx = (this.store.week() - 1) % npc.dialogues.length;
      return npc.dialogues[idx];
    }
    const hearts = this.getNpcHearts(npcId);
    return npc.dialogues[Math.min(npc.dialogues.length - 1, hearts)];
  }

  getSeedRecipeId(seedCardId: string): string {
    return `grow_${seedCardId.replace('_seed', '')}`;
  }
}
