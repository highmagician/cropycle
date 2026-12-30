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
    const rawCard = this.store.content.cards()[id];
    const attr = !rawCard ? this.store.content.attributes()[id] : undefined;
    if (!rawCard && !attr) return null;

    const card = rawCard ?? {
      id: attr!.id,
      type: 'tool' as const,
      tier: 1 as const,
      name: attr!.name,
      th: attr!.th,
      icon: attr!.icon,
      sellValue: 0,
      buyValue: 0,
      assetValue: attr!.assetValue ?? 0,
      desc: attr!.desc,
    };

    const recipes = this.store.content.recipes();
    const growRecipe =
      card.subtype === 'seed'
        ? recipes.find(
            (r) =>
              (r.stations.includes('farm_plot') || r.stations.includes('greenhouse')) &&
              r.inputs.some((inp) => inp.cardId === card.id),
          ) ??
          recipes.find((r) => r.inputs.some((inp) => inp.cardId === card.id)) ??
          null
        : null;
    const craftRecipe =
      recipes.find((r) => getRecipeOutputs(r).some((o) => o.cardId === card.id)) ?? null;

    const seasonList =
      (growRecipe?.favSeasons?.length ? growRecipe.favSeasons : null) ??
      (craftRecipe?.favSeasons?.length ? craftRecipe.favSeasons : null) ??
      card.seasons ??
      [];
    const seasonsLabel = seasonList.map((s) => SEASON_LABELS[s] ?? s).join(' · ');

    const currentSeason = this.store.state()?.season;
    let currentSeasonGrowTurns: number | null = null;
    if (growRecipe && currentSeason) {
      let turns = growRecipe.turns;
      const isOffSeason =
        Boolean(growRecipe.favSeasons?.length) && !growRecipe.favSeasons!.includes(currentSeason);
      if (isOffSeason) {
        turns = turns * 2;
      }
      if (this.store.state()?.flags.oneTimeQuests.unlockedUpgrades.includes('quick_hoe')) {
        turns = Math.max(1, turns - 1);
      }
      if (
        growRecipe.favSeasons?.includes(currentSeason) &&
        (currentSeason === 'spring' || currentSeason === 'summer')
      ) {
        turns = Math.max(1, turns - 1);
      }
      currentSeasonGrowTurns = turns;
    }

    const typeLabel = attr
      ? attr.category === 'skill'
        ? 'ทักษะ (Attribute)'
        : attr.category === 'lore'
          ? 'ความรู้ / เนื้อเรื่อง'
          : attr.category === 'key_item'
            ? 'ของสำคัญตามเนื้อเรื่อง'
            : 'คุณสมบัติพิเศษ'
      : card.type === 'currency'
        ? 'สกุลเงิน'
        : card.type === 'station'
          ? 'พื้นที่ / เครื่องจักร'
          : card.type === 'tool'
            ? 'เครื่องมือ'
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
      currentSeasonGrowTurns,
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
