import { Component, computed, effect, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  getItemSprite,
  resolveGameIconSrc,
} from '../../../../game-web/src/app/core/constants/game-assets.constants';
import type { GameContentBundle } from '../../../../game-web/src/app/core/content/game-content.types';
import {
  getRecipeOutputs,
  getRecipeReqAttributes,
  type CardDefinition,
  type CardTier,
  type DialogueLine,
  type NpcDefinition,
  type NpcId,
  type PlayerAttributeCategory,
  type PlayerAttributeDefinition,
  type RecipeDefinition,
  type RecipeOutput,
  type SeasonId,
  type SeasonalMissionDefinition,
  type SeasonalMissionObjectiveType,
} from '../../../../game-web/src/app/core/models/game-save.models';

type CardType = CardDefinition['type'];
export type ContentEditorSection = 'items' | 'attributes' | 'recipes' | 'quests' | 'npcs' | 'json';

const SEASON_IDS: SeasonId[] = ['summer', 'autumn', 'winter', 'spring'];
const SEASON_TH: Record<SeasonId, string> = {
  summer: 'ร้อน',
  autumn: 'ใบไม้ร่วง',
  winter: 'หนาว',
  spring: 'ใบไม้ผลิ',
};
const TYPE_TH: Record<CardType, string> = {
  good: 'สินค้า',
  station: 'สถานี',
  tool: 'เครื่องมือ',
  currency: 'เหรียญ',
};
const ATTR_CATEGORY_TH: Record<PlayerAttributeCategory, string> = {
  skill: 'ทักษะ (Skill)',
  perk: 'เปิร์ก (Perk)',
  lore: 'ความรู้ / เนื้อเรื่อง (Lore)',
  key_item: 'ของสำคัญตามเนื้อเรื่อง (Key Item)',
};
const ALL_NPCS: NpcId[] = ['grandpa', 'somsri', 'tom', 'mint', 'kamphon'];
const VILLAGER_NPCS: Array<Exclude<NpcId, 'grandpa'>> = ['somsri', 'tom', 'mint', 'kamphon'];

@Component({
  selector: 'app-content-editor',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './content-editor.component.html',
  styleUrl: './content-editor.component.scss',
})
export class ContentEditorComponent {
  readonly bundle = input.required<GameContentBundle>();
  readonly section = input.required<ContentEditorSection>();
  readonly initialEditCardId = input<string | null>(null);
  readonly initialEditRecipeId = input<string | null>(null);
  readonly bundleChange = output<GameContentBundle>();
  readonly openItemTree = output<string>();
  readonly openRecipeTree = output<string>();

  constructor() {
    effect(() => {
      const cardId = this.initialEditCardId();
      if (cardId && this.section() === 'items') {
        this.typeFilter.set('');
        this.search.set(cardId);
        this.editingCardId.set(cardId);
      }
    });
    effect(() => {
      const recipeId = this.initialEditRecipeId();
      if (recipeId && this.section() === 'recipes') {
        this.recipeSearch.set(recipeId);
        this.editingRecipeId.set(recipeId);
      }
    });
  }

  readonly seasonIds = SEASON_IDS;
  readonly seasonTh = SEASON_TH;
  readonly types = Object.entries(TYPE_TH) as Array<[CardType, string]>;
  readonly attrCategories = Object.entries(ATTR_CATEGORY_TH) as Array<
    [PlayerAttributeCategory, string]
  >;
  readonly attrCategoryTh = ATTR_CATEGORY_TH;
  readonly allNpcs = ALL_NPCS;
  readonly villagerNpcs = VILLAGER_NPCS;

  // Items filter & edit state
  readonly search = signal('');
  readonly typeFilter = signal('');
  readonly sortKey = signal<'tier' | 'sellValue' | 'buyValue' | 'th'>('tier');
  readonly editingCardId = signal<string | null>(null);
  readonly showNewItemForm = signal(false);
  readonly newItemId = signal('');
  readonly newItemTh = signal('');
  readonly newItemName = signal('');
  readonly newItemType = signal<CardType>('good');
  readonly newItemSubtype = signal<string>('crop');

