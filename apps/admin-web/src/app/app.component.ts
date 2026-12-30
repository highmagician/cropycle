import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { resolveGameIconSrc } from '../../../game-web/src/app/core/constants/game-assets.constants';
import {
  GameContentBundle,
  GameContentEnv,
  resolveGameContentEnv,
} from '../../../game-web/src/app/core/content/game-content.api';
import type {
  CardDefinition,
  DialogueLine,
  NpcId,
  QuestRequirement,
} from '../../../game-web/src/app/core/models/game-save.models';

import { AdminUsersComponent } from './admin-users/admin-users.component';
import { SaveDebuggerComponent } from './debug-save/save-debugger.component';
import { AdminFirebaseService } from './services/admin-firebase.service';

type Tab = 'items' | 'quests' | 'npcs' | 'debug' | 'admins';

const CONTENT_BUNDLE_URL = '/api/v1/content/bundle.json';
const SEASON_TH: Record<string, string> = { spring: 'ใบไม้ผลิ', summer: 'ร้อน', autumn: 'ใบไม้ร่วง', winter: 'หนาว' };
const TYPE_TH: Record<string, string> = { station: 'สถานี', tool: 'ทักษะ / เครื่องมือ', good: 'สินค้า', currency: 'เหรียญ' };

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [FormsModule, SaveDebuggerComponent, AdminUsersComponent],
  styleUrl: './app.component.scss',
  templateUrl: './app.component.html',
})
export class AppComponent implements OnInit {
  readonly fb = inject(AdminFirebaseService);

  readonly tab = signal<Tab>('items');
  readonly search = signal('');
  readonly type = signal('');
  readonly sortKey = signal<'tier' | 'sellValue' | 'buyValue' | 'th'>('tier');

  readonly contentEnv = signal<GameContentEnv>(resolveGameContentEnv());
  readonly contentSource = signal<'firestore' | 'static' | null>(null);
  readonly contentUpdatedAt = signal<number | null>(null);
  readonly contentNotice = signal<string | null>(null);
  readonly publishing = signal(false);

  readonly bundle = signal<GameContentBundle | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly types = Object.entries(TYPE_TH);
  readonly npcs = computed(() => Object.values(this.bundle()?.npcs ?? {}));
  readonly chains = computed(() => this.bundle()?.questChains ?? []);
  readonly story = computed(() =>
    [...(this.bundle()?.seasonalStoryMissions ?? [])].sort((a, b) => (a.storyOrder ?? 0) - (b.storyOrder ?? 0)),
  );
  readonly repeat = computed(() => Object.values(this.bundle()?.repeatableSeasonalMissions ?? {}));

  readonly items = computed(() => {
    const cards = this.bundle()?.cards ?? {};
    const q = this.search().toLowerCase();
    const t = this.type();
    const k = this.sortKey();
    return Object.values(cards)
      .filter((c) => (!t || c.type === t) && (!q || [c.id, c.name, c.th, c.desc].some((s) => s.toLowerCase().includes(q))))
      .sort((a, b) => (k === 'th' ? a.th.localeCompare(b.th, 'th') : (a[k] as number) - (b[k] as number)));
  });

  ngOnInit(): void {
    void this.fb.init();
    void this.loadContent();
  }

  onChangeEnv(env: GameContentEnv): void {
    this.contentEnv.set(env);
    void this.loadContent();
  }

  async loadContent(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    this.contentNotice.set(null);
    const env = this.contentEnv();
    try {
      // 1. Try Firestore `game_content/{env}` first
      const cloudDoc = await this.fb.loadGameContent(env).catch(() => null);
      if (cloudDoc) {
        this.bundle.set(cloudDoc.bundle);
        this.contentSource.set('firestore');
        this.contentUpdatedAt.set(cloudDoc.updatedAt);
        return;
      }

      // 2. Fallback to static bundle.json (before first seed)
      const res = await fetch(CONTENT_BUNDLE_URL, {
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${res.statusText}`);
      }
      this.bundle.set((await res.json()) as GameContentBundle);
      this.contentSource.set('static');
      this.contentUpdatedAt.set(null);
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'ไม่สามารถโหลดข้อมูลเกมจาก backend ได้');
    } finally {
      this.loading.set(false);
    }
  }

  async publishCurrentToFirestore(): Promise<void> {
    const current = this.bundle();
    if (!current || this.publishing()) return;
    const env = this.contentEnv();
    if (!this.fb.isSignedIn()) {
      const ok = await this.fb.signInWithGoogle();
      if (!ok) return;
      await this.fb.refreshRole();
    }
    if (!this.fb.isAdmin()) {
      this.contentNotice.set('⛔ ต้องใช้บัญชี Admin หรือ Owner เพื่ออัปโหลด Game Content ขึ้น Firestore');
      return;
    }
    if (!window.confirm(`ยืนยันบันทึก Game Content ปัจจุบันขึ้น Firestore (game_content/${env})?`)) {
      return;
    }
    this.publishing.set(true);
    this.contentNotice.set(null);
    try {
      const updatedAt = await this.fb.saveGameContent(env, current);
      this.contentSource.set('firestore');
      this.contentUpdatedAt.set(updatedAt);
      this.contentNotice.set(`✅ บันทึกขึ้น Firestore game_content/${env} เรียบร้อยแล้ว`);
    } catch (err) {
      this.contentNotice.set(
        `❌ บันทึกไม่สำเร็จ: ${err instanceof Error ? err.message : 'Permission denied'}`,
      );
    } finally {
      this.publishing.set(false);
    }
  }

  iconSrc(keyOrEmoji?: string | null): string | null {
    return resolveGameIconSrc(keyOrEmoji);
  }
  cardIconSrc(c: CardDefinition): string | null {
    return resolveGameIconSrc(c.id) ?? resolveGameIconSrc(c.icon);
  }
  npcIconSrc(id: string): string | null {
    return resolveGameIconSrc(id);
  }

  season(s?: string) { return s ? (SEASON_TH[s] ?? s) : ''; }
  typeTh(c: CardDefinition) { return TYPE_TH[c.type] + (c.subtype ? ` / ${c.subtype}` : ''); }
  seasons(c: CardDefinition) { return c.seasons?.map((s) => this.season(s)).join(', ') ?? ''; }
  npcName(id: string) { return this.bundle()?.npcs[id as NpcId]?.name ?? id; }
  npcAvatar(id: string) { return this.bundle()?.npcs[id as NpcId]?.avatar ?? '❓'; }
  cardName(id: string) { const c = this.bundle()?.cards[id]; return c ? c.th : id; }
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
