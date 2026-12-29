import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CARDS, NPCS, QUEST_CHAINS } from '../../../game-web/src/app/core/data';
import {
  REPEATABLE_SEASONAL_MISSIONS,
  SEASONAL_STORY_MISSIONS,
} from '../../../game-web/src/app/core/constants/seasonal-missions.script';
import { CardDefinition, DialogueLine, QuestRequirement } from '../../../game-web/src/app/core/models/game-save.models';

type Tab = 'items' | 'quests' | 'npcs';

const SEASON_TH: Record<string, string> = { spring: 'ใบไม้ผลิ', summer: 'ร้อน', autumn: 'ใบไม้ร่วง', winter: 'หนาว' };
const TYPE_TH: Record<string, string> = { station: 'สถานี', tool: 'เครื่องมือ', good: 'สินค้า', currency: 'เหรียญ' };

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [FormsModule],
  styleUrl: './app.component.scss',
  templateUrl: './app.component.html',
})
export class AppComponent {
  readonly tab = signal<Tab>('items');
  readonly search = signal('');
  readonly type = signal('');
  readonly sortKey = signal<'tier' | 'sellValue' | 'buyValue' | 'th'>('tier');

  readonly types = Object.entries(TYPE_TH);
  readonly npcs = Object.values(NPCS);
  readonly chains = QUEST_CHAINS;
  readonly story = [...SEASONAL_STORY_MISSIONS].sort((a, b) => (a.storyOrder ?? 0) - (b.storyOrder ?? 0));
  readonly repeat = Object.values(REPEATABLE_SEASONAL_MISSIONS);

  readonly items = computed(() => {
    const q = this.search().toLowerCase();
    const t = this.type();
    const k = this.sortKey();
    return Object.values(CARDS)
      .filter((c) => (!t || c.type === t) && (!q || [c.id, c.name, c.th, c.desc].some((s) => s.toLowerCase().includes(q))))
      .sort((a, b) => (k === 'th' ? a.th.localeCompare(b.th, 'th') : (a[k] as number) - (b[k] as number)));
  });

  season(s?: string) { return s ? (SEASON_TH[s] ?? s) : ''; }
  typeTh(c: CardDefinition) { return TYPE_TH[c.type] + (c.subtype ? ` / ${c.subtype}` : ''); }
  seasons(c: CardDefinition) { return c.seasons?.map((s) => this.season(s)).join(', ') ?? ''; }
  npcName(id: string) { return NPCS[id as keyof typeof NPCS]?.name ?? id; }
  npcAvatar(id: string) { return NPCS[id as keyof typeof NPCS]?.avatar ?? '❓'; }
  cardName(id: string) { const c = CARDS[id]; return c ? `${c.icon} ${c.th}` : id; }
  reqs(r: QuestRequirement[]) { return r.map((x) => `${this.cardName(x.cardId)} ×${x.qty}`).join(', '); }
  objective(m: { objectiveType: string; deliveryRule?: { fixedTarget?: number; allowedCardIds?: string[] } }) {
    const label: Record<string, string> = {
      deliver_value: 'ส่งของมูลค่ารวม', deliver_items: 'ส่งของจำนวนรวม', assets: 'สะสมทรัพย์สินฟาร์ม',
    };
    const r = m.deliveryRule;
    return [
      label[m.objectiveType] ?? m.objectiveType,
      r?.fixedTarget ? `เป้า ${r.fixedTarget}` : 'เป้าคำนวณอัตโนมัติ',
      r?.allowedCardIds?.length ? `เฉพาะ: ${r.allowedCardIds.map((i) => this.cardName(i)).join(', ')}` : '',
    ].filter(Boolean).join(' · ');
  }
  trackLine(_: number, l: DialogueLine) { return l.text; }
}
