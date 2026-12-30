import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, input, output, signal, viewChild } from '@angular/core';
import { GAME_CONSTANTS } from '../../../../core/constants/game-data.constants';
import { GameIconComponent } from '../../../../shared/components/game-icon/game-icon.component';

@Component({
  selector: 'app-bottom-action-bar',
  standalone: true,
  imports: [GameIconComponent],
  templateUrl: './bottom-action-bar.component.html',
  styleUrl: './bottom-action-bar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:click)': 'onDocumentClick($event)',
  },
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

  readonly endTurnBtn = viewChild<ElementRef<HTMLButtonElement>>('endTurnBtn');

  readonly confirmingEndWeek = signal(false);
  readonly isFinalWeek = computed(() => this.week() >= GAME_CONSTANTS.MAX_WEEKS);
  readonly endWeekLabel = computed(() => {
    if (this.confirmingEndWeek()) {
      return 'ยืนยัน?';
    }
    return this.isFinalWeek() ? 'ขึ้นปีใหม่' : 'จบสัปดาห์';
  });

  constructor() {
    effect(() => {
      // Reset confirmation state whenever the week changes or an action starts
      this.week();
      if (this.isBusy()) {
        this.confirmingEndWeek.set(false);
        return;
      }
      this.confirmingEndWeek.set(false);
    });
  }

  onEndWeekTap(): void {
    if (this.isBusy()) {
      return;
    }
    if (!this.confirmingEndWeek()) {
      this.confirmingEndWeek.set(true);
      return;
    }
    this.confirmingEndWeek.set(false);
    this.endWeekClick.emit();
  }

  onBagClick(): void {
    this.confirmingEndWeek.set(false);
    this.bagClick.emit();
  }

  onQuestClick(): void {
    this.confirmingEndWeek.set(false);
    this.questClick.emit();
  }

  onForageClick(): void {
    this.confirmingEndWeek.set(false);
    this.forageClick.emit();
  }

  onDocumentClick(event: MouseEvent): void {
    if (!this.confirmingEndWeek()) {
      return;
    }
    const btnEl = this.endTurnBtn()?.nativeElement;
    if (btnEl && event.target instanceof Node && btnEl.contains(event.target)) {
      return;
    }
    this.confirmingEndWeek.set(false);
  }
}
