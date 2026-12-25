import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { GAME_ASSETS } from '../../../../core/constants/game-assets.constants';
import { BroadcastMessage, NpcId } from '../../../../core/models/game-save.models';

@Component({
  selector: 'app-chat-bubble',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './chat-bubble.component.html',
  styleUrl: './chat-bubble.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatBubbleComponent {
  readonly broadcasts = input.required<BroadcastMessage[]>();
  readonly speakerClick = output<NpcId>();

  getPortrait(speakerId: NpcId): string {
    return GAME_ASSETS.SPRITES.portraits[speakerId] ?? GAME_ASSETS.SPRITES.portraits.grandpa;
  }
}
