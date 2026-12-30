import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, effect, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  getItemSprite,
  getStationSprite,
} from '../../../../game-web/src/app/core/constants/game-assets.constants';
import type { GameContentBundle } from '../../../../game-web/src/app/core/content/game-content.api';
import {
  getRecipeOutputs,
  getRecipeReqAttributes,
  type CardDefinition,
  type RecipeDefinition,
  type SeasonId,
} from '../../../../game-web/src/app/core/models/game-save.models';

export type ItemTreeMode = 'bottom-up' | 'top-down';

export interface ItemTreeSideItem {
  cardId: string;
  qty: number;
}

export interface ItemTreeRecipeBranch {
  recipe: RecipeDefinition;
  anchorQty: number;
  /**
   * 1-level reverse sub-branch:
   * - bottom-up: co-ingredients needed alongside the anchor item
   * - top-down: co-outputs (byproducts) produced alongside the anchor item
   */
  sideItems: ItemTreeSideItem[];
  nextNodes: ItemTreeNode[];
}

export interface ItemTreeNode {
  cardId: string;
  qty?: number;
  isLoop: boolean;
  branches: ItemTreeRecipeBranch[];
}

const SEASON_TH: Record<SeasonId, string> = {
  summer: 'ร้อน',
  autumn: 'ใบไม้ร่วง',
  winter: 'หนาว',
  spring: 'ใบไม้ผลิ',
};

const MAX_TREE_DEPTH = 12;

@Component({
  selector: 'app-item-tree',
  standalone: true,
  imports: [FormsModule, NgTemplateOutlet],
  templateUrl: './item-tree.component.html',
  styleUrl: './item-tree.component.scss',
})
export class ItemTreeComponent {
  readonly bundle = input.required<GameContentBundle>();

  readonly mode = signal<ItemTreeMode>('bottom-up');
  readonly selectedCardId = signal<string>('');
  readonly itemSearch = signal<string>('');

  readonly selectableItems = computed(() => {
    const cards = Object.values(this.bundle().cards ?? {}).filter(
      (c) => c.type === 'good' || c.type === 'currency',
    );
    const q = this.itemSearch().trim().toLowerCase();
    return cards
      .filter((c) => !q || [c.id, c.th, c.name].some((s) => (s ?? '').toLowerCase().includes(q)))
      .sort((a, b) => a.tier - b.tier || a.th.localeCompare(b.th, 'th'));
  });

  /** Quick-pick items that actually have chains in the active mode */
  readonly suggestedItems = computed(() => {
    const recipes = this.bundle().recipes ?? [];
    const cards = this.bundle().cards ?? {};
    const ids = new Set<string>();
    if (this.mode() === 'bottom-up') {
      for (const r of recipes) {
        for (const inp of r.inputs ?? []) ids.add(inp.cardId);
      }
    } else {
      for (const r of recipes) {
        for (const out of getRecipeOutputs(r)) ids.add(out.cardId);
      }
    }
    return [...ids]
      .map((id) => cards[id])
      .filter((c): c is CardDefinition => Boolean(c))
      .sort((a, b) =>
        this.mode() === 'bottom-up'
          ? a.tier - b.tier || a.th.localeCompare(b.th, 'th')
          : b.tier - a.tier || a.th.localeCompare(b.th, 'th'),
      );
  });

  readonly rootTree = computed<ItemTreeNode | null>(() => {
    const cardId = this.selectedCardId();
    if (!cardId || !this.bundle().cards?.[cardId]) return null;
    return this.buildNode(cardId, undefined, new Set<string>(), 0);
  });

  constructor() {
    effect(() => {
      const b = this.bundle();
      const current = this.selectedCardId();
      if (current && b.cards?.[current]) return;
      const suggested = this.suggestedItems();
      const preferred =
        this.mode() === 'bottom-up'
          ? (b.cards?.['wheat_seed']?.id ?? suggested[0]?.id ?? '')
          : (b.cards?.['winter_scarf']?.id ?? suggested[0]?.id ?? '');
      if (preferred) {
        this.selectedCardId.set(preferred);
      }
    });
  }

  setMode(nextMode: ItemTreeMode): void {
    if (this.mode() === nextMode) return;
    this.mode.set(nextMode);
    // Keep current item if it has branches in the new mode; otherwise pick a good default
    const cur = this.selectedCardId();
    const recipes = this.bundle().recipes ?? [];
    const hasChain =
      nextMode === 'bottom-up'
        ? recipes.some((r) => r.inputs.some((i) => i.cardId === cur))
        : recipes.some((r) => getRecipeOutputs(r).some((o) => o.cardId === cur));
    if (!hasChain) {
      const suggested = this.suggestedItems();
      const preferred =
        nextMode === 'bottom-up'
          ? (this.bundle().cards?.['wheat_seed']?.id ?? suggested[0]?.id ?? cur)
          : (this.bundle().cards?.['winter_scarf']?.id ?? suggested[0]?.id ?? cur);
      if (preferred) this.selectedCardId.set(preferred);
    }
  }

