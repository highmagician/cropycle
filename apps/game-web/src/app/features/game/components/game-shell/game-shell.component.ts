import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { CARDS, NPCS } from '../../../../core/constants/game-data.constants';
import { NpcId, PlotSlot, SceneId } from '../../../../core/models/game-save.models';
import { GameStateService } from '../../../../core/services/game-state.service';
import { BottomActionBarComponent } from '../bottom-action-bar/bottom-action-bar.component';
import { ChatBubbleComponent } from '../chat-bubble/chat-bubble.component';
import { DioramaSceneComponent } from '../diorama-scene/diorama-scene.component';
import { FarmingGridComponent } from '../farming-grid/farming-grid.component';
import { HudOverlayComponent } from '../hud-overlay/hud-overlay.component';

type ActiveDrawer = 'none' | 'bag' | 'plot' | 'quests' | 'market';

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

  onQuickBuyWithGold(cardId: string, cost: number): void {
    void this.store.executeTrade({
      offer: [{ cardId: 'gold_coin', qty: cost }],
      buy: [{ cardId, qty: 1 }],
    });
  }

  onForage(): void {
    void this.store.forageWildHerb();
  }

  onEndWeek(): void {
    this.closeDrawer();
    void this.store.endWeek();
  }

  onOpenDrawer(drawer: ActiveDrawer): void {
    this.activeDrawer.set(drawer);
  }

  onNpcSelect(_npcId: NpcId): void {
    this.activeDrawer.set('quests');
  }

  closeDrawer(): void {
    this.activeDrawer.set('none');
    this.selectedPlot.set(null);
  }

  getCard(cardId: string) {
    return CARDS[cardId];
  }

  getNpc(npcId: NpcId) {
    return NPCS[npcId];
  }
}