  // Attributes filter & edit state
  readonly attrSearch = signal('');
  readonly editingAttrId = signal<string | null>(null);
  readonly showNewAttrForm = signal(false);
  readonly newAttrId = signal('');
  readonly newAttrTh = signal('');
  readonly newAttrName = signal('');
  readonly newAttrCategory = signal<PlayerAttributeCategory>('skill');
  readonly newAttrIcon = signal('✨');

  // Recipes filter & edit state
  readonly recipeSearch = signal('');
  readonly editingRecipeId = signal<string | null>(null);

  // Quests edit state
  readonly editingMissionId = signal<string | null>(null);
  readonly editingChainId = signal<string | null>(null);

  // Raw JSON buffer
  readonly rawJsonBuffer = signal<string>('');
  readonly jsonError = signal<string | null>(null);
  readonly jsonNotice = signal<string | null>(null);

  readonly allCards = computed(() =>
    Object.values(this.bundle().cards ?? {}).sort((a, b) => a.th.localeCompare(b.th, 'th')),
  );
  readonly toolCards = computed(() => this.allCards().filter((c) => c.type === 'tool'));
  readonly stationCards = computed(() => this.allCards().filter((c) => c.type === 'station'));
  readonly allAttributes = computed(() =>
    Object.values(this.bundle().attributes ?? {}).sort((a, b) => a.th.localeCompare(b.th, 'th')),
  );
  readonly skillAttributes = computed(() =>
    this.allAttributes().filter((a) => a.category === 'skill'),
  );
  readonly filteredAttributes = computed(() => {
    const q = this.attrSearch().trim().toLowerCase();
    return this.allAttributes().filter(
      (a) => !q || [a.id, a.name, a.th, a.desc].some((s) => (s ?? '').toLowerCase().includes(q)),
    );
  });

