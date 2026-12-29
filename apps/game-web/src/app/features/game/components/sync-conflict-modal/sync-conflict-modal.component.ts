import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { GameStateService } from '../../../../core/services/game-state.service';

@Component({
  selector: 'app-sync-conflict-modal',
  standalone: true,
  templateUrl: './sync-conflict-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SyncConflictModalComponent {
  readonly store = inject(GameStateService);
  readonly isResolving = signal(false);

  private readonly dateFormatter = new Intl.DateTimeFormat('th-TH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  formatUpdatedAt(ms: number): string {
    if (!ms || !Number.isFinite(ms)) return 'ไม่ระบุเวลา';
    return this.dateFormatter.format(new Date(ms));
  }

  async choose(choice: 'local' | 'remote'): Promise<void> {
    if (this.isResolving()) return;
    this.isResolving.set(true);
    try {
      await this.store.cloudSync.resolveConflict(choice);
    } finally {
      this.isResolving.set(false);
    }
  }
}
