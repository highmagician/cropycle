import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CARD_GROUPS, CardGroup, ContentStore, EditableCard, EditableMission } from './content.store';
import { NpcDefinition, NpcId } from '../../../game-web/src/app/core/models/game-save.models';

type Tab = 'npcs' | 'items' | 'missions' | 'export';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.Default,
  styleUrl: './app.component.scss',
  templateUrl: './app.component.html',
})
export class AppComponent {
  readonly store = inject(ContentStore);
  readonly groups = CARD_GROUPS;
  readonly tab = signal<Tab>('npcs');
  readonly selNpc = signal<string>('');
  readonly selCard = signal<string>('');
  readonly selMission = signal<string>('');
  readonly search = signal('');
  readonly groupFilter = signal<CardGroup | ''>('');
  readonly exportKind = signal<'npcs' | 'items' | 'stations' | 'missions'>('npcs');
  readonly message = signal('');

  readonly npcSel = computed<NpcDefinition | null>(() => this.store.npcs().find((n) => n.id === this.selNpc()) ?? this.store.npcs()[0] ?? null);
  readonly cardSel = computed<EditableCard | null>(() => this.store.cards().find((c) => c.card.id === this.selCard()) ?? this.filteredCards()[0] ?? null);
  readonly missionSel = computed<EditableMission | null>(() => this.store.missions().find((m) => m.mission.id === this.selMission()) ?? this.store.missions()[0] ?? null);
  readonly filteredCards = computed(() => {
    const q = this.search().toLowerCase();
    const g = this.groupFilter();
    return this.store.cards().filter(
      (c) => (!g || c.group === g) && (!q || [c.card.id, c.card.name, c.card.th].some((s) => s.toLowerCase().includes(q))),
    );
  });
  readonly exportText = computed(() => {
    this.store.dirty();
    switch (this.exportKind()) {
      case 'npcs': return this.store.tsNpcs();
      case 'items': return this.store.tsItems();
      case 'stations': return this.store.tsStationsTools();
      default: return this.store.tsMissions();
    }
  });
  readonly exportFile = computed(() => ({
    npcs: 'npcs.data.ts', items: 'items.data.ts', stations: 'stations-tools.data.ts', missions: 'seasonal-missions.script.ts',
  })[this.exportKind()]);

  readonly seasons = ['spring', 'summer', 'autumn', 'winter'];
  readonly scenes = ['', 'farm', 'office', 'greenhouse', 'shop', 'workshop'];
  readonly categories = ['station', 'tool', 'good', 'currency'];
  readonly subtypes = ['', 'seed', 'crop', 'processed'];
  readonly tiers = [0, 1, 2, 3];

  npcIds = computed(() => this.store.npcs().map((n) => n.id));

  addNpc() { this.selNpc.set(this.store.addNpc()); }
  removeNpc(n: NpcDefinition) {
    if (confirm(`ลบ NPC ${n.name}?`)) { this.store.removeNpc(n.id); this.selNpc.set(''); }
  }
  addDialogue(n: NpcDefinition) { n.dialogues.push('“...”'); this.store.save(); }
  removeDialogue(n: NpcDefinition, i: number) { n.dialogues.splice(i, 1); this.store.save(); }
  moveDialogue(n: NpcDefinition, i: number, d: number) {
    const j = i + d;
    if (j < 0 || j >= n.dialogues.length) return;
    [n.dialogues[i], n.dialogues[j]] = [n.dialogues[j], n.dialogues[i]];
    this.store.save();
  }
  setDialogue(n: NpcDefinition, i: number, v: string) { n.dialogues[i] = v; this.store.save(); }

  addCard(g: CardGroup) { this.selCard.set(this.store.addCard(g)); }
  removeCard(id: string) {
    if (confirm(`ลบไอเทม ${id}?`)) { this.store.removeCard(id); this.selCard.set(''); }
  }
  seasonsHas(list: string[] | undefined, s: string) { return !!list?.includes(s); }
  toggleSeason(card: { seasons?: any[] }, s: string) {
    const cur: string[] = card.seasons ?? [];
    card.seasons = cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s];
    if (!card.seasons!.length) delete card.seasons;
    this.store.save();
  }
  optional(card: any, key: string, v: string) {
    if (v === '' || v == null) delete card[key]; else card[key] = v;
    this.store.save();
  }

  lines(m: any, key: 'introLines' | 'doneLines' | 'failLines') { return m[key] as { npcId: NpcId; text: string; scene?: string }[]; }
  addLine(m: any, key: 'introLines' | 'doneLines' | 'failLines') {
    m[key].push({ npcId: m.npcId, text: '“...”' });
    this.store.save();
  }
  removeLine(m: any, key: 'introLines' | 'doneLines' | 'failLines', i: number) { m[key].splice(i, 1); this.store.save(); }
  setScene(line: any, v: string) { if (v) line.scene = v; else delete line.scene; this.store.save(); }

  async copy() {
    await navigator.clipboard.writeText(this.exportText());
    this.flash('คัดลอกแล้ว');
  }
  download(name: string, text: string, type = 'text/plain') {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  }
  downloadTs() { this.download(this.exportFile(), this.exportText()); }
  downloadJson() { this.download('cropycle-content.json', this.store.exportJson(), 'application/json'); }
  async importFile(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0];
    if (!f) return;
    try {
      this.store.importJson(await f.text());
      this.flash('นำเข้าสำเร็จ');
    } catch (e) {
      this.flash('นำเข้าไม่สำเร็จ: ' + (e as Error).message);
    }
    input.value = '';
  }
  reset() {
    if (confirm('ย้อนกลับเป็นข้อมูลต้นฉบับของเกมทั้งหมด? การแก้ไขที่ยังไม่ได้ export จะหายไป')) this.store.resetAll();
  }
  private flash(m: string) { this.message.set(m); setTimeout(() => this.message.set(''), 2500); }
}