  readonly unlockAttributeGroups = computed(() => {
    const groups: Array<{ group: string; options: Array<{ id: string; label: string; short: string }> }> = [];
    const seen = new Set<string>();

    const skills: Array<{ id: string; label: string; short: string }> = [];
    for (const a of this.allAttributes()) {
      if (a.category !== 'skill' || seen.has(a.id)) continue;
      seen.add(a.id);
      skills.push({ id: a.id, label: `${a.icon} ${a.th} (${a.id})`, short: a.th });
    }
    if (skills.length) groups.push({ group: 'ทักษะ (Skill Attributes)', options: skills });

    const tools: Array<{ id: string; label: string; short: string }> = [];
    for (const t of this.toolCards()) {
      if (seen.has(t.id)) continue;
      seen.add(t.id);
      tools.push({ id: t.id, label: `${t.th} (${t.id})`, short: t.th });
    }
    if (tools.length) groups.push({ group: 'เครื่องมือ (Tools)', options: tools });

    const perksAndFlags: Array<{ id: string; label: string; short: string }> = [];
    for (const a of this.allAttributes()) {
      if (a.category === 'skill' || seen.has(a.id)) continue;
      seen.add(a.id);
      perksAndFlags.push({ id: a.id, label: `${a.icon} ${a.th} (${a.id})`, short: a.th });
    }
    for (const p of this.bundle().questPerks ?? []) {
      if (seen.has(p.id)) continue;
      seen.add(p.id);
      perksAndFlags.push({ id: p.id, label: `${p.label} (${p.id})`, short: p.label });
    }
    for (const m of this.bundle().metaUpgrades ?? []) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      perksAndFlags.push({ id: m.id, label: `${m.th} (${m.id})`, short: m.th });
    }
    if (perksAndFlags.length) {
      groups.push({ group: 'เปิร์ก / เรื่องราว / ของสำคัญ', options: perksAndFlags });
    }

    const favorOpts: Array<{ id: string; label: string; short: string }> = [];
    for (const npcId of this.villagerNpcs) {
      const name = this.npcName(npcId);
      for (let lvl = 1; lvl <= 5; lvl++) {
        const id = `favor:${npcId}>=${lvl}`;
        favorOpts.push({ id, label: `${name} ≥ ${lvl} ♥`, short: `${name} ≥ ${lvl}♥` });
      }
    }
    groups.push({ group: 'ความสนิทกับตัวละคร (หัวใจ)', options: favorOpts });

    const missionOpts = this.storyMissions().map((m) => ({
      id: `mission:${m.id}`,
      label: `ผ่านภารกิจ: ${m.title}`,
      short: `ภารกิจ: ${m.title}`,
    }));
    if (missionOpts.length) {
      groups.push({ group: 'ภารกิจเนื้อเรื่องที่ทำสำเร็จ', options: missionOpts });
    }

    return groups;
  });

  readonly unlockAttributeMap = computed(() => {
    const map = new Map<string, string>();
    for (const g of this.unlockAttributeGroups()) {
      for (const opt of g.options) {
        map.set(opt.id, opt.short);
      }
    }
    return map;
  });

  readonly filteredItems = computed(() => {
    const q = this.search().trim().toLowerCase();
    const t = this.typeFilter();
    const k = this.sortKey();
    return Object.values(this.bundle().cards ?? {})
      .filter(
        (c) =>
          (!t || c.type === t) &&
          (!q || [c.id, c.name, c.th, c.desc].some((s) => (s ?? '').toLowerCase().includes(q))),
      )
      .sort((a, b) =>
        k === 'th' ? a.th.localeCompare(b.th, 'th') : (a[k] as number) - (b[k] as number),
      );
  });

  readonly filteredRecipes = computed(() => {
    const q = this.recipeSearch().trim().toLowerCase();
    const cards = this.bundle().cards ?? {};
    return (this.bundle().recipes ?? []).filter((r) => {
      if (!q) return true;
      if (r.id.toLowerCase().includes(q)) return true;
      return getRecipeOutputs(r).some((o) => {
        const out = cards[o.cardId];
        return o.cardId.toLowerCase().includes(q) || (out?.th ?? '').toLowerCase().includes(q);
      });
    });
  });

  readonly storyMissions = computed(() =>
    [...(this.bundle().seasonalStoryMissions ?? [])].sort(
      (a, b) => (a.storyOrder ?? 0) - (b.storyOrder ?? 0),
    ),
  );
  readonly repeatMissions = computed(
    () =>
      Object.entries(this.bundle().repeatableSeasonalMissions ?? {}) as Array<
        [SeasonId, SeasonalMissionDefinition]
      >,
  );
  readonly questChains = computed(() => this.bundle().questChains ?? []);
  readonly npcList = computed(() => Object.values(this.bundle().npcs ?? {}));

  // =========================================================================
  // Items CRUD
  // =========================================================================

  createItem(): void {
    const id = this.newItemId()
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '_');
    if (!id) return;
    if (this.bundle().cards[id]) {
      window.alert(`มีไอเทม id "${id}" อยู่แล้ว`);
      return;
    }
    const type = this.newItemType();
    const subtype = this.newItemSubtype().trim() || undefined;
    const card: CardDefinition = {
      id,
      name: this.newItemName().trim() || id,
      th: this.newItemTh().trim() || id,
      icon: '🌱',
      type,
      subtype: subtype as CardDefinition['subtype'],
      tier: 1,
      sellValue: type === 'good' ? 2 : 0,
      buyValue: type === 'good' ? 1 : 5,
      desc: '',
    };
    this.mutate((draft) => {
      this.syncCardIntoDraft(draft, card);
    });
    this.newItemId.set('');
    this.newItemTh.set('');
    this.newItemName.set('');
    this.showNewItemForm.set(false);
    this.editingCardId.set(id);
  }

  updateCardField<K extends keyof CardDefinition>(
    cardId: string,
    field: K,
    value: CardDefinition[K],
  ): void {
    this.mutate((draft) => {
      const existing = draft.cards[cardId];
      if (!existing) return;
      const updated: CardDefinition = { ...existing, [field]: value };
      this.syncCardIntoDraft(draft, updated);
    });
  }

  updateCardNumber(cardId: string, field: 'tier' | 'sellValue' | 'buyValue', val: number): void {
    const n = Math.max(0, Math.floor(Number(val) || 0));
    if (field === 'tier') {
      this.updateCardField(cardId, 'tier', Math.min(3, n) as CardTier);
    } else {
      this.updateCardField(cardId, field, n);
    }
  }

  toggleCardSeason(cardId: string, seasonId: SeasonId): void {
    this.mutate((draft) => {
      const existing = draft.cards[cardId];
      if (!existing) return;
      const cur = existing.seasons ?? [];
      const next = cur.includes(seasonId)
        ? cur.filter((s) => s !== seasonId)
        : [...cur, seasonId];
      const updated: CardDefinition = { ...existing, seasons: next.length ? next : undefined };
      this.syncCardIntoDraft(draft, updated);
    });
  }

  toggleCardShopSeason(cardId: string, seasonId: SeasonId): void {
    this.mutate((draft) => {
      const existing = draft.cards[cardId];
      if (!existing) return;
      const cur = existing.shopSeasons ?? [];
      const next = cur.includes(seasonId)
        ? cur.filter((s) => s !== seasonId)
        : [...cur, seasonId];
      const updated: CardDefinition = {
        ...existing,
        shopSeasons: next.length ? next : undefined,
      };
      this.syncCardIntoDraft(draft, updated);
    });
  }

  setCardShopSeasons(cardId: string, seasons: SeasonId[] | undefined): void {
    this.updateCardField(cardId, 'shopSeasons', seasons ? [...seasons] : undefined);
  }

  deleteCard(cardId: string): void {
    if (!window.confirm(`ต้องการลบไอเทม "${cardId}" ใช่หรือไม่?`)) return;
    this.mutate((draft) => {
      delete draft.cards[cardId];
      delete draft.items[cardId];
      delete draft.stations[cardId];
      delete draft.tools[cardId];
    });
    if (this.editingCardId() === cardId) {
      this.editingCardId.set(null);
    }
  }

  private syncCardIntoDraft(draft: GameContentBundle, card: CardDefinition): void {
    draft.cards[card.id] = card;
    delete draft.items[card.id];
    delete draft.stations[card.id];
    delete draft.tools[card.id];
    if (card.type === 'station') {
      draft.stations[card.id] = card;
    } else if (card.type === 'tool') {
      draft.tools[card.id] = card;
    } else {
      draft.items[card.id] = card;
    }
  }

  // =========================================================================
  // Attributes CRUD
  // =========================================================================

  createAttribute(): void {
    const id = this.newAttrId()
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '_');
    if (!id) return;
    if (this.bundle().attributes?.[id]) {
      window.alert(`มี Attribute id "${id}" อยู่แล้ว`);
      return;
    }
    const attr: PlayerAttributeDefinition = {
      id,
      category: this.newAttrCategory(),
      name: this.newAttrName().trim() || id,
      th: this.newAttrTh().trim() || id,
      icon: this.newAttrIcon().trim() || '✨',
      assetValue: 0,
      desc: '',
    };
    this.mutate((draft) => {
      draft.attributes = { ...(draft.attributes ?? {}), [id]: attr };
    });
    this.newAttrId.set('');
    this.newAttrTh.set('');
    this.newAttrName.set('');
    this.showNewAttrForm.set(false);
    this.editingAttrId.set(id);
  }

  updateAttributeField<K extends keyof PlayerAttributeDefinition>(
    attrId: string,
    field: K,
    value: PlayerAttributeDefinition[K],
  ): void {
    this.mutate((draft) => {
      const existing = draft.attributes?.[attrId];
      if (!existing) return;
      draft.attributes = {
        ...(draft.attributes ?? {}),
        [attrId]: { ...existing, [field]: value },
      };
    });
  }

  updateAttributeNumber(attrId: string, val: number): void {
    const n = Math.max(0, Math.floor(Number(val) || 0));
    this.updateAttributeField(attrId, 'assetValue', n);
  }

  deleteAttribute(attrId: string): void {
    if (!window.confirm(`ต้องการลบ Attribute "${attrId}" ใช่หรือไม่?`)) return;
    this.mutate((draft) => {
      if (!draft.attributes) return;
      const next = { ...draft.attributes };
      delete next[attrId];
      draft.attributes = next;
    });
    if (this.editingAttrId() === attrId) {
      this.editingAttrId.set(null);
    }
  }

  // =========================================================================
  // Recipes CRUD
  // =========================================================================

  addRecipe(): void {
    const id = `recipe_${Date.now().toString(36)}`;
    const firstCard = this.allCards()[0]?.id ?? 'turnip';
    const newRecipe: RecipeDefinition = {
      id,
      stations: ['farm_plot'],
      reqAttributes: [],
      inputs: [{ cardId: firstCard, qty: 1 }],
      outputCardId: firstCard,
      qty: 1,
      turns: 1,
      favSeasons: ['summer'],
    };
    this.mutate((draft) => {
      draft.recipes = [...draft.recipes, newRecipe];
    });
    this.editingRecipeId.set(id);
  }

  recipeReqAttributes(recipe: RecipeDefinition): string[] {
    return getRecipeReqAttributes(recipe);
  }

  recipeReqAttributesLabel(recipe: RecipeDefinition): string {
    const map = this.unlockAttributeMap();
    return getRecipeReqAttributes(recipe)
      .map((id) => map.get(id) ?? id)
      .join(' + ');
  }

  addRecipeReqAttribute(recipeId: string): void {
    const fallback = this.unlockAttributeGroups()[0]?.options[0]?.id ?? 'milling';
    this.mutate((draft) => {
      draft.recipes = draft.recipes.map((r) => {
        if (r.id !== recipeId) return r;
        const nextAttrs = [...getRecipeReqAttributes(r), fallback];
        const { reqTool: _legacy, ...rest } = r;
        return { ...rest, reqAttributes: nextAttrs };
      });
    });
  }

  updateRecipeReqAttribute(recipeId: string, idx: number, attrId: string): void {
    const trimmed = attrId.trim();
    this.mutate((draft) => {
      draft.recipes = draft.recipes.map((r) => {
        if (r.id !== recipeId) return r;
        const nextAttrs = getRecipeReqAttributes(r)
          .map((a, i) => (i === idx ? trimmed : a))
          .filter(Boolean);
        const { reqTool: _legacy, ...rest } = r;
        return { ...rest, reqAttributes: nextAttrs };
      });
    });
  }

  promptCustomRecipeReqAttribute(recipeId: string, idx: number, current?: string): void {
    const input = window.prompt(
      'ระบุรหัส Attribute เงื่อนไข (เช่น milling, lore_secret, key_letter, favor:somsri>=3, mission:m1):',
      current ?? '',
    );
    if (input === null) return;
    const trimmed = input.trim();
    if (!trimmed) {
      this.removeRecipeReqAttribute(recipeId, idx);
      return;
    }
    this.updateRecipeReqAttribute(recipeId, idx, trimmed);
  }

  removeRecipeReqAttribute(recipeId: string, idx: number): void {
    this.mutate((draft) => {
      draft.recipes = draft.recipes.map((r) => {
        if (r.id !== recipeId) return r;
        const nextAttrs = getRecipeReqAttributes(r).filter((_, i) => i !== idx);
        const { reqTool: _legacy, ...rest } = r;
        return { ...rest, reqAttributes: nextAttrs };
      });
    });
  }

  updateRecipeField<K extends keyof RecipeDefinition>(
    recipeId: string,
    field: K,
    value: RecipeDefinition[K],
  ): void {
    this.mutate((draft) => {
      draft.recipes = draft.recipes.map((r) => (r.id === recipeId ? { ...r, [field]: value } : r));
    });
  }

  toggleRecipeStation(recipeId: string, stationId: string): void {
    this.mutate((draft) => {
      draft.recipes = draft.recipes.map((r) => {
        if (r.id !== recipeId) return r;
        const next = r.stations.includes(stationId)
          ? r.stations.filter((s) => s !== stationId)
          : [...r.stations, stationId];
        return { ...r, stations: next };
      });
    });
  }

  toggleRecipeSeason(recipeId: string, seasonId: SeasonId): void {
    this.mutate((draft) => {
      draft.recipes = draft.recipes.map((r) => {
        if (r.id !== recipeId) return r;
        const cur = r.favSeasons ?? [];
        const next = cur.includes(seasonId)
          ? cur.filter((s) => s !== seasonId)
          : [...cur, seasonId];
        return { ...r, favSeasons: next.length ? next : undefined };
      });
    });
  }

  updateRecipeInput(recipeId: string, idx: number, cardId: string, qty: number): void {
    this.mutate((draft) => {
      draft.recipes = draft.recipes.map((r) => {
        if (r.id !== recipeId) return r;
        const inputs = r.inputs.map((inp, i) =>
          i === idx ? { cardId, qty: Math.max(1, Math.floor(Number(qty) || 1)) } : inp,
        );
        return { ...r, inputs };
      });
    });
  }

  addRecipeInput(recipeId: string): void {
    const fallback = this.allCards()[0]?.id ?? 'turnip';
    this.mutate((draft) => {
      draft.recipes = draft.recipes.map((r) =>
        r.id === recipeId ? { ...r, inputs: [...r.inputs, { cardId: fallback, qty: 1 }] } : r,
      );
    });
  }

  removeRecipeInput(recipeId: string, idx: number): void {
    this.mutate((draft) => {
      draft.recipes = draft.recipes.map((r) =>
        r.id === recipeId ? { ...r, inputs: r.inputs.filter((_, i) => i !== idx) } : r,
      );
    });
  }

  recipeOutputs(recipe: RecipeDefinition): RecipeOutput[] {
    return getRecipeOutputs(recipe);
  }

  recipeOutputsLabel(recipe: RecipeDefinition): string {
    return getRecipeOutputs(recipe)
      .map((o) => `${this.cardName(o.cardId)} ×${o.qty}`)
      .join(' + ');
  }

  addRecipeOutput(recipeId: string): void {
    const fallback = this.allCards()[0]?.id ?? 'turnip';
    this.mutate((draft) => {
      draft.recipes = draft.recipes.map((r) => {
        if (r.id !== recipeId) return r;
        const nextOutputs: RecipeOutput[] = [...getRecipeOutputs(r), { cardId: fallback, qty: 1 }];
        return {
          ...r,
          outputCardId: nextOutputs[0].cardId,
          qty: nextOutputs[0].qty,
          outputs: nextOutputs,
        };
      });
    });
  }

  updateRecipeOutput(recipeId: string, idx: number, cardId: string, qty: number): void {
    const cleanQty = Math.max(1, Math.floor(Number(qty) || 1));
    this.mutate((draft) => {
      draft.recipes = draft.recipes.map((r) => {
        if (r.id !== recipeId) return r;
        const nextOutputs = getRecipeOutputs(r).map((o, i) =>
          i === idx ? { cardId, qty: cleanQty } : o,
        );
        return {
          ...r,
          outputCardId: nextOutputs[0].cardId,
          qty: nextOutputs[0].qty,
          outputs: nextOutputs.length > 1 ? nextOutputs : undefined,
        };
      });
    });
  }

  removeRecipeOutput(recipeId: string, idx: number): void {
    this.mutate((draft) => {
      draft.recipes = draft.recipes.map((r) => {
        if (r.id !== recipeId) return r;
        const current = getRecipeOutputs(r);
        if (current.length <= 1) return r;
        const nextOutputs = current.filter((_, i) => i !== idx);
        return {
          ...r,
          outputCardId: nextOutputs[0].cardId,
          qty: nextOutputs[0].qty,
          outputs: nextOutputs.length > 1 ? nextOutputs : undefined,
        };
      });
    });
  }

  deleteRecipe(recipeId: string): void {
    if (!window.confirm(`ต้องการลบสูตร "${recipeId}" ใช่หรือไม่?`)) return;
    this.mutate((draft) => {
      draft.recipes = draft.recipes.filter((r) => r.id !== recipeId);
    });
  }

  // =========================================================================
  // Missions & Quest Chains Editors
  // =========================================================================

  updateStoryMission(
    missionId: string,
    patch: Partial<SeasonalMissionDefinition>,
  ): void {
    this.mutate((draft) => {
      draft.seasonalStoryMissions = draft.seasonalStoryMissions.map((m) =>
        m.id === missionId ? { ...m, ...patch } : m,
      );
    });
  }

  updateStoryMissionTarget(missionId: string, val: number): void {
    const n = Math.max(0, Math.floor(Number(val) || 0));
    this.mutate((draft) => {
      draft.seasonalStoryMissions = draft.seasonalStoryMissions.map((m) =>
        m.id === missionId
          ? {
              ...m,
              deliveryRule: {
                ...(m.deliveryRule ?? {}),
                fixedTarget: n > 0 ? n : undefined,
              },
            }
          : m,
      );
    });
  }

  updateStoryDialogueLine(
    missionId: string,
    listKey: 'introLines' | 'doneLines' | 'failLines',
    idx: number,
    patch: Partial<DialogueLine>,
  ): void {
    this.mutate((draft) => {
      draft.seasonalStoryMissions = draft.seasonalStoryMissions.map((m) => {
        if (m.id !== missionId) return m;
        const lines = m[listKey].map((l, i) => (i === idx ? { ...l, ...patch } : l));
        return { ...m, [listKey]: lines };
      });
    });
  }

  addStoryDialogueLine(
    missionId: string,
    listKey: 'introLines' | 'doneLines' | 'failLines',
    defaultNpc: NpcId,
  ): void {
    this.mutate((draft) => {
      draft.seasonalStoryMissions = draft.seasonalStoryMissions.map((m) =>
        m.id === missionId
          ? { ...m, [listKey]: [...m[listKey], { npcId: defaultNpc, text: '' }] }
          : m,
      );
    });
  }

  removeStoryDialogueLine(
    missionId: string,
    listKey: 'introLines' | 'doneLines' | 'failLines',
    idx: number,
  ): void {
    this.mutate((draft) => {
      draft.seasonalStoryMissions = draft.seasonalStoryMissions.map((m) =>
        m.id === missionId
          ? { ...m, [listKey]: m[listKey].filter((_, i) => i !== idx) }
          : m,
      );
    });
  }

  updateRepeatMission(seasonKey: SeasonId, patch: Partial<SeasonalMissionDefinition>): void {
    this.mutate((draft) => {
      const cur = draft.repeatableSeasonalMissions[seasonKey];
      if (!cur) return;
      draft.repeatableSeasonalMissions = {
        ...draft.repeatableSeasonalMissions,
        [seasonKey]: { ...cur, ...patch },
      };
    });
  }

  updateChainTitle(chainId: string, title: string): void {
    this.mutate((draft) => {
      draft.questChains = draft.questChains.map((c) => (c.id === chainId ? { ...c, title } : c));
    });
  }

  updateChainStep(
    chainId: string,
    stepIdx: number,
    patch: { title?: string; desc?: string; doneText?: string; reqHearts?: number; npcId?: Exclude<NpcId, 'grandpa'> },
  ): void {
    this.mutate((draft) => {
      draft.questChains = draft.questChains.map((c) => {
        if (c.id !== chainId) return c;
        const steps = c.steps.map((s, i) => (i === stepIdx ? { ...s, ...patch } : s));
        return { ...c, steps };
      });
    });
  }

  updateChainStepRewardLabel(chainId: string, stepIdx: number, label: string): void {
    this.mutate((draft) => {
      draft.questChains = draft.questChains.map((c) => {
        if (c.id !== chainId) return c;
        const steps = c.steps.map((s, i) =>
          i === stepIdx ? { ...s, reward: { ...s.reward, label } } : s,
        );
        return { ...c, steps };
      });
    });
  }

  // =========================================================================
  // NPCs Editor
  // =========================================================================

  updateNpcField<K extends keyof NpcDefinition>(
    npcId: NpcId,
    field: K,
    value: NpcDefinition[K],
  ): void {
    this.mutate((draft) => {
      const cur = draft.npcs[npcId];
      if (!cur) return;
      draft.npcs = { ...draft.npcs, [npcId]: { ...cur, [field]: value } };
    });
  }

  updateNpcDialogue(npcId: NpcId, idx: number, text: string): void {
    this.mutate((draft) => {
      const cur = draft.npcs[npcId];
      if (!cur) return;
      const dialogues = cur.dialogues.map((d, i) => (i === idx ? text : d));
      draft.npcs = { ...draft.npcs, [npcId]: { ...cur, dialogues } };
    });
  }

  addNpcDialogue(npcId: NpcId): void {
    this.mutate((draft) => {
      const cur = draft.npcs[npcId];
      if (!cur) return;
      draft.npcs = { ...draft.npcs, [npcId]: { ...cur, dialogues: [...cur.dialogues, ''] } };
    });
  }

  removeNpcDialogue(npcId: NpcId, idx: number): void {
    this.mutate((draft) => {
      const cur = draft.npcs[npcId];
      if (!cur) return;
      draft.npcs = {
        ...draft.npcs,
        [npcId]: { ...cur, dialogues: cur.dialogues.filter((_, i) => i !== idx) },
      };
    });
  }

  // =========================================================================
  // Raw JSON Editor
  // =========================================================================

  loadRawJsonFromBundle(): void {
    this.rawJsonBuffer.set(JSON.stringify(this.bundle(), null, 2));
    this.jsonError.set(null);
    this.jsonNotice.set(null);
  }

  applyRawJson(): void {
    this.jsonError.set(null);
    this.jsonNotice.set(null);
    try {
      const parsed = JSON.parse(this.rawJsonBuffer()) as GameContentBundle;
      if (!parsed || typeof parsed !== 'object' || !parsed.cards || !Array.isArray(parsed.recipes)) {
        throw new Error('JSON ต้องเป็น GameContentBundle ที่มี cards และ recipes');
      }
      this.bundleChange.emit(parsed);
      this.jsonNotice.set('✅ อัปเดตข้อมูลจาก JSON แล้ว (กดปุ่ม ☁️ Seed/บันทึก ด้านบนเพื่อขึ้น Firestore)');
    } catch (err) {
      this.jsonError.set(err instanceof Error ? err.message : 'Invalid JSON');
    }
  }

  downloadBundleJson(): void {
    const blob = new Blob([JSON.stringify(this.bundle(), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cropycle-content-bundle.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  onUploadBundleJson(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result ?? '');
        const parsed = JSON.parse(text) as GameContentBundle;
        if (!parsed || typeof parsed !== 'object' || !parsed.cards || !Array.isArray(parsed.recipes)) {
          throw new Error('ไฟล์ไม่ใช่ GameContentBundle');
        }
        this.rawJsonBuffer.set(JSON.stringify(parsed, null, 2));
        this.bundleChange.emit(parsed);
        this.jsonError.set(null);
        this.jsonNotice.set('📥 นำเข้า bundle.json สำเร็จ (กดปุ่ม ☁️ Seed/บันทึก ด้านบนเพื่อขึ้น Firestore)');
      } catch (err) {
        this.jsonError.set(err instanceof Error ? err.message : 'Invalid JSON');
      } finally {
        inputEl.value = '';
      }
    };
    reader.readAsText(file);
  }

  // =========================================================================
  // Helpers
  // =========================================================================

  itemSpriteSrc(cardId: string): string {
    return getItemSprite(cardId) ?? `/assets/sprites/items/${cardId}.webp`;
  }

  iconSrc(key?: string | null): string | null {
    return resolveGameIconSrc(key);
  }

  cardName(id: string): string {
    return this.bundle().cards[id]?.th ?? id;
  }

  npcName(id: string): string {
    return this.bundle().npcs[id as NpcId]?.name ?? id;
  }

  typeLabel(c: CardDefinition): string {
    return (TYPE_TH[c.type] ?? c.type) + (c.subtype ? ` / ${c.subtype}` : '');
  }

  seasonsText(list?: SeasonId[]): string {
    return (list ?? []).map((s) => SEASON_TH[s] ?? s).join(', ');
  }

  isCustomUnlockAttribute(value?: string): boolean {
    if (!value) return false;
    return !this.unlockAttributeMap().has(value);
  }

  promptCustomUnlockAttribute(cardId: string, current?: string): void {
    const input = window.prompt(
      'ระบุรหัสคุณสมบัติปลดล็อก (เช่น lore_grandpa_secret, key_letter, favor:somsri>=3, mission:m1):',
      current ?? '',
    );
    if (input === null) return;
    const trimmed = input.trim();
    this.updateCardField(cardId, 'shopUnlockAttribute', trimmed || undefined);
  }

  shopSummary(c: CardDefinition): string {
    const seasons = c.shopSeasons ?? [];
    const seasonPart =
      seasons.length === 0
        ? ''
        : seasons.length === SEASON_IDS.length
          ? 'ทุกฤดู'
          : this.seasonsText(seasons);
    const attrPart = c.shopUnlockAttribute
      ? `🔓 ${this.unlockAttributeMap().get(c.shopUnlockAttribute) ?? c.shopUnlockAttribute}`
      : '';
    if (!seasonPart && !attrPart) return '-';
    if (seasonPart && attrPart) return `${seasonPart} หรือ ${attrPart}`;
    return seasonPart || attrPart;
  }

  chainSummary(steps: Array<{ title: string }>): string {
    return steps.map((s) => s.title).join(' → ');
  }

  asObjectiveType(val: string): SeasonalMissionObjectiveType {
    return val as SeasonalMissionObjectiveType;
  }

  private mutate(fn: (draft: GameContentBundle) => void): void {
    const draft =
      typeof structuredClone === 'function'
        ? structuredClone(this.bundle())
        : (JSON.parse(JSON.stringify(this.bundle())) as GameContentBundle);
    fn(draft);
    this.bundleChange.emit(draft);
  }
}