  focusItem(cardId: string): void {
    if (!this.bundle().cards?.[cardId]) return;
    this.selectedCardId.set(cardId);
  }

  // =========================================================================
  // Tree Construction
  // =========================================================================

  private buildNode(
    cardId: string,
    qty: number | undefined,
    ancestors: Set<string>,
    depth: number,
  ): ItemTreeNode {
    if (ancestors.has(cardId) || depth >= MAX_TREE_DEPTH) {
      return { cardId, qty, isLoop: ancestors.has(cardId), branches: [] };
    }

    const nextAncestors = new Set(ancestors);
    nextAncestors.add(cardId);
    const recipes = this.bundle().recipes ?? [];

    if (this.mode() === 'bottom-up') {
      const matching = recipes.filter((r) => r.inputs.some((inp) => inp.cardId === cardId));
      const branches: ItemTreeRecipeBranch[] = matching.map((recipe) => {
        const anchorInput = recipe.inputs.find((inp) => inp.cardId === cardId);
        const sideItems = recipe.inputs
          .filter((inp) => inp.cardId !== cardId)
          .map((inp) => ({ cardId: inp.cardId, qty: inp.qty }));
        const outputs = getRecipeOutputs(recipe);
        const nextNodes = outputs.map((out) =>
          this.buildNode(out.cardId, out.qty, nextAncestors, depth + 1),
        );
        return {
          recipe,
          anchorQty: anchorInput?.qty ?? 1,
          sideItems,
          nextNodes,
        };
      });
      return { cardId, qty, isLoop: false, branches };
    }

    // top-down
    const matching = recipes.filter((r) =>
      getRecipeOutputs(r).some((out) => out.cardId === cardId),
    );
    const branches: ItemTreeRecipeBranch[] = matching.map((recipe) => {
      const outputs = getRecipeOutputs(recipe);
      const anchorOutput = outputs.find((out) => out.cardId === cardId);
      const sideItems = outputs
        .filter((out) => out.cardId !== cardId)
        .map((out) => ({ cardId: out.cardId, qty: out.qty }));
      const nextNodes = recipe.inputs.map((inp) =>
        this.buildNode(inp.cardId, inp.qty, nextAncestors, depth + 1),
      );
      return {
        recipe,
        anchorQty: anchorOutput?.qty ?? 1,
        sideItems,
        nextNodes,
      };
    });
    return { cardId, qty, isLoop: false, branches };
  }

  // =========================================================================
  // Display Helpers
  // =========================================================================

  card(id: string): CardDefinition | undefined {
    return this.bundle().cards?.[id];
  }

  cardName(id: string): string {
    return this.bundle().cards?.[id]?.th ?? id;
  }

  itemSpriteSrc(cardId: string): string {
    return getItemSprite(cardId) ?? `/assets/sprites/items/${cardId}.webp`;
  }

  stationSpriteSrc(stationId: string): string {
    return getStationSprite(stationId) || `/assets/sprites/items/${stationId}.webp`;
  }

  reqAttributes(recipe: RecipeDefinition): string[] {
    return getRecipeReqAttributes(recipe);
  }

  attrLabel(attrId: string): string {
    const b = this.bundle();
    const attr = b.attributes?.[attrId];
    if (attr) return `${attr.icon} ${attr.th}`;
    const c = b.cards?.[attrId];
    if (c) return `${c.icon} ${c.th}`;
    const perk = (b.questPerks ?? []).find((p) => p.id === attrId);
    if (perk) return `${perk.icon} ${perk.label}`;
    const meta = (b.metaUpgrades ?? []).find((m) => m.id === attrId);
    if (meta) return `${meta.icon} ${meta.th}`;
    const favorMatch = /^favor:([a-z_]+)>=(\d+)$/.exec(attrId);
    if (favorMatch) {
      const npcName = b.npcs?.[favorMatch[1] as keyof typeof b.npcs]?.name ?? favorMatch[1];
      return `❤️ ${npcName} ≥ ${favorMatch[2]}`;
    }
    return attrId;
  }

  shopHint(cardId: string): string {
    const c = this.bundle().cards?.[cardId];
    if (!c) return '';
    const seasons = c.shopSeasons ?? [];
    const sText =
      seasons.length === 4
        ? 'ทุกฤดู'
        : seasons.map((s) => SEASON_TH[s] ?? s).join(', ');
    if (sText && c.shopUnlockAttribute) return `🛒 ${sText} / 🔓`;
    if (sText) return `🛒 ${sText}`;
    if (c.shopUnlockAttribute) return `🛒 🔓 ${this.attrLabel(c.shopUnlockAttribute)}`;
    return '';
  }
}
