import { NgClass } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { GAME_ASSETS } from '../../../../core/constants/game-assets.constants';
import {
  ActiveSeasonalMissionState,
  AssetBreakdown,
  FestivalDefinition,
  SceneId,
  SeasonDefinition,
} from '../../../../core/models/game-save.models';

@Component({
  selector: 'app-hud-overlay',
  standalone: true,
  imports: [NgClass],
  templateUrl: './hud-overlay.component.html',
  styleUrl: './hud-overlay.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HudOverlayComponent {
  readonly playerAvatarSrc = GAME_ASSETS.SPRITES.characters.player;

  readonly year = input.required<number>();
  readonly week = input.required<number>();
  readonly season = input.required<SeasonDefinition>();
  readonly weeksUntilNextSeason = input.required<number>();
  readonly weeksUntilYearEnd = input.required<number>();
  readonly goldCount = input.required<number>();
  readonly bagCount = input.required<number>();
  readonly assets = input.required<AssetBreakdown>();
  readonly debtTarget = input.required<number>();
  readonly missionCurrentValue = input.required<number>();
  readonly missionUnit = input<string>('G');
  readonly seasonalMission = input<ActiveSeasonalMissionState | null>(null);
  readonly activeFestival = input<FestivalDefinition | null>(null);
  readonly activeScene = input.required<SceneId>();

  readonly settingsClick = output<void>();
  readonly journalClick = output<void>();
  readonly missionClick = output<void>();
  readonly sceneToggle = output<SceneId>();

  readonly nextScene = computed<SceneId>(() =>
    this.activeScene() === 'farm' ? 'village' : 'farm',
  );

  readonly nextSceneLabel = computed(() => {
    if (this.activeScene() === 'village') return 'กลับที่นา';
    return this.activeFestival() ? '🎉 เทศกาล!' : 'หมู่บ้าน';
  });

  readonly nextSceneIcon = computed(() => {
    if (this.activeScene() === 'village') return '🏡';
    return this.activeFestival()?.icon ?? '🏘️';
  });

  readonly isMissionReady = computed(() => {
    const m = this.seasonalMission();
    return Boolean(m && m.status === 'active' && this.missionCurrentValue() >= m.targetAssets);
  });

  readonly countdownText = computed(() => {
    const fest = this.activeFestival();
    if (fest) return `🎉 ${fest.name}!`;
    return `เปลี่ยนฤดู: อีก ${this.weeksUntilNextSeason()}w`;
  });

  onToggleScene(): void {
    this.sceneToggle.emit(this.nextScene());
  }
}
