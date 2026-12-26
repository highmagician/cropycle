import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { getStationSprite } from '../../../../core/constants/game-assets.constants';
import { CARDS } from '../../../../core/constants/game-data.constants';
import { PlotSlot } from '../../../../core/models/game-save.models';

@Component({
  selector: 'app-farming-grid',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './farming-grid.component.html',
  styleUrl: './farming-grid.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FarmingGridComponent {
  readonly plots = input.required<PlotSlot[]>();
  readonly ownedTools = input.required<string[]>();

  readonly plotSelect = output<PlotSlot>();
  readonly harvestClick = output<string>();

  readonly cropGridPreview = [0, 1, 2, 3, 4, 5];

  getStationName(stationId: string): string {
    return CARDS[stationId]?.th ?? stationId;
  }

  getStationSpriteUrl(stationId: string): string {
    return getStationSprite(stationId);
  }

  getOutputIcon(cardId: string): string {
    return CARDS[cardId]?.icon ?? '🌱';
  }

  getOutputName(cardId: string): string {
    return CARDS[cardId]?.th ?? cardId;
  }

  getRequiredToolName(stationId: string): string {
    const reqTool = CARDS[stationId]?.reqTool;
    return reqTool ? (CARDS[reqTool]?.th ?? reqTool) : '';
  }

  hasRequiredTool(stationId: string): boolean {
    const reqTool = CARDS[stationId]?.reqTool;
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
