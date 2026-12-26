import { NgClass } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

export interface ItemGridTile {
  key: string;
  icon: string;
  name: string;
  maxQty: number;
  selectedQty: number;
  badgeText: string;
  stockLabel?: string;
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

  readonly adjust = output<{ key: string; delta: number }>();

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
}
