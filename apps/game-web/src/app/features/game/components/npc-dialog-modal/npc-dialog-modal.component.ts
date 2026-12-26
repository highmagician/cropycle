import { NgClass } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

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
  portraitSrc: string;
  dialogue: string;
  title: string;
  eyebrow?: string;
  subtitle?: string;
  hearts?: number | null;
  badges?: NpcDialogBadge[];
  showClose?: boolean;
  accentBorder?: 'default' | 'gold';
  zIndex?: number;
  backdropDismiss?: boolean;
}

@Component({
  selector: 'app-npc-dialog-modal',
  standalone: true,
  imports: [NgClass],
  templateUrl: './npc-dialog-modal.component.html',
  styleUrl: './npc-dialog-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NpcDialogModalComponent {
  readonly config = input.required<NpcDialogConfig>();

  readonly closeClick = output<void>();
  readonly backdropClick = output<void>();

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

  onCloseClick(): void {
    this.closeClick.emit();
  }
}
