import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { getItemSprite, resolveGameIconSrc } from '../../../../core/constants/game-assets.constants';
import {
  NpcId,
  PlotSlot,
  RecipeDefinition,
  getRecipeOutputs,
  getRecipeReqAttributes,
} from '../../../../core/models/game-save.models';
import { GameStateService } from '../../../../core/services/game-state.service';
import { GameIconComponent } from '../../../../shared/components/game-icon/game-icon.component';

const SEASON_LABELS: Record<string, string> = {
  spring: 'ใบไม้ผลิ',
  summer: 'ฤดูร้อน',
  autumn: 'ใบไม้ร่วง',
  winter: 'ฤดูหนาว',
};

export interface RecipeOutputRow {
  cardId: string;
  name: string;
  icon: string;
  spriteUrl: string | null;
  qty: number;
  sellValue: number;
}

export interface RecipeInputRow {
  cardId: string;
  name: string;
  icon: string;
  spriteUrl: string | null;
  requiredQty: number;
  ownedQty: number;
  sufficient: boolean;
}

export interface RecipeAttributeRow {
  id: string;
  name: string;
  icon: string;
  satisfied: boolean;
}

@Component({
  selector: 'app-recipe-detail-modal',
  standalone: true,
  imports: [GameIconComponent],
  templateUrl: './recipe-detail-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RecipeDetailModalComponent {
  readonly store = inject(GameStateService);

  readonly recipe = input<RecipeDefinition | null>(null);
  /** Provided only when opened from a farm plot/station; null means read-only recipe view. */
  readonly plot = input<PlotSlot | null>(null);
  readonly remainingManDays = input<number>(0);

  readonly closeClick = output<void>();
  readonly startClick = output<RecipeDefinition>();

  readonly detail = computed(() => {
    const rec = this.recipe();
    if (!rec) return null;

    const plot = this.plot();
    const state = this.store.state();
    const cards = this.store.content.cards();
    const season = state?.season ?? 'summer';
    const ownedTools = state?.tools ?? [];
    const unlockedUpgrades = state?.flags.oneTimeQuests.unlockedUpgrades ?? [];
    const npcFavor = state?.flags.npcFavor;
    const completedMissionIds = [
      ...(state?.flags.oneTimeQuests.completedSeasonalMissionIds ?? []),
      ...(state?.flags.oneTimeQuests.completedShortQuestIds ?? []),
    ];

    const isCropRecipe =
      plot !== null
        ? plot.kind === 'crop'
        : rec.stations.includes('farm_plot') || rec.stations.includes('greenhouse');

    const stationId = plot?.stationId ?? rec.stations[0] ?? '';
    const stationDef = cards[stationId];

    // Effective turns calculation matching LocalGameEngineService.evaluateRecipe
    let turns = rec.turns;
    const isOffSeason =
      isCropRecipe &&
      Boolean(rec.favSeasons?.length) &&
      !rec.favSeasons!.includes(season);

    if (plot !== null) {
      if (isOffSeason && plot.stationId !== 'greenhouse') {
        turns = turns * 2;
      }
      if (plot.stationId === 'greenhouse') {
        turns = Math.max(1, turns - 1);
      }
      if (isCropRecipe && unlockedUpgrades.includes('quick_hoe')) {
        turns = Math.max(1, turns - 1);
      }
      if (rec.favSeasons?.includes(season) && (season === 'spring' || season === 'summer')) {
        turns = Math.max(1, turns - 1);
      }
    }

    let bonusQty = 0;
    if (plot !== null && isCropRecipe) {
      if (ownedTools.includes('soil_lore')) bonusQty += 1;
      if (season === 'autumn' && rec.favSeasons?.includes('autumn')) bonusQty += 1;
    }

    const outputs: RecipeOutputRow[] = getRecipeOutputs(rec).map((out, idx) => {
      const card = cards[out.cardId];
      return {
        cardId: out.cardId,
        name: card?.th ?? out.cardId,
        icon: card?.icon ?? '📦',
        spriteUrl: this.getSpriteUrl(out.cardId, card?.icon),
        qty: idx === 0 ? out.qty + bonusQty : out.qty,
        sellValue: card?.sellValue ?? 0,
      };
    });

    const inputs: RecipeInputRow[] = rec.inputs.map((inp) => {
      const card = cards[inp.cardId];
      const ownedQty = this.store.countInInventory(inp.cardId);
      return {
        cardId: inp.cardId,
        name: card?.th ?? inp.cardId,
        icon: card?.icon ?? '📦',
        spriteUrl: this.getSpriteUrl(inp.cardId, card?.icon),
        requiredQty: inp.qty,
        ownedQty,
        sufficient: ownedQty >= inp.qty,
      };
    });

    const reqAttributes: RecipeAttributeRow[] = getRecipeReqAttributes(rec).map((attrId) => {
      const display = this.store.content.getAttributeDisplay(attrId);
      return {
        id: attrId,
        name: display.th,
        icon: display.icon,
        satisfied: this.hasAttribute(attrId, ownedTools, unlockedUpgrades, npcFavor, completedMissionIds),
      };
    });

    const hasAllInputs = inputs.every((inp) => inp.sufficient);
    const hasAllAttributes = reqAttributes.every((attr) => attr.satisfied);
    const isWinterBlocked =
      plot !== null &&
      season === 'winter' &&
      plot.stationId === 'farm_plot' &&
      !rec.winterHardy &&
      !unlockedUpgrades.includes('winter_glass');
    const hasManDay = this.remainingManDays() > 0;
    const isPlotBusy = Boolean(plot?.job);

    const canStart =
      plot !== null &&
      !isPlotBusy &&
      hasManDay &&
      hasAllInputs &&
      hasAllAttributes &&
      !isWinterBlocked;

    let disabledReason: string | null = null;
    if (plot !== null && !canStart) {
      if (isPlotBusy) {
        disabledReason = 'แปลง/สถานีนี้กำลังทำงานอยู่';
      } else if (!hasManDay) {
        disabledReason = 'Man Day สัปดาห์นี้เต็มแล้ว';
      } else if (isWinterBlocked) {
        disabledReason = 'ฤดูหนาวไม่สามารถปลูกพืชนี้กลางแจ้งได้';
      } else if (!hasAllAttributes) {
        disabledReason = 'ยังขาดทักษะหรือเงื่อนไขที่จำเป็น';
      } else if (!hasAllInputs) {
        disabledReason = 'วัตถุดิบไม่เพียงพอ';
      }
    }

    const seasonsLabel = (rec.favSeasons ?? [])
      .map((s) => SEASON_LABELS[s] ?? s)
      .join(' · ');

    return {
      recipe: rec,
      plot,
      isCropRecipe,
      stationName: stationDef?.th ?? (isCropRecipe ? 'แปลงปลูก' : 'สถานีผลิต'),
      turns,
      baseTurns: rec.turns,
      isOffSeason: plot !== null && isOffSeason && plot.stationId !== 'greenhouse',
      seasonsLabel,
      outputs,
      inputs,
      reqAttributes,
      hasAllInputs,
      canStart,
      disabledReason,
      actionLabel: isCropRecipe ? 'สั่งปลูก (1 MD)' : 'สั่งผลิต (1 MD)',
    };
  });

  onStart(): void {
    const info = this.detail();
    if (!info || !info.canStart) return;
    this.startClick.emit(info.recipe);
  }

  private getSpriteUrl(cardId: string, fallbackIcon?: string): string | null {
    return getItemSprite(cardId) ?? resolveGameIconSrc(cardId) ?? resolveGameIconSrc(fallbackIcon);
  }

  private hasAttribute(
    attrKey: string,
    ownedTools: string[],
    unlockedUpgrades: string[],
    npcFavor?: Partial<Record<Exclude<NpcId, 'grandpa'>, number>>,
    completedMissionIds?: string[],
  ): boolean {
    const key = attrKey.trim();
    if (!key) return true;

    const favorMatch = /^favor:([a-z_]+)>=(\d+)$/.exec(key);
    if (favorMatch) {
      const npcId = favorMatch[1] as Exclude<NpcId, 'grandpa'>;
      const required = Number(favorMatch[2]);
      return (npcFavor?.[npcId] ?? 0) >= required;
    }

    if (key.startsWith('mission:')) {
      const missionId = key.slice('mission:'.length);
      return completedMissionIds?.includes(missionId) ?? false;
    }

    return ownedTools.includes(key) || unlockedUpgrades.includes(key);
  }
}
