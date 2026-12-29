import { NgClass } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { NpcId } from '../../../../core/models/game-save.models';
import { GameStateService } from '../../../../core/services/game-state.service';
import { GameIconComponent } from '../../../../shared/components/game-icon/game-icon.component';

@Component({
  selector: 'app-mission-info-modal',
  standalone: true,
  imports: [NgClass, GameIconComponent],
  templateUrl: './mission-info-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MissionInfoModalComponent {
  readonly store = inject(GameStateService);

  readonly open = input<boolean>(false);
  readonly closeClick = output<void>();

  readonly progressPct = computed(() => {
    const m = this.store.seasonalMission();
    if (!m || m.targetAssets <= 0) return 0;
    return Math.min(100, Math.round((this.store.seasonalMissionCurrentValue() / m.targetAssets) * 100));
  });

  getNpc(npcId: NpcId) {
    return this.store.content.npcs()[npcId]!;
  }
}
