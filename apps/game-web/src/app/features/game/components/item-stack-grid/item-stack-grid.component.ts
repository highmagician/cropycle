import { NgClass } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

export interface ItemGridTile {
  key: string;
  cardId: string;
  icon: string;
  name: string;
  maxQty: number;
  selectedQty: number;
  /** Total quantity owned in bag; when set, renders as "selected/owned" (e.g. 1/2) */
  ownedCount?: number | null;
  /** Sell or buy price label rendered at top-right (e.g. "4G") */
  priceText: string;
  /** Visual distinction between sell price (bag) vs buy price (shop) vs quest unit */
  priceKind: 'sell' | 'buy' | 'quest';
  tone?: 'amber' | 'emerald';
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

  readonly adjust = output<{ key: string; delta: number }>();
  readonly infoClick = output<string>();

  onTileClick(tile: ItemGridTile): void {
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
