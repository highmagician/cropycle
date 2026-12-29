import { NgClass } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { GameIconComponent } from '../../../../shared/components/game-icon/game-icon.component';

export interface NpcDialogBadge {
  label: string;
  tone: 'amber' | 'dark';
}

export interface NpcDialogConfig {
  speakerName: string;
  /** Scene backdrop image (character-free) */
  backgroundSrc: string;
  /** Transparent NPC bust sprite composited over backgroundSrc (omit for scene-only narration) */
  characterSrc?: string | null;
  dialogue: string;
  title: string;
  eyebrow?: string;
  hearts?: number | null;
  badges?: NpcDialogBadge[];
  /** Show a top-left Close button on the banner */
  showClose?: boolean;
  /** Optional top-left Back button label (takes precedence over Close when set, e.g. 'กลับ') */
  backLabel?: string;
  accentBorder?: 'default' | 'gold';
  zIndex?: number;
  backdropDismiss?: boolean;
}

@Component({
  selector: 'app-npc-dialog-modal',
  standalone: true,
  imports: [NgClass, GameIconComponent],
  templateUrl: './npc-dialog-modal.component.html',
  styleUrl: './npc-dialog-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NpcDialogModalComponent {
  readonly config = input.required<NpcDialogConfig>();

  readonly closeClick = output<void>();
  readonly backClick = output<void>();
  readonly backdropClick = output<void>();

  readonly heartIndices = [1, 2, 3, 4, 5];

  get filledHearts(): string {
    const h = this.config().hearts ?? 0;
    return '❤️'.repeat(Math.max(0, Math.min(5, h)));
  }

  get emptyHearts(): string {
    const h = this.config().hearts ?? 0;
    return '🤍'.repeat(Math.max(0, 5 - Math.max(0, Math.min(5, h))));
  }

  onBackdropClick(): void {
    if (this.config().backdropDismiss) {
      this.backdropClick.emit();
    }
  }

  onTopLeftAction(): void {
    if (this.config().backLabel) {
      this.backClick.emit();
    } else {
      this.closeClick.emit();
    }
  }
}
