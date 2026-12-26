import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { getStationSprite } from '../../../../core/constants/game-assets.constants';
import { GameContentStore } from '../../../../core/content/game-content.store';
import { PlotSlot } from '../../../../core/models/game-save.models';

@Component({
  selector: 'app-farming-grid',
  standalone: true,
  imports: [],
  templateUrl: './farming-grid.component.html',
  styleUrl: './farming-grid.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FarmingGridComponent {
  private readonly content = inject(GameContentStore);

  readonly plots = input.required<PlotSlot[]>();
  readonly ownedTools = input.required<string[]>();

  readonly plotSelect = output<PlotSlot>();
  readonly harvestClick = output<string>();

  readonly cropGridPreview = [0, 1, 2, 3, 4, 5];

  getStationName(stationId: string): string {
    return this.content.cards()[stationId]?.th ?? stationId;
  }

  getStationSpriteUrl(stationId: string): string {
    return getStationSprite(stationId);
  }

  getOutputIcon(cardId: string): string {
    return this.content.cards()[cardId]?.icon ?? '🌱';
  }

  getOutputName(cardId: string): string {
    return this.content.cards()[cardId]?.th ?? cardId;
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

  isReady(plot: PlotSlot): boolean {
    return !!plot.job && plot.job.remainingWeeks === 0;
  }

  onCardClick(plot: PlotSlot): void {
    if (this.isReady(plot)) {
      this.harvestClick.emit(plot.id);
      return;
    }
    this.plotSelect.emit(plot);
  }

  onHarvestButtonClick(event: Event, plotId: string): void {
    event.stopPropagation();
    this.harvestClick.emit(plotId);
  }
}
