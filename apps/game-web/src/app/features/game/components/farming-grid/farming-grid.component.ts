import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import {
  getItemSprite,
  getPlotPlantSprite,
  getStationSprite,
} from '../../../../core/constants/game-assets.constants';
import { GameContentStore } from '../../../../core/content/game-content.store';
import { PlotSlot } from '../../../../core/models/game-save.models';
import { GameIconComponent } from '../../../../shared/components/game-icon/game-icon.component';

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

  readonly plots = input.required<PlotSlot[]>();
  readonly ownedTools = input.required<string[]>();
  readonly canDigPlot = input<boolean>(false);
  readonly remainingManDays = input<number>(7);

  readonly plotSelect = output<PlotSlot>();
  readonly harvestClick = output<string>();
  readonly digPlotClick = output<void>();
  readonly cancelPlotClick = output<PlotSlot>();

  /** Staggered isometric plant positions matching the diagonal soil furrows of station-plot.webp */
  readonly plotPlantLayers = [
    { id: 'back', cls: 'plant-cluster--back' },
    { id: 'left', cls: 'plant-cluster--left' },
    { id: 'right', cls: 'plant-cluster--right' },
    { id: 'front', cls: 'plant-cluster--front' },
  ];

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
