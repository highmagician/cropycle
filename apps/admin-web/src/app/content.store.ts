import { Injectable, computed, signal } from '@angular/core';
import {
  CardDefinition,
  NpcDefinition,
  NpcId,
  SeasonId,
  SeasonalMissionDefinition,
} from '../../../game-web/src/app/core/models/game-save.models';
import {
  CROP_CARDS,
  CURRENCY_CARDS,
  NPCS,
  PROCESSED_CARDS,
  QUALITY_MULTIPLIERS,
  ROAMING_NPC_IDS,
  SEED_CARDS,
  STATION_CARDS,
  TOOL_CARDS,
} from '../../../game-web/src/app/core/data';
import {
  REPEATABLE_SEASONAL_MISSIONS,
  SEASONAL_STORY_MISSIONS,
} from '../../../game-web/src/app/core/constants/seasonal-missions.script';
import { exportConst, toTs } from './codegen';

export type CardGroup = 'currency' | 'seed' | 'crop' | 'processed' | 'station' | 'tool';
export const CARD_GROUPS: { id: CardGroup; label: string }[] = [
  { id: 'currency', label: 'เหรียญ' },
  { id: 'seed', label: 'เมล็ดพันธุ์' },
  { id: 'crop', label: 'พืชผล' },
  { id: 'processed', label: 'สินค้าแปรรูป' },
  { id: 'station', label: 'สถานี' },
  { id: 'tool', label: 'เครื่องมือ' },
];
export interface EditableCard { group: CardGroup; card: CardDefinition }
export interface EditableMission { kind: 'story' | 'repeat'; key: string; mission: SeasonalMissionDefinition }

interface Snapshot {
  npcs: NpcDefinition[];
  cards: EditableCard[];
  missions: EditableMission[];
}

const STORAGE_KEY = 'cropycle-content-editor/v1';
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

function defaults(): Snapshot {
  const groups: [CardGroup, Record<string, CardDefinition>][] = [
    ['currency', CURRENCY_CARDS], ['seed', SEED_CARDS], ['crop', CROP_CARDS],
    ['processed', PROCESSED_CARDS], ['station', STATION_CARDS], ['tool', TOOL_CARDS],
  ];
  return clone({
    npcs: Object.values(NPCS),
    cards: groups.flatMap(([group, rec]) => Object.values(rec).map((card) => ({ group, card }))),
    missions: [
      ...SEASONAL_STORY_MISSIONS.map((mission) => ({ kind: 'story' as const, key: mission.id, mission })),
      ...(Object.entries(REPEATABLE_SEASONAL_MISSIONS) as [SeasonId, SeasonalMissionDefinition][]).map(
        ([key, mission]) => ({ kind: 'repeat' as const, key, mission }),
      ),
    ],
  });
}

@Injectable({ providedIn: 'root' })
export class ContentStore {
  private readonly original = JSON.stringify(defaults());
  readonly npcs = signal<NpcDefinition[]>([]);
  readonly cards = signal<EditableCard[]>([]);
  readonly missions = signal<EditableMission[]>([]);
  private readonly version = signal(0);
  readonly dirty = computed(() => {
    this.version();
    return JSON.stringify(this.snapshot()) !== this.original;
  });

  constructor() {
    let snap: Snapshot | null = null;
    try {
      snap = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    } catch { /* ignore corrupt storage */ }
    this.apply(snap ?? defaults());
  }

  private snapshot(): Snapshot {
    return { npcs: this.npcs(), cards: this.cards(), missions: this.missions() };
  }
  private apply(s: Snapshot) {
    this.npcs.set(s.npcs);
    this.cards.set(s.cards);
    this.missions.set(s.missions);
    this.version.update((v) => v + 1);
  }

