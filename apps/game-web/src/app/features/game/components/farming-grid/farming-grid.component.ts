import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {
  getItemSprite,
  getPlotPlantSprite,
  getStationSprite,
} from '../../../../core/constants/game-assets.constants';
import { GameContentStore } from '../../../../core/content/game-content.store';
import { ActivePlotJob, PlotSlot, getJobOutputs } from '../../../../core/models/game-save.models';
import { GameIconComponent } from '../../../../shared/components/game-icon/game-icon.component';

export interface IngredientDropPiece {
  key: string;
  cardId: string;
  delayMs: number;
  durationMs: number;
  offsetX: number;
}

@Component({
  selector: 'app-farming-grid',
  standalone: true,
  imports: [GameIconComponent],
  templateUrl: './farming-grid.component.html',
  styleUrl: './farming-grid.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FarmingGridComponent {
  private readonly content = inject(GameContentStore);
  private readonly destroyRef = inject(DestroyRef);

  readonly plots = input.required<PlotSlot[]>();
  readonly ownedTools = input.required<string[]>();
  readonly canDigPlot = input<boolean>(false);
  readonly remainingManDays = input<number>(7);

  readonly plotSelect = output<PlotSlot>();
  readonly harvestClick = output<string>();
  readonly digPlotClick = output<void>();
  readonly cancelPlotClick = output<PlotSlot>();

  /** Active 1-second production start animations keyed by plotId */
  readonly dropAnimsByPlot = signal<Record<string, IngredientDropPiece[]>>({});

  private prevJobPresent = new Map<string, boolean>();
  private initializedPlots = false;
  private animSeq = 0;
  private readonly animTimers = new Map<string, ReturnType<typeof setTimeout>>();

  /** Staggered isometric plant positions matching the diagonal soil furrows of station-plot.webp */
  readonly plotPlantLayers = [
    { id: 'back', cls: 'plant-cluster--back' },
    { id: 'left', cls: 'plant-cluster--left' },
    { id: 'right', cls: 'plant-cluster--right' },
    { id: 'front', cls: 'plant-cluster--front' },
  ];

  constructor() {
    this.destroyRef.onDestroy(() => {
      for (const timer of this.animTimers.values()) {
        clearTimeout(timer);
      }
      this.animTimers.clear();
    });

    effect(() => {
      const currentPlots = this.plots();
      if (!this.initializedPlots) {
        this.initializedPlots = true;
        for (const p of currentPlots) {
          this.prevJobPresent.set(p.id, Boolean(p.job));
        }
        return;
      }

      const newlyStarted: PlotSlot[] = [];
      const nextMap = new Map<string, boolean>();
      for (const p of currentPlots) {
        const hadJob = this.prevJobPresent.get(p.id) ?? false;
        const hasJob = Boolean(p.job);
        nextMap.set(p.id, hasJob);
        if (!hadJob && hasJob && p.job && p.job.remainingWeeks > 0) {
          newlyStarted.push(p);
        }
      }
      this.prevJobPresent = nextMap;

      for (const plot of newlyStarted) {
        this.triggerProductionAnimation(plot);
      }
    });
  }

  private triggerProductionAnimation(plot: PlotSlot): void {
    const job = plot.job;
    if (!job) return;

    const rawInputs =
      job.consumedInputs ??
      this.content.recipes().find((r) => r.id === job.recipeId)?.inputs ??
      [];

    const expandedIds: string[] = [];
    for (const inp of rawInputs) {
      const count = Math.max(1, inp.qty);
      for (let i = 0; i < count; i++) {
        expandedIds.push(inp.cardId);
      }
    }
    if (expandedIds.length === 0) {
      expandedIds.push(job.outputId);
    }

    // Stagger all drops sequentially so the entire sequence finishes within 1000ms
    const n = expandedIds.length;
    const durationMs =
      n <= 1 ? 720 : Math.max(300, Math.min(540, Math.round(1000 / (1 + (n - 1) * 0.45))));
    const stepMs = n <= 1 ? 0 : Math.floor((1000 - durationMs) / (n - 1));
    const offsets = [0, -14, 14, -8, 8];
    const seq = ++this.animSeq;

    const pieces: IngredientDropPiece[] = expandedIds.map((cardId, idx) => ({
      key: `${plot.id}-${seq}-${idx}`,
      cardId,
      delayMs: idx * stepMs,
      durationMs,
      offsetX: n === 1 ? 0 : offsets[idx % offsets.length],
    }));

    this.dropAnimsByPlot.update((prev) => ({ ...prev, [plot.id]: pieces }));

    const prevTimer = this.animTimers.get(plot.id);
    if (prevTimer) clearTimeout(prevTimer);

    const timer = setTimeout(() => {
      this.animTimers.delete(plot.id);
      this.dropAnimsByPlot.update((prev) => {
        if (!prev[plot.id]) return prev;
        const copy = { ...prev };
        delete copy[plot.id];
        return copy;
      });
    }, 1050);
    this.animTimers.set(plot.id, timer);
  }

  getDropPieces(plotId: string): IngredientDropPiece[] {
    return this.dropAnimsByPlot()[plotId] ?? [];
  }

  isAnimatingStart(plotId: string): boolean {
    return (this.dropAnimsByPlot()[plotId]?.length ?? 0) > 0;
  }

  getStationName(stationId: string): string {
    return this.content.cards()[stationId]?.th ?? stationId;
  }

  getStationSpriteUrl(stationId: string): string {
    return getStationSprite(stationId);
  }

  getPlotPlantSpriteUrl(outputId: string, remainingWeeks: number): string {
    return getPlotPlantSprite(outputId, remainingWeeks);
  }

  getOutputSpriteUrl(cardId: string): string | null {
    return getItemSprite(cardId);
  }

  getOutputIcon(cardId: string): string {
    return this.content.cards()[cardId]?.icon ?? '🌱';
  }

  getOutputName(cardId: string): string {
    return this.content.cards()[cardId]?.th ?? cardId;
  }

  getRequiredToolId(stationId: string): string {
    return this.content.cards()[stationId]?.reqTool ?? '';
  }

  getRequiredToolName(stationId: string): string {
    const cards = this.content.cards();
    const reqTool = cards[stationId]?.reqTool;
    return reqTool ? (cards[reqTool]?.th ?? reqTool) : '';
  }

  hasRequiredTool(stationId: string): boolean {
    const reqTool = this.content.cards()[stationId]?.reqTool;
    if (!reqTool) return true;
    return this.ownedTools().includes(reqTool);
  }

  getJobOutputsLabel(job: ActivePlotJob): string {
    return getJobOutputs(job)
      .map((o) => `${this.getOutputName(o.cardId)} ×${o.qty}`)
      .join(' + ');
  }

  isDigging(plot: PlotSlot): boolean {
    return (plot.diggingWeeks ?? 0) > 0;
  }

  isReady(plot: PlotSlot): boolean {
    return !!plot.job && plot.job.remainingWeeks === 0;
  }

  isCancellable(plot: PlotSlot): boolean {
    return this.isDigging(plot) || (!!plot.job && plot.job.remainingWeeks > 0);
  }

  onCardClick(plot: PlotSlot): void {
    if (this.isReady(plot)) {
      this.harvestClick.emit(plot.id);
      return;
    }
    if (this.isCancellable(plot)) {
      this.cancelPlotClick.emit(plot);
      return;
    }
    this.plotSelect.emit(plot);
  }

  onHarvestButtonClick(event: Event, plotId: string): void {
    event.stopPropagation();
    this.harvestClick.emit(plotId);
  }

  onCancelButtonClick(event: Event, plot: PlotSlot): void {
    event.stopPropagation();
    this.cancelPlotClick.emit(plot);
  }
}
