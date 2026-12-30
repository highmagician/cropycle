import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { getItemSprite, resolveGameIconSrc } from '../../../../core/constants/game-assets.constants';
import {
  RecipeDefinition,
  RecipeOutput,
  getRecipeOutputs,
} from '../../../../core/models/game-save.models';
import { GameStateService } from '../../../../core/services/game-state.service';
import { GameIconComponent } from '../../../../shared/components/game-icon/game-icon.component';

const SEASON_LABELS: Record<string, string> = {
  spring: 'ใบไม้ผลิ',
  summer: 'ฤดูร้อน',
  autumn: 'ใบไม้ร่วง',
  winter: 'ฤดูหนาว',
};

@Component({
  selector: 'app-item-detail-modal',
  standalone: true,
  imports: [GameIconComponent],
  templateUrl: './item-detail-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ItemDetailModalComponent {
  readonly store = inject(GameStateService);

  readonly cardId = input<string | null>(null);
  readonly closeClick = output<void>();

  readonly cardInfo = computed(() => {
    const id = this.cardId();
    if (!id) return null;
    const card = this.store.content.cards()[id];
    if (!card) return null;

    const recipes = this.store.content.recipes();
    const growRecipe =
      card.subtype === 'seed'
        ? recipes.find((r) => r.inputs.some((inp) => inp.cardId === card.id)) ?? null
        : null;
    const craftRecipe =
      recipes.find((r) => getRecipeOutputs(r).some((o) => o.cardId === card.id)) ?? null;

    const seasonList = card.seasons ?? craftRecipe?.favSeasons ?? growRecipe?.favSeasons ?? [];
    const seasonsLabel = seasonList.map((s) => SEASON_LABELS[s] ?? s).join(' · ');

    const typeLabel =
      card.type === 'currency'
        ? 'สกุลเงิน'
        : card.type === 'station'
          ? 'พื้นที่ / เครื่องจักร'
          : card.type === 'tool'
            ? 'ทักษะ / อุปกรณ์'
            : card.subtype === 'seed'
              ? 'เมล็ดพันธุ์'
              : card.subtype === 'processed'
                ? 'สินค้าแปรรูป'
                : 'ผลผลิต';

    return {
      card,
      spriteUrl: getItemSprite(card.id) ?? resolveGameIconSrc(card.id) ?? resolveGameIconSrc(card.icon),
      typeLabel,
      buyPrice: card.buyValue > 0 ? this.store.getBuyValue(card.id) : 0,
      sellPrice: card.sellValue,
      ownedCount: this.store.countInInventory(card.id),
      growRecipe,
      craftRecipe,
      seasonsLabel,
    };
  });

  getCard(cardId: string) {
    return this.store.content.cards()[cardId];
  }

  getOutputs(recipe: RecipeDefinition): RecipeOutput[] {
    return getRecipeOutputs(recipe);
  }
}
