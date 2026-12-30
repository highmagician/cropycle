import { NgClass } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { GAME_ASSETS } from '../../../../core/constants/game-assets.constants';
import {
  ActiveSeasonalMissionState,
  FestivalDefinition,
  SceneId,
  SeasonDefinition,
} from '../../../../core/models/game-save.models';
import { GameIconComponent } from '../../../../shared/components/game-icon/game-icon.component';

@Component({
  selector: 'app-hud-overlay',
  standalone: true,
  imports: [NgClass, GameIconComponent],
  templateUrl: './hud-overlay.component.html',
  styleUrl: './hud-overlay.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HudOverlayComponent {
  readonly playerAvatarSrc = GAME_ASSETS.SPRITES.characters.player;

  readonly year = input.required<number>();
  readonly week = input.required<number>();
  readonly season = input.required<SeasonDefinition>();
  readonly goldCount = input<number>(0);
  readonly missionCurrentValue = input.required<number>();
  readonly seasonalMission = input<ActiveSeasonalMissionState | null>(null);
  readonly activeFestival = input<FestivalDefinition | null>(null);
  readonly activeScene = input.required<SceneId>();
  readonly usedManDays = input<number>(0);
  readonly maxManDays = input<number>(7);

  readonly settingsClick = output<void>();
  readonly missionClick = output<void>();
  readonly sceneToggle = output<SceneId>();

  readonly isMissionReady = computed(() => {
    const m = this.seasonalMission();
    return Boolean(m && m.status === 'active' && this.missionCurrentValue() >= m.targetAssets);
  });

  readonly sceneHint = computed(() =>
    this.activeScene() === 'farm'
      ? 'แตะแปลงว่างเพื่อลงปลูก/ผลิต หรือขุดแปลงใหม่'
      : 'แตะที่ป้าสมศรีหรือชาวบ้านเพื่อพูดคุย / แลกเปลี่ยน',
  );

  onSelectScene(scene: SceneId): void {
    if (this.activeScene() !== scene) {
      this.sceneToggle.emit(scene);
    }
  }
}
