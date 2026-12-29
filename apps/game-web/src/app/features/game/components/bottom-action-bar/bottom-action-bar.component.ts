import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { GAME_CONSTANTS } from '../../../../core/constants/game-data.constants';
import { GameIconComponent } from '../../../../shared/components/game-icon/game-icon.component';

@Component({
  selector: 'app-bottom-action-bar',
  standalone: true,
  imports: [GameIconComponent],
  templateUrl: './bottom-action-bar.component.html',
  styleUrl: './bottom-action-bar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BottomActionBarComponent {
  readonly bagCount = input.required<number>();
  readonly week = input.required<number>();
  readonly canForage = input.required<boolean>();
  readonly isBusy = input<boolean>(false);

  readonly bagClick = output<void>();
  readonly questClick = output<void>();
  readonly forageClick = output<void>();
  readonly endWeekClick = output<void>();

  readonly isFinalWeek = computed(() => this.week() >= GAME_CONSTANTS.MAX_WEEKS);
}
