import { Component, computed, effect, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import dagre from '@dagrejs/dagre';
import {
  getItemSprite,
  getStationSprite,
} from '../../../../game-web/src/app/core/constants/game-assets.constants';
import type { GameContentBundle } from '../../../../game-web/src/app/core/content/game-content.types';
import {
  getRecipeOutputs,
  getRecipeReqAttributes,
  type CardDefinition,
  type RecipeDefinition,
  type SeasonId,
} from '../../../../game-web/src/app/core/models/game-save.models';

export interface TreeFocusTarget {
  kind: 'item' | 'recipe';
  id: string;
}

export interface LayoutItemNode {
  id: string;
  kind: 'item';
  cardId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  isFocus: boolean;
  isSide: boolean;
  isBase: boolean;
  isFinal: boolean;
}

export interface LayoutRecipeNode {
  id: string;
  kind: 'recipe';
  recipe: RecipeDefinition;
  x: number;
  y: number;
  width: number;
  height: number;
  isFocus: boolean;
}

export interface LayoutEdge {
  id: string;
  from: string;
  to: string;
  path: string;
  label: string;
  labelX: number;
  labelY: number;
  edgeKind: 'main' | 'side' | 'loop';
}

export interface DagreGraphLayout {
  width: number;
  height: number;
  items: LayoutItemNode[];
  recipes: LayoutRecipeNode[];
  edges: LayoutEdge[];
}

const SEASON_TH: Record<SeasonId, string> = {
  summer: 'ร้อน',
  autumn: 'ใบไม้ร่วง',
  winter: 'หนาว',
  spring: 'ใบไม้ผลิ',
};

const ITEM_W = 196;
const ITEM_H = 74;
const RECIPE_W = 216;
const RECIPE_H = 88;

@Component({
  selector: 'app-item-tree',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './item-tree.component.html',
  styleUrl: './item-tree.component.scss',
})
export class ItemTreeComponent {
  readonly bundle = input.required<GameContentBundle>();
  readonly initialFocus = input<TreeFocusTarget | null>(null);
  readonly editItem = output<string>();
  readonly editRecipe = output<string>();

  readonly focusKind = signal<'item' | 'recipe'>('item');
  readonly focusId = signal<string>('');
  readonly search = signal<string>('');
  readonly zoom = signal<number>(1);

  // Interactive detail popups
  readonly popupCardId = signal<string | null>(null);
  readonly popupRecipeId = signal<string | null>(null);

  readonly selectableItems = computed(() => {
    const cards = Object.values(this.bundle().cards ?? {}).filter(
      (c) => c.type === 'good' || c.type === 'currency',
    );
    const q = this.search().trim().toLowerCase();
    return cards
      .filter((c) => !q || [c.id, c.th, c.name].some((s) => (s ?? '').toLowerCase().includes(q)))
      .sort((a, b) => a.tier - b.tier || a.th.localeCompare(b.th, 'th'));
  });

  readonly selectableRecipes = computed(() => {
    const recipes = this.bundle().recipes ?? [];
    const cards = this.bundle().cards ?? {};
    const q = this.search().trim().toLowerCase();
    return recipes.filter((r) => {
      if (!q) return true;
      if (r.id.toLowerCase().includes(q)) return true;
      return getRecipeOutputs(r).some((o) => {
        const c = cards[o.cardId];
        return o.cardId.toLowerCase().includes(q) || (c?.th ?? '').toLowerCase().includes(q);
      });
    });
  });

  readonly quickItems = computed(() => {
    const recipes = this.bundle().recipes ?? [];
    const cards = this.bundle().cards ?? {};
    const ids = new Set<string>();
    for (const r of recipes) {
      for (const inp of r.inputs ?? []) ids.add(inp.cardId);
      for (const out of getRecipeOutputs(r)) ids.add(out.cardId);
    }
    return [...ids]
      .map((id) => cards[id])
      .filter((c): c is CardDefinition => Boolean(c))
      .sort((a, b) => a.tier - b.tier || a.th.localeCompare(b.th, 'th'));
  });

  readonly popupCard = computed(() => {
    const id = this.popupCardId();
    return id ? (this.bundle().cards?.[id] ?? null) : null;
  });

  readonly popupRecipe = computed(() => {
    const id = this.popupRecipeId();
    return id ? ((this.bundle().recipes ?? []).find((r) => r.id === id) ?? null) : null;
  });

  readonly graphLayout = computed<DagreGraphLayout | null>(() => {
    const b = this.bundle();
    const kind = this.focusKind();
    const id = this.focusId();
    if (!id) return null;
    if (kind === 'item' && !b.cards?.[id]) return null;
    if (kind === 'recipe' && !(b.recipes ?? []).some((r) => r.id === id)) return null;
    return this.buildUnifiedDagreLayout({ kind, id }, b.recipes ?? []);
  });

  constructor() {
    effect(() => {
      const target = this.initialFocus();
      if (target?.id) {
        this.focusKind.set(target.kind);
        this.focusId.set(target.id);
        this.closePopups();
      }
    });

    effect(() => {
      const b = this.bundle();
      if (this.focusId()) return;
      const preferred =
        b.cards?.['wheat']?.id ??
        b.cards?.['strawberry']?.id ??
        this.quickItems()[0]?.id ??
        '';
      if (preferred) {
        this.focusKind.set('item');
        this.focusId.set(preferred);
      }
    });
  }

  setFocusKind(kind: 'item' | 'recipe'): void {
    if (this.focusKind() === kind) return;
    this.focusKind.set(kind);
    this.search.set('');
    this.closePopups();
    if (kind === 'item') {
      const first = this.bundle().cards?.['wheat']?.id ?? this.selectableItems()[0]?.id ?? '';
      if (first) this.focusId.set(first);
    } else {
      const first = this.selectableRecipes()[0]?.id ?? '';
      if (first) this.focusId.set(first);
    }
  }

  focusItem(cardId: string): void {
    if (!this.bundle().cards?.[cardId]) return;
    this.focusKind.set('item');
    this.focusId.set(cardId);
    this.closePopups();
  }

  focusRecipe(recipeId: string): void {
    if (!(this.bundle().recipes ?? []).some((r) => r.id === recipeId)) return;
    this.focusKind.set('recipe');
    this.focusId.set(recipeId);
    this.closePopups();
  }

  onEditItemClick(event: Event, cardId: string): void {
    event.stopPropagation();
    this.closePopups();
    this.editItem.emit(cardId);
  }

  onEditRecipeClick(event: Event, recipeId: string): void {
    event.stopPropagation();
    this.closePopups();
    this.editRecipe.emit(recipeId);
  }

  openItemPopup(cardId: string): void {
    this.popupRecipeId.set(null);
    this.popupCardId.set(cardId);
  }

  openRecipePopup(recipeId: string): void {
    this.popupCardId.set(null);
    this.popupRecipeId.set(recipeId);
  }

  closePopups(): void {
    this.popupCardId.set(null);
    this.popupRecipeId.set(null);
  }

  adjustZoom(delta: number): void {
    const next = Math.round(Math.min(1.6, Math.max(0.45, this.zoom() + delta)) * 100) / 100;
    this.zoom.set(next);
  }

  resetZoom(): void {
    this.zoom.set(1);
  }

  zoomPercent(): number {
    return Math.round(this.zoom() * 100);
  }

  // =========================================================================
  // Unified Dagre DAG Layout Builder (Raw Bottom -> Focus Center -> Final Top)
  // =========================================================================

  private buildUnifiedDagreLayout(
    focus: TreeFocusTarget,
    allRecipes: readonly RecipeDefinition[],
  ): DagreGraphLayout {
    const itemNodes = new Map<string, { cardId: string; isFocus: boolean; isSide: boolean }>();
    const recipeNodes = new Map<string, { recipe: RecipeDefinition; isFocus: boolean }>();
    const edgeMap = new Map<
      string,
      { from: string; to: string; label: string; edgeKind: 'main' | 'side' | 'loop' }
    >();

    const ensureItem = (cardId: string, isFocus: boolean, isSide: boolean): string => {
      const nid = `item:${cardId}`;
      const existing = itemNodes.get(nid);
      if (!existing) {
        itemNodes.set(nid, { cardId, isFocus, isSide });
      } else {
        if (isFocus) existing.isFocus = true;
        if (!isSide) existing.isSide = false;
      }
      return nid;
    };

    const ensureRecipe = (recipe: RecipeDefinition, isFocus: boolean): string => {
      const rid = `recipe:${recipe.id}`;
      const existing = recipeNodes.get(rid);
      if (!existing) {
        recipeNodes.set(rid, { recipe, isFocus });
      } else if (isFocus) {
        existing.isFocus = true;
      }
      return rid;
    };

    const addEdge = (
      from: string,
      to: string,
      label: string,
      edgeKind: 'main' | 'side' | 'loop',
    ): void => {
      const key = `${from}=>${to}`;
      const existing = edgeMap.get(key);
      if (!existing) {
        edgeMap.set(key, { from, to, label, edgeKind });
      } else if (existing.edgeKind === 'side' && edgeKind === 'main') {
        existing.edgeKind = 'main';
        existing.label = label;
      }
    };

    const expandedUp = new Set<string>();
    const expandedDown = new Set<string>();

    // Bottom-Up: expand from an ingredient upward to all recipes that consume it -> outputs
    const visitUp = (cardId: string, activeStack: Set<string>): void => {
      const fromItemId = ensureItem(cardId, focus.kind === 'item' && cardId === focus.id, false);
      if (expandedUp.has(cardId)) return;
      expandedUp.add(cardId);

      const nextStack = new Set(activeStack);
      nextStack.add(cardId);

      const matching = allRecipes.filter((r) => r.inputs.some((inp) => inp.cardId === cardId));
      for (const recipe of matching) {
        const recNodeId = ensureRecipe(recipe, focus.kind === 'recipe' && recipe.id === focus.id);
        const anchorInp = recipe.inputs.find((inp) => inp.cardId === cardId);
        addEdge(fromItemId, recNodeId, `×${anchorInp?.qty ?? 1}`, 'main');

        // 1-level downward co-ingredients feeding into this upstream recipe
        for (const inp of recipe.inputs) {
          if (inp.cardId === cardId) continue;
          const coId = ensureItem(inp.cardId, focus.kind === 'item' && inp.cardId === focus.id, true);
          addEdge(coId, recNodeId, `×${inp.qty}`, 'side');
        }

        for (const out of getRecipeOutputs(recipe)) {
          const outNodeId = ensureItem(out.cardId, focus.kind === 'item' && out.cardId === focus.id, false);
          const isLoop = nextStack.has(out.cardId);
          addEdge(
            recNodeId,
            outNodeId,
            isLoop ? `×${out.qty} 🔄` : `×${out.qty}`,
            isLoop ? 'loop' : 'main',
          );
          if (!isLoop) {
            visitUp(out.cardId, nextStack);
          }
        }
      }
    };

    // Top-Down: expand from a product downward to all recipes that produce it -> inputs
    const visitDown = (cardId: string, activeStack: Set<string>): void => {
      const toItemId = ensureItem(cardId, focus.kind === 'item' && cardId === focus.id, false);
      if (expandedDown.has(cardId)) return;
      expandedDown.add(cardId);

      const nextStack = new Set(activeStack);
      nextStack.add(cardId);

      const matching = allRecipes.filter((r) =>
        getRecipeOutputs(r).some((out) => out.cardId === cardId),
      );
      for (const recipe of matching) {
        const recNodeId = ensureRecipe(recipe, focus.kind === 'recipe' && recipe.id === focus.id);
        const outputs = getRecipeOutputs(recipe);
        const anchorOut = outputs.find((out) => out.cardId === cardId);
        addEdge(recNodeId, toItemId, `×${anchorOut?.qty ?? 1}`, 'main');

        // 1-level upward co-outputs (byproducts) if multi-output recipe
        for (const out of outputs) {
          if (out.cardId === cardId) continue;
          const coId = ensureItem(out.cardId, focus.kind === 'item' && out.cardId === focus.id, true);
          addEdge(recNodeId, coId, `ผลร่วม ×${out.qty}`, 'side');
        }

        for (const inp of recipe.inputs) {
          const inpNodeId = ensureItem(inp.cardId, focus.kind === 'item' && inp.cardId === focus.id, false);
          const isLoop = nextStack.has(inp.cardId);
          addEdge(
            inpNodeId,
            recNodeId,
            isLoop ? `×${inp.qty} 🔄` : `×${inp.qty}`,
            isLoop ? 'loop' : 'main',
          );
          if (!isLoop) {
            visitDown(inp.cardId, nextStack);
          }
        }
      }
    };

    if (focus.kind === 'item') {
      ensureItem(focus.id, true, false);
      visitDown(focus.id, new Set<string>());
      visitUp(focus.id, new Set<string>());
    } else {
      const centerRecipe = allRecipes.find((r) => r.id === focus.id);
      if (centerRecipe) {
        const recNodeId = ensureRecipe(centerRecipe, true);
        for (const inp of centerRecipe.inputs) {
          const inpNodeId = ensureItem(inp.cardId, false, false);
          addEdge(inpNodeId, recNodeId, `×${inp.qty}`, 'main');
          visitDown(inp.cardId, new Set<string>());
        }
        for (const out of getRecipeOutputs(centerRecipe)) {
          const outNodeId = ensureItem(out.cardId, false, false);
          addEdge(recNodeId, outNodeId, `×${out.qty}`, 'main');
          visitUp(out.cardId, new Set<string>());
        }
      }
    }

    const g = new dagre.graphlib.Graph();
    g.setGraph({
      rankdir: 'BT',
      nodesep: 42,
      ranksep: 68,
      marginx: 36,
      marginy: 36,
    });
    g.setDefaultEdgeLabel(() => ({}));

    for (const [nid] of itemNodes) {
      g.setNode(nid, { width: ITEM_W, height: ITEM_H });
    }
    for (const [rid, info] of recipeNodes) {
      const reqCount = getRecipeReqAttributes(info.recipe).length;
      const h = reqCount > 0 || info.recipe.stations.length > 1 ? RECIPE_H + 16 : RECIPE_H;
      g.setNode(rid, { width: RECIPE_W, height: h });
    }
    for (const e of edgeMap.values()) {
      g.setEdge(e.from, e.to);
    }

    dagre.layout(g);

    const hasIncoming = new Set<string>();
    const hasOutgoing = new Set<string>();
    for (const e of edgeMap.values()) {
      hasIncoming.add(e.to);
      hasOutgoing.add(e.from);
    }

    const items: LayoutItemNode[] = [];
    for (const [nid, info] of itemNodes) {
      const pos = g.node(nid);
      if (!pos) continue;
      items.push({
        id: nid,
        kind: 'item',
        cardId: info.cardId,
        x: pos.x - pos.width / 2,
        y: pos.y - pos.height / 2,
        width: pos.width,
        height: pos.height,
        isFocus: info.isFocus,
        isSide: info.isSide,
        isBase: !info.isSide && !hasIncoming.has(nid),
        isFinal: !info.isSide && !hasOutgoing.has(nid),
      });
    }

    const recipes: LayoutRecipeNode[] = [];
    for (const [rid, info] of recipeNodes) {
      const pos = g.node(rid);
      if (!pos) continue;
      recipes.push({
        id: rid,
        kind: 'recipe',
        recipe: info.recipe,
        x: pos.x - pos.width / 2,
        y: pos.y - pos.height / 2,
        width: pos.width,
        height: pos.height,
        isFocus: info.isFocus,
      });
    }

    const edges: LayoutEdge[] = [];
    for (const [key, e] of edgeMap) {
      const dagreEdge = g.edge(e.from, e.to);
      const pts = dagreEdge?.points ?? [];
      if (pts.length < 2) continue;
      const mid = pts[Math.floor(pts.length / 2)];
      edges.push({
        id: key,
        from: e.from,
        to: e.to,
        path: this.pointsToSvgPath(pts),
        label: e.label,
        labelX: mid.x,
        labelY: mid.y,
        edgeKind: e.edgeKind,
      });
    }

    const graphMeta = g.graph();
    return {
      width: Math.max(420, Math.ceil(graphMeta?.width ?? 420)),
      height: Math.max(260, Math.ceil(graphMeta?.height ?? 260)),
      items,
      recipes,
      edges,
    };
  }

  private pointsToSvgPath(points: Array<{ x: number; y: number }>): string {
    if (points.length === 2) {
      return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`;
    }
    let d = `M ${points[0].x} ${points[0].y}`;
    for (let i = 1; i < points.length - 1; i++) {
      const xc = (points[i].x + points[i + 1].x) / 2;
      const yc = (points[i].y + points[i + 1].y) / 2;
      d += ` Q ${points[i].x} ${points[i].y}, ${xc} ${yc}`;
    }
    const last = points[points.length - 1];
    d += ` L ${last.x} ${last.y}`;
    return d;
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

  recipeLabel(r: RecipeDefinition): string {
    const outs = getRecipeOutputs(r)
      .map((o) => `${this.cardName(o.cardId)} ×${o.qty}`)
      .join(' + ');
    return `${outs} (${r.id})`;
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

  recipeOutputs(recipe: RecipeDefinition) {
    return getRecipeOutputs(recipe);
  }

  seasonsText(list?: SeasonId[]): string {
    return (list ?? []).map((s) => SEASON_TH[s] ?? s).join(', ');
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
      seasons.length === 4 ? 'ทุกฤดู' : seasons.map((s) => SEASON_TH[s] ?? s).join(', ');
    if (sText && c.shopUnlockAttribute) return `🛒 ${sText} / 🔓`;
    if (sText) return `🛒 ${sText}`;
    if (c.shopUnlockAttribute) return `🛒 🔓 ${this.attrLabel(c.shopUnlockAttribute)}`;
    return '';
  }
}
