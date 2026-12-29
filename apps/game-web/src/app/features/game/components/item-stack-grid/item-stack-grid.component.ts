import { NgClass } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, input, output, signal } from '@angular/core';
import { getItemSprite, resolveGameIconSrc } from '../../../../core/constants/game-assets.constants';

export interface ItemGridTile {
  key: string;
  cardId: string;
  icon: string;
  name: string;
  maxQty: number;
  selectedQty: number;
  /** Total quantity owned in bag; when set, renders as "selected/owned" (stepper) or "มี ×N" (action) */
  ownedCount?: number | null;
  /** Sell/buy/count/duration label rendered at top-right (e.g. "4G", "⏳ 2w") */
  priceText: string;
  /** Visual distinction between sell price (bag) vs buy price (shop) vs quest unit */
  priceKind: 'sell' | 'buy' | 'quest';
  tone?: 'amber' | 'emerald';
  /** Optional action button label when grid is in 'action' mode (e.g. "ลงปลูก", "ผลิต") */
  actionLabel?: string;
  /** Optional confirmation button label on second tap when confirmTwoStep is enabled */
  confirmLabel?: string;
  /** Optional tutorial spotlight selector attribute (data-modal-recipe) */
  dataModalRecipe?: string;
}

@Component({
  selector: 'app-item-stack-grid',
  standalone: true,
  imports: [NgClass],
  templateUrl: './item-stack-grid.component.html',
  styleUrl: './item-stack-grid.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ItemStackGridComponent {
  readonly items = input.required<ItemGridTile[]>();
  readonly emptyText = input<string>('ยังไม่มีไอเทมที่เลือกได้ในกระเป๋า');
  readonly layout = input<'grid' | 'shop-responsive'>('grid');
  readonly mode = input<'stepper' | 'action' | 'view'>('stepper');
  readonly confirmTwoStep = input<boolean>(false);

  readonly adjust = output<{ key: string; delta: number }>();
  readonly tileSelect = output<ItemGridTile>();
  readonly infoClick = output<string>();

  readonly pendingConfirmKey = signal<string | null>(null);

  constructor() {
    effect(() => {
      const keys = new Set(this.items().map((i) => i.key));
      const pending = this.pendingConfirmKey();
      if (pending && !keys.has(pending)) {
        this.pendingConfirmKey.set(null);
      }
    });
  }

  getSpriteUrl(cardId: string, fallbackIcon?: string): string | null {
    return getItemSprite(cardId) ?? resolveGameIconSrc(cardId) ?? resolveGameIconSrc(fallbackIcon);
  }

  onTileClick(tile: ItemGridTile): void {
    if (this.mode() === 'view') {
      this.infoClick.emit(tile.cardId);
      return;
    }
    if (this.mode() === 'action') {
      if (this.confirmTwoStep()) {
        if (this.pendingConfirmKey() !== tile.key) {
          this.pendingConfirmKey.set(tile.key);
          return;
        }
        this.pendingConfirmKey.set(null);
      }
      this.tileSelect.emit(tile);
      return;
    }
    if (tile.selectedQty >= tile.maxQty) return;
    this.adjust.emit({ key: tile.key, delta: 1 });
  }

  onStepClick(event: Event, tile: ItemGridTile, delta: number): void {
    event.stopPropagation();
    if (delta < 0 && tile.selectedQty <= 0) return;
    if (delta > 0 && tile.selectedQty >= tile.maxQty) return;
    this.adjust.emit({ key: tile.key, delta });
  }

  onInfoClick(event: Event, tile: ItemGridTile): void {
    event.stopPropagation();
    this.infoClick.emit(tile.cardId);
  }
}
