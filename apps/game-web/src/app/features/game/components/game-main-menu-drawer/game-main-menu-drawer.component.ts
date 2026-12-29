import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { GameStateService } from '../../../../core/services/game-state.service';

@Component({
  selector: 'app-game-main-menu-drawer',
  standalone: true,
  imports: [],
  templateUrl: './game-main-menu-drawer.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GameMainMenuDrawerComponent {
  readonly store = inject(GameStateService);

  readonly notice = input<string | null>(null);

  readonly signInGoogle = output<void>();
  readonly signOutGoogle = output<void>();
  readonly syncNow = output<void>();
  readonly restartTutorial = output<void>();
  readonly resetProgress = output<void>();
  readonly returnHome = output<void>();
}