  /** Call after any in-place mutation of the edited objects. */
  save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this.snapshot()));
    this.version.update((v) => v + 1);
  }
  resetAll() {
    localStorage.removeItem(STORAGE_KEY);
    this.apply(defaults());
  }
  importJson(text: string) {
    const s = JSON.parse(text) as Snapshot;
    if (!Array.isArray(s.npcs) || !Array.isArray(s.cards) || !Array.isArray(s.missions)) {
      throw new Error('รูปแบบไฟล์ไม่ถูกต้อง (ต้องมี npcs, cards, missions)');
    }
    this.apply(s);
    this.save();
  }
  exportJson(): string {
    return JSON.stringify(this.snapshot(), null, 2);
  }

  addNpc() {
    let n = 1;
    while (this.npcs().some((x) => x.id === (`npc${n}` as NpcId))) n++;
    const id = `npc${n}` as NpcId;
    this.npcs.update((l) => [...l, {
      id, name: 'NPC ใหม่', role: '', avatar: '🙂', dialogues: ['“...”'],
      placement: { scene: 'village', mode: 'stroll', strollClass: 'stroll-0', interaction: 'dialogue' },
    }]);
    this.save();
    return id;
  }
  removeNpc(id: string) {
    this.npcs.update((l) => l.filter((n) => n.id !== id));
    this.save();
  }
  addCard(group: CardGroup) {
    let n = 1;
    while (this.cards().some((c) => c.card.id === `new_item_${n}`)) n++;
    const type = group === 'station' ? 'station' : group === 'tool' ? 'tool' : group === 'currency' ? 'currency' : 'good';
    const card: CardDefinition = {
      id: `new_item_${n}`, type, tier: 1, name: 'New Item', th: 'ไอเทมใหม่', icon: '📦',
      sellValue: 1, buyValue: 2, desc: '',
    };
    if (type === 'good' && group !== 'processed') card.subtype = group === 'seed' ? 'seed' : 'crop';
    if (group === 'processed') card.subtype = 'processed';
    this.cards.update((l) => [...l, { group, card }]);
    this.save();
    return card.id;
  }
  removeCard(id: string) {
    this.cards.update((l) => l.filter((c) => c.card.id !== id));
    this.save();
  }

  /** Validation warnings across the dataset */
  readonly issues = computed(() => {
    this.version();
    const out: string[] = [];
    const seen = new Set<string>();
    for (const { card } of this.cards()) {
      if (seen.has(card.id)) out.push(`ไอเทม id ซ้ำ: ${card.id}`);
      seen.add(card.id);
      if (!/^[a-z0-9_]+$/.test(card.id)) out.push(`ไอเทม id ควรเป็น a-z 0-9 _ : ${card.id}`);
      if (card.type === 'good' && card.subtype !== 'seed' && card.buyValue <= card.sellValue && card.sellValue > 0)
        out.push(`${card.id}: buyValue ควรมากกว่า sellValue`);
    }
    const nseen = new Set<string>();
    for (const n of this.npcs()) {
      if (nseen.has(n.id)) out.push(`NPC id ซ้ำ: ${n.id}`);
      nseen.add(n.id);
    }
    const ids = new Set(this.npcs().map((n) => n.id as string));
    for (const { mission: m } of this.missions())
      for (const l of [...m.introLines, ...m.doneLines, ...m.failLines])
        if (!ids.has(l.npcId)) out.push(`ภารกิจ ${m.id}: ไม่พบ NPC ${l.npcId}`);
    return out;
  });

  // ---- TypeScript code generation (drop-in replacements for the game's data files) ----
  private cardsOf(group: CardGroup) {
    return Object.fromEntries(this.cards().filter((c) => c.group === group).map((c) => [c.card.id, c.card]));
  }
  tsNpcs(): string {
    const npcs = Object.fromEntries(this.npcs().map((n) => [n.id, n]));
    const roaming = ROAMING_NPC_IDS.filter((id) => id in npcs);
    return `import { NpcDefinition, NpcId } from '../models/game-save.models';

/**
 * NPC Catalog: identity, dialogues, and diorama scene placement (scene, fixed/stroll coordinates, interaction).
 */
${exportConst('NPCS', 'Record<NpcId, NpcDefinition>', npcs)}
export const ROAMING_NPC_IDS: Array<Exclude<NpcId, 'grandpa' | 'somsri'>> = ${toTs(roaming)};
`;
  }
  tsItems(): string {
    return `import { CardDefinition, CardQuality } from '../models/game-save.models';

export const QUALITY_MULTIPLIERS: Record<
  CardQuality,
  { label: string; badge: string; mult: number }
> = ${toTs(QUALITY_MULTIPLIERS)};

${exportConst('CURRENCY_CARDS', 'Record<string, CardDefinition>', this.cardsOf('currency'))}
${exportConst('SEED_CARDS', 'Record<string, CardDefinition>', this.cardsOf('seed'))}
${exportConst('CROP_CARDS', 'Record<string, CardDefinition>', this.cardsOf('crop'))}
${exportConst('PROCESSED_CARDS', 'Record<string, CardDefinition>', this.cardsOf('processed'))}
export const ITEM_CARDS: Record<string, CardDefinition> = {
  ...CURRENCY_CARDS,
  ...SEED_CARDS,
  ...CROP_CARDS,
  ...PROCESSED_CARDS,
};
`;
  }
  tsStationsTools(): string {
    return `import { CardDefinition } from '../models/game-save.models';

${exportConst('STATION_CARDS', 'Record<string, CardDefinition>', this.cardsOf('station'))}
${exportConst('TOOL_CARDS', 'Record<string, CardDefinition>', this.cardsOf('tool'))}`;
  }
  tsMissions(): string {
    const story = this.missions().filter((m) => m.kind === 'story').map((m) => m.mission);
    const rep = Object.fromEntries(this.missions().filter((m) => m.kind === 'repeat').map((m) => [m.key, m.mission]));
    return `import { SeasonId, SeasonalMissionDefinition } from '../models/game-save.models';

${exportConst('SEASONAL_STORY_MISSIONS', 'readonly SeasonalMissionDefinition[]', story)}
${exportConst('REPEATABLE_SEASONAL_MISSIONS', 'Record<SeasonId, SeasonalMissionDefinition>', rep)}`;
  }
}
