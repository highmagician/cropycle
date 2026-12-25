import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { GAME_ASSETS, getSceneBackground } from '../../../../core/constants/game-assets.constants';
import { NPCS } from '../../../../core/constants/game-data.constants';
import {
  FestivalDefinition,
  NpcId,
  SceneId,
  SeasonId,
} from '../../../../core/models/game-save.models';

@Component({
  selector: 'app-diorama-scene',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './diorama-scene.component.html',
  styleUrl: './diorama-scene.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DioramaSceneComponent {
  readonly scene = input.required<SceneId>();
  readonly season = input.required<SeasonId>();
  readonly visitors = input<Array<Exclude<NpcId, 'grandpa'>>>([]);
  readonly activeFestival = input<FestivalDefinition | null>(null);

  readonly npcSelect = output<NpcId>();
  readonly shopSelect = output<void>();

  readonly skyBgUrl = computed(() => GAME_ASSETS.BACKGROUNDS.sky[this.season()]);
  readonly sceneBgUrl = computed(() => getSceneBackground(this.scene(), this.season()));
  readonly playerChibi = GAME_ASSETS.SPRITES.characters.player;
  readonly grandpaChibi = GAME_ASSETS.SPRITES.characters.grandpa;
  readonly somsriChibi = GAME_ASSETS.SPRITES.characters.somsri;

  getNpcChibi(npcId: NpcId): string {
    return GAME_ASSETS.SPRITES.characters[npcId] ?? GAME_ASSETS.SPRITES.characters.player;
  }

  getNpcName(npcId: NpcId): string {
    return NPCS[npcId]?.name ?? npcId;
  }
}
