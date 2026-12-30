import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { resolveGameIconSrc } from '../../../../game-web/src/app/core/constants/game-assets.constants';
import { GAME_CONSTANTS } from '../../../../game-web/src/app/core/constants/game-data.constants';
import type { GameContentBundle } from '../../../../game-web/src/app/core/content/game-content.types';
import {
  compactGameSave,
  hydrateGameSave,
  readLocalSaveEnvelope,
  writeLocalSaveEnvelope,
} from '../../../../game-web/src/app/core/engine/save-codec.helpers';
import type {
  ActivePlotJob,
  CardDefinition,
  CardQuality,
  GameSaveState,
  InventoryCard,
  NpcId,
  PlotSlot,
  SceneId,
  SeasonId,
  SeasonalMissionDefinition,
} from '../../../../game-web/src/app/core/models/game-save.models';
import {
  AdminFirebaseService,
  BOOTSTRAP_OWNER_EMAIL,
  PlayerProfileRecord,
} from '../services/admin-firebase.service';

type VillagerId = Exclude<NpcId, 'grandpa'>;
type DebugSection = 'world' | 'inventory' | 'plots' | 'tools' | 'quests' | 'json';
type StorageMode = 'local' | 'firestore';

interface InventoryGroup {
  key: string;
  cardId: string;
  quality: CardQuality;
  count: number;
  card?: CardDefinition;
}

const KNOWN_UPGRADES: Array<{ id: string; label: string }> = [
  { id: 'quick_hoe', label: 'จอบไว (-1w ทุกพืช)' },
  { id: 'winter_glass', label: 'เรือนกระจกกันหนาว (ปลูกกลางแจ้งฤดูหนาวได้)' },
  { id: 'mint_seasonal_seed', label: 'เมล็ดฟรีต้นฤดู (Mint)' },
  { id: 'mint_processed_bonus', label: 'โบนัสสินค้าแปรรูป +1G (Mint)' },
  { id: 'debt_discount_10', label: 'ส่วนลดหนี้ -10G (เสี่ยกำพล)' },
];

const SEASON_LIST: Array<{ id: SeasonId; label: string; startWeek: number }> = [
  { id: 'summer', label: '☀️ ฤดูร้อน (W1–W12)', startWeek: 1 },
  { id: 'autumn', label: '🍂 ฤดูใบไม้ร่วง (W13–W24)', startWeek: 13 },
  { id: 'winter', label: '❄️ ฤดูหนาว (W25–W36)', startWeek: 25 },
  { id: 'spring', label: '🌸 ฤดูใบไม้ผลิ (W37–W48)', startWeek: 37 },
];

const VILLAGERS: VillagerId[] = ['somsri', 'tom', 'mint', 'kamphon'];

@Component({
  selector: 'app-save-debugger',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './save-debugger.component.html',
  styleUrl: './save-debugger.component.scss',
})
export class SaveDebuggerComponent implements OnInit {
  readonly fb = inject(AdminFirebaseService);
  readonly bundle = input<GameContentBundle | null>(null);
  readonly bootstrapOwnerEmail = BOOTSTRAP_OWNER_EMAIL;

  readonly sections: Array<{ id: DebugSection; label: string }> = [
    { id: 'world', label: '🗓️ เวลา & โลก' },
    { id: 'inventory', label: '🎒 กระเป๋า' },
    { id: 'plots', label: '🌱 แปลง & สถานี' },
    { id: 'tools', label: '🛠️ เครื่องมือ & เปิร์ก' },
    { id: 'quests', label: '📜 NPC & เควสต์' },
    { id: 'json', label: '{ } Raw JSON' },
  ];

  readonly storageMode = signal<StorageMode>('local');
  readonly activeSection = signal<DebugSection>('world');
  readonly availableKeys = signal<string[]>([]);
  readonly selectedKey = signal<string>(`${GAME_CONSTANTS.STORAGE_PREFIX}default`);
  readonly save = signal<GameSaveState | null>(null);
  readonly dirty = signal(false);
  readonly bumpUpdatedAtOnSave = signal(true);
  readonly notice = signal<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Firestore mode state
  readonly players = signal<PlayerProfileRecord[]>([]);
  readonly selectedPlayerUid = signal<string>('');
  readonly manualUid = signal<string>('');
  readonly cloudLoading = signal(false);
  readonly cloudSaving = signal(false);
  readonly loadedCloudUid = signal<string | null>(null);

  // Inventory add form
  readonly addCardId = signal<string>('gold_coin');
  readonly addCardQuality = signal<CardQuality>('normal');
  readonly addCardQty = signal<number>(5);
  readonly invSearch = signal<string>('');

  // Plot add form
  readonly addStationId = signal<string>('farm_plot');

  // Custom upgrade input
  readonly customUpgradeId = signal<string>('');

  // Mission picker
  readonly selectedMissionPresetId = signal<string>('');

  // Raw JSON editor buffer
  readonly rawJson = signal<string>('');
  readonly jsonError = signal<string | null>(null);

  readonly knownUpgrades = KNOWN_UPGRADES;
  readonly seasonList = SEASON_LIST;
  readonly villagers = VILLAGERS;

  readonly allCards = computed(() =>
    Object.values(this.bundle()?.cards ?? {}).sort((a, b) =>
      a.type !== b.type ? a.type.localeCompare(b.type) : a.th.localeCompare(b.th, 'th'),
    ),
  );

  readonly stationCards = computed(() =>
    this.allCards().filter((c) => c.type === 'station'),
  );

  readonly toolCards = computed(() => {
    const tools = this.allCards().filter((c) => c.type === 'tool');
    const seen = new Set(tools.map((t) => t.id));
    const attrEntries = Object.values(this.bundle()?.attributes ?? {})
      .filter((a) => !seen.has(a.id))
      .map((a) => ({ id: a.id, th: a.th, icon: a.icon, name: a.name }));
    return [...tools, ...attrEntries];
  });

  readonly allRecipes = computed(() => this.bundle()?.recipes ?? []);

  readonly allMissionPresets = computed<SeasonalMissionDefinition[]>(() => {
    const b = this.bundle();
    if (!b) return [];
    const story = [...(b.seasonalStoryMissions ?? [])].sort(
      (a, b2) => (a.storyOrder ?? 0) - (b2.storyOrder ?? 0),
    );
    const repeat = Object.values(b.repeatableSeasonalMissions ?? {});
    return [...story, ...repeat];
  });

  readonly inventoryGroups = computed<InventoryGroup[]>(() => {
    const state = this.save();
    if (!state) return [];
    const cards = this.bundle()?.cards ?? {};
    const q = this.invSearch().trim().toLowerCase();
    const map = new Map<string, InventoryGroup>();
    for (const item of state.inventory ?? []) {
      const key = `${item.cardId}::${item.quality}`;
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(key, {
          key,
          cardId: item.cardId,
          quality: item.quality,
          count: 1,
          card: cards[item.cardId],
        });
      }
    }
    return Array.from(map.values())
      .filter((g) => {
        if (!q) return true;
        return (
          g.cardId.toLowerCase().includes(q) ||
          (g.card?.th ?? '').toLowerCase().includes(q) ||
          (g.card?.name ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.cardId.localeCompare(b.cardId));
  });

  readonly totalGold = computed(() => {
    const state = this.save();
    if (!state) return 0;
    return (state.inventory ?? []).filter((c) => c.cardId === GAME_CONSTANTS.GOLD_CARD_ID).length;
  });

  ngOnInit(): void {
    this.refreshKeyList();
    this.loadSelectedSave();
  }

  refreshKeyList(): void {
    const keys: string[] = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(GAME_CONSTANTS.STORAGE_PREFIX)) {
          keys.push(k);
        }
      }
    } catch {
      // ignore storage errors
    }
    const defaultKey = `${GAME_CONSTANTS.STORAGE_PREFIX}default`;
    if (!keys.includes(defaultKey)) {
      keys.unshift(defaultKey);
    }
    keys.sort();
    this.availableKeys.set(keys);
    if (!keys.includes(this.selectedKey())) {
      this.selectedKey.set(defaultKey);
    }
  }

  loadSelectedSave(): void {
    this.notice.set(null);
    this.jsonError.set(null);
    const key = this.selectedKey();
    try {
      const envelope = readLocalSaveEnvelope(key);
      if (!envelope) {
        this.save.set(null);
        this.rawJson.set('');
        this.dirty.set(false);
        return;
      }
      const hydrated = hydrateGameSave(envelope.rawState, this.bundle());
      if (!hydrated) {
        throw new Error('โครงสร้างเซฟไม่ถูกต้อง');
      }
      this.save.set(hydrated);
      this.rawJson.set(this.formatCompactJson(hydrated));
      this.dirty.set(false);
    } catch (err) {
      this.notice.set({
        kind: 'err',
        text: `อ่าน save ไม่สำเร็จ: ${err instanceof Error ? err.message : 'Invalid JSON'}`,
      });
    }
  }

  onSelectKey(key: string): void {
    this.selectedKey.set(key);
    this.loadSelectedSave();
  }

  async setStorageMode(mode: StorageMode): Promise<void> {
    if (this.storageMode() === mode) return;
    this.storageMode.set(mode);
    this.notice.set(null);
    this.jsonError.set(null);

    if (mode === 'local') {
      this.loadedCloudUid.set(null);
      this.refreshKeyList();
      this.loadSelectedSave();
      return;
    }

    this.save.set(null);
    this.rawJson.set('');
    this.dirty.set(false);
    await this.fb.init();
  }

  async onCloudSignIn(): Promise<void> {
    this.notice.set(null);
    const ok = await this.fb.signInWithGoogle();
    if (ok) {
      await this.fb.refreshRole();
    }
  }

  async onCloudSignOut(): Promise<void> {
    await this.fb.signOutUser();
    this.players.set([]);
    this.loadedCloudUid.set(null);
    this.save.set(null);
    this.rawJson.set('');
    this.dirty.set(false);
  }

  async refreshPlayers(): Promise<void> {
    if (!this.fb.isAdmin()) return;
    this.cloudLoading.set(true);
    this.notice.set(null);
    try {
      const list = await this.fb.listPlayers();
      this.players.set(list);
      if (list.length > 0 && !this.selectedPlayerUid()) {
        this.selectedPlayerUid.set(list[0].uid);
      }
      this.flash('ok', `☁️ โหลดรายชื่อผู้เล่นแล้ว (${list.length} บัญชี)`);
    } catch (err) {
      this.flash(
        'err',
        `โหลดรายชื่อผู้เล่นไม่สำเร็จ: ${err instanceof Error ? err.message : 'Permission denied'}`,
      );
    } finally {
      this.cloudLoading.set(false);
    }
  }

  onSelectPlayer(uid: string): void {
    this.selectedPlayerUid.set(uid);
  }

  async loadCloudSave(uidOverride?: string): Promise<void> {
    const uid = (uidOverride ?? this.manualUid().trim()) || this.selectedPlayerUid().trim();
    if (!uid) {
      this.flash('err', 'กรุณาเลือกผู้เล่นหรือกรอก UID ก่อน');
      return;
    }
    this.cloudLoading.set(true);
    this.notice.set(null);
    this.jsonError.set(null);
    try {
      const loaded = await this.fb.loadPlayerSave(uid, this.bundle());
      this.loadedCloudUid.set(uid);
      if (!loaded) {
        this.save.set(null);
        this.rawJson.set('');
        this.dirty.set(false);
        this.flash('err', `ไม่พบเซฟบน Firestore สำหรับ UID: ${uid}`);
        return;
      }
      this.save.set(loaded.save);
      this.rawJson.set(this.formatCompactJson(loaded.save));
      this.dirty.set(false);
      this.flash('ok', `☁️ โหลดเซฟของ ${uid} สำเร็จ`);
    } catch (err) {
      this.flash('err', `โหลดเซฟไม่สำเร็จ: ${err instanceof Error ? err.message : 'Error'}`);
    } finally {
      this.cloudLoading.set(false);
    }
  }

  async saveCurrent(): Promise<void> {
    if (this.storageMode() === 'local') {
      this.saveToLocalStorage();
      return;
    }
    const current = this.save();
    const uid = this.loadedCloudUid() || this.manualUid().trim() || this.selectedPlayerUid().trim();
    if (!current || !uid || this.cloudSaving()) return;

    this.cloudSaving.set(true);
    try {
      const toWrite = this.clone(current);
      const savedAtMs = this.bumpUpdatedAtOnSave()
        ? Date.now()
        : Math.max(1, Math.floor(Date.parse(toWrite.updatedAt) || Date.now()));
      toWrite.updatedAt = new Date(savedAtMs).toISOString();

      await this.fb.savePlayerSave(uid, toWrite, savedAtMs);
      this.save.set(toWrite);
      this.rawJson.set(this.formatCompactJson(toWrite));
      this.dirty.set(false);
      this.flash('ok', `☁️ บันทึกเซฟขึ้น Firestore (${uid}) เรียบร้อยแล้ว`);
    } catch (err) {
      this.flash('err', `บันทึกขึ้น Firestore ไม่สำเร็จ: ${err instanceof Error ? err.message : 'Error'}`);
    } finally {
      this.cloudSaving.set(false);
    }
  }

  async deleteCurrentSave(): Promise<void> {
    if (this.storageMode() === 'local') {
      this.deleteSave();
      return;
    }
    const uid = this.loadedCloudUid() || this.manualUid().trim() || this.selectedPlayerUid().trim();
    if (!uid) return;
    if (!window.confirm(`ต้องการลบเซฟบน Firestore ของ UID "${uid}" ใช่หรือไม่?`)) return;
    this.cloudSaving.set(true);
    try {
      await this.fb.deletePlayerSave(uid);
      this.save.set(null);
      this.rawJson.set('');
      this.dirty.set(false);
      this.flash('ok', `🗑️ ลบเซฟบน Firestore ของ ${uid} เรียบร้อยแล้ว`);
    } catch (err) {
      this.flash('err', `ลบไม่สำเร็จ: ${err instanceof Error ? err.message : 'Error'}`);
    } finally {
      this.cloudSaving.set(false);
    }
  }

  saveToLocalStorage(): void {
    const current = this.save();
    if (!current) return;
    try {
      const toWrite = this.clone(current);
      const localUpdatedAt = this.bumpUpdatedAtOnSave()
        ? Date.now()
        : Math.max(1, Math.floor(Date.parse(toWrite.updatedAt) || Date.now()));
      toWrite.updatedAt = new Date(localUpdatedAt).toISOString();
      writeLocalSaveEnvelope(this.selectedKey(), toWrite, { dirty: true, localUpdatedAt });
      this.save.set(toWrite);
      this.rawJson.set(this.formatCompactJson(toWrite));
      this.dirty.set(false);
      this.refreshKeyList();
      this.flash('ok', `💾 บันทึกลง ${this.selectedKey()} เรียบร้อยแล้ว (รีเฟรชหน้าเกมเพื่อดูผลทันที)`);
    } catch (err) {
      this.flash('err', `บันทึกไม่สำเร็จ: ${err instanceof Error ? err.message : 'Storage error'}`);
    }
  }

  deleteSave(): void {
    const key = this.selectedKey();
    if (!window.confirm(`ต้องการลบเซฟ "${key}" ออกจาก LocalStorage ใช่หรือไม่?`)) return;
    try {
      localStorage.removeItem(key);
      this.save.set(null);
      this.rawJson.set('');
      this.dirty.set(false);
      this.refreshKeyList();
      this.flash('ok', `🗑️ ลบ ${key} แล้ว (เปิดเกมใหม่จะเริ่มเซฟเริ่มต้น)`);
    } catch (err) {
      this.flash('err', `ลบไม่สำเร็จ: ${err instanceof Error ? err.message : 'Error'}`);
    }
  }

  async copyJson(): Promise<void> {
    const current = this.save();
    if (!current) return;
    try {
      await navigator.clipboard.writeText(this.formatCompactJson(current));
      this.flash('ok', '📋 คัดลอก Save JSON ลงคลิปบอร์ดแล้ว');
    } catch {
      this.flash('err', 'ไม่สามารถคัดลอกลงคลิปบอร์ดได้');
    }
  }

  downloadJson(): void {
    const current = this.save();
    if (!current) return;
    const blob = new Blob([this.formatCompactJson(current)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${this.selectedKey()}-Y${current.year}W${current.week}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  onUploadJsonFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const hydrated = hydrateGameSave(JSON.parse(String(reader.result ?? '')), this.bundle());
        if (!hydrated) {
          throw new Error('โครงสร้างไฟล์ไม่ใช่ GameSaveState');
        }
        this.save.set(hydrated);
        this.rawJson.set(this.formatCompactJson(hydrated));
        this.dirty.set(true);
        this.flash('ok', '📥 นำเข้า JSON สำเร็จ (กดปุ่มบันทึกเพื่อใช้งาน)');
      } catch (err) {
        this.flash('err', `นำเข้าไม่สำเร็จ: ${err instanceof Error ? err.message : 'Invalid JSON'}`);
      } finally {
        input.value = '';
      }
    };
    reader.readAsText(file);
  }

  // =========================================================================
  // World & Time Mutators
  // =========================================================================

  setYear(val: number): void {
    this.mutate((s) => {
      s.year = Math.max(1, Math.floor(Number(val) || 1));
    });
  }

  setWeek(val: number, syncSeason = true): void {
    const week = Math.min(GAME_CONSTANTS.MAX_WEEKS, Math.max(1, Math.floor(Number(val) || 1)));
    this.mutate((s) => {
      s.week = week;
      if (syncSeason) {
        const idx = Math.min(3, Math.floor((week - 1) / GAME_CONSTANTS.WEEKS_PER_SEASON));
        const seasons: SeasonId[] = ['summer', 'autumn', 'winter', 'spring'];
        s.season = seasons[idx];
      }
    });
  }

  setSeason(season: SeasonId): void {
    this.mutate((s) => {
      s.season = season;
    });
  }

  setScene(scene: SceneId): void {
    this.mutate((s) => {
      s.activeScene = scene;
    });
  }

  setPhase(phase: GameSaveState['phase']): void {
    this.mutate((s) => {
      s.phase = phase;
    });
  }

  setUpdatedAt(iso: string): void {
    this.mutate((s) => {
      s.updatedAt = iso;
    });
    this.bumpUpdatedAtOnSave.set(false);
  }

  setUpdatedAtNow(): void {
    this.setUpdatedAt(new Date().toISOString());
  }

  shiftUpdatedAtMinutes(deltaMinutes: number): void {
    this.mutate((s) => {
      const base = Date.parse(s.updatedAt) || Date.now();
      s.updatedAt = new Date(base + deltaMinutes * 60_000).toISOString();
    });
    this.bumpUpdatedAtOnSave.set(false);
  }

  setWorldFlag(
    key:
      | 'foragedThisWeek'
      | 'dugPlotThisWeek'
      | 'tutorialDone'
      | 'tutorialRewardClaimed'
      | 'seenIntro'
      | 'pendingSeasonIntro'
      | 'pendingSeasonEnd',
    value: boolean,
  ): void {
    this.mutate((s) => {
      s.flags.world[key] = value;
    });
  }

  setTutorialStep(raw: string): void {
    this.mutate((s) => {
      if (raw === '' || raw === 'null') {
        s.flags.world.tutorialStep = null;
      } else {
        s.flags.world.tutorialStep = Math.max(0, Math.floor(Number(raw) || 0));
      }
    });
  }

  // =========================================================================
  // Inventory Mutators
  // =========================================================================

  addInventoryItems(cardId = this.addCardId(), qty = this.addCardQty(), quality = this.addCardQuality()): void {
    const count = Math.max(1, Math.min(200, Math.floor(Number(qty) || 1)));
    const cardDef = this.bundle()?.cards[cardId];
    const tier = cardDef?.tier ?? 1;
    this.mutate((s) => {
      for (let i = 0; i < count; i++) {
        const card: InventoryCard = {
          uid: this.uid(),
          cardId,
          tier,
          quality,
        };
        s.inventory.push(card);
      }
    });
  }

  adjustInventoryGroup(cardId: string, quality: CardQuality, delta: number): void {
    if (delta > 0) {
      this.addInventoryItems(cardId, delta, quality);
      return;
    }
    let toRemove = Math.abs(delta);
    this.mutate((s) => {
      for (let i = s.inventory.length - 1; i >= 0 && toRemove > 0; i--) {
        if (s.inventory[i].cardId === cardId && s.inventory[i].quality === quality) {
          s.inventory.splice(i, 1);
          toRemove--;
        }
      }
    });
  }

  removeInventoryGroup(cardId: string, quality: CardQuality): void {
    this.mutate((s) => {
      s.inventory = s.inventory.filter((c) => !(c.cardId === cardId && c.quality === quality));
    });
  }

  clearInventory(): void {
    if (!window.confirm('ล้างไอเทมทั้งหมดในกระเป๋าใช่หรือไม่?')) return;
    this.mutate((s) => {
      s.inventory = [];
    });
  }

  // =========================================================================
  // Plots & Stations Mutators
  // =========================================================================

  addPlot(): void {
    const stationId = this.addStationId();
    const kind: 'crop' | 'tool_station' =
      stationId === 'farm_plot' || stationId === 'greenhouse' ? 'crop' : 'tool_station';
    this.mutate((s) => {
      const plot: PlotSlot = {
        id: `plot-${this.uid()}`,
        stationId,
        kind,
        job: null,
      };
      s.plots.push(plot);
    });
  }

  removePlot(plotId: string): void {
    this.mutate((s) => {
      s.plots = s.plots.filter((p) => p.id !== plotId);
    });
  }

  clearPlotDigging(plotId: string): void {
    this.mutate((s) => {
      const p = s.plots.find((x) => x.id === plotId);
      if (p) {
        delete p.diggingWeeks;
        delete p.digStartedYear;
        delete p.digStartedWeek;
      }
    });
  }

  assignPlotRecipe(plotId: string, recipeId: string): void {
    if (!recipeId) {
      this.mutate((s) => {
        const p = s.plots.find((x) => x.id === plotId);
        if (p) p.job = null;
      });
      return;
    }
    const recipe = this.allRecipes().find((r) => r.id === recipeId);
    if (!recipe) return;
    this.mutate((s) => {
      const p = s.plots.find((x) => x.id === plotId);
      if (!p) return;
      delete p.diggingWeeks;
      const outputs =
        recipe.outputs && recipe.outputs.length > 0
          ? recipe.outputs.map((o) => ({ cardId: o.cardId, qty: o.qty }))
          : [{ cardId: recipe.outputCardId, qty: recipe.qty }];
      const primary = outputs[0];
      const job: ActivePlotJob = {
        recipeId: recipe.id,
        outputId: primary.cardId,
        qty: primary.qty,
        outputs: outputs.length > 1 ? outputs : undefined,
        remainingWeeks: recipe.turns,
        totalWeeks: recipe.turns,
        quality: 'normal',
        startedYear: s.year,
        startedWeek: s.week,
        consumedInputs: recipe.inputs.map((i) => ({ cardId: i.cardId, qty: i.qty })),
      };
      p.job = job;
    });
  }

  setPlotJobField(
    plotId: string,
    field: 'remainingWeeks' | 'totalWeeks' | 'qty',
    val: number,
  ): void {
    this.mutate((s) => {
      const p = s.plots.find((x) => x.id === plotId);
      if (!p?.job) return;
      const min = field === 'remainingWeeks' ? 0 : 1;
      p.job[field] = Math.max(min, Math.floor(Number(val) || 0));
    });
  }

  adjustPlotRemainingWeeks(plotId: string, delta: number): void {
    this.mutate((s) => {
      const p = s.plots.find((x) => x.id === plotId);
      if (!p?.job) return;
      p.job.remainingWeeks = Math.max(0, p.job.remainingWeeks + delta);
    });
  }

  setPlotJobQuality(plotId: string, quality: CardQuality): void {
    this.mutate((s) => {
      const p = s.plots.find((x) => x.id === plotId);
      if (p?.job) p.job.quality = quality;
    });
  }

  finishAllPlotsNow(): void {
    this.mutate((s) => {
      for (const p of s.plots) {
        if (p.diggingWeeks) delete p.diggingWeeks;
        if (p.job) p.job.remainingWeeks = 0;
      }
    });
  }

  recipesForPlot(plot: PlotSlot) {
    return this.allRecipes().filter((r) => r.stations.includes(plot.stationId));
  }

  // =========================================================================
  // Tools & Upgrades Mutators
  // =========================================================================

  toggleTool(toolId: string): void {
    this.mutate((s) => {
      if (s.tools.includes(toolId)) {
        s.tools = s.tools.filter((t) => t !== toolId);
      } else {
        s.tools = [...s.tools, toolId];
      }
    });
  }

  unlockAllTools(): void {
    const ids = this.toolCards().map((c) => c.id);
    this.mutate((s) => {
      s.tools = Array.from(new Set([...s.tools, ...ids]));
    });
  }

  toggleUpgrade(upgradeId: string): void {
    this.mutate((s) => {
      const list = s.flags.oneTimeQuests.unlockedUpgrades ?? [];
      if (list.includes(upgradeId)) {
        s.flags.oneTimeQuests.unlockedUpgrades = list.filter((u) => u !== upgradeId);
      } else {
        s.flags.oneTimeQuests.unlockedUpgrades = [...list, upgradeId];
      }
    });
  }

  addCustomUpgrade(): void {
    const id = this.customUpgradeId().trim();
    if (!id) return;
    this.mutate((s) => {
      const list = s.flags.oneTimeQuests.unlockedUpgrades ?? [];
      if (!list.includes(id)) {
        s.flags.oneTimeQuests.unlockedUpgrades = [...list, id];
      }
    });
    this.customUpgradeId.set('');
  }

  // =========================================================================
  // NPCs, Quests & Seasonal Mission Mutators
  // =========================================================================

  setNpcHearts(npcId: VillagerId, val: number): void {
    this.mutate((s) => {
      s.flags.npcFavor[npcId] = Math.min(5, Math.max(0, Math.floor(Number(val) || 0)));
    });
  }

  maxAllNpcHearts(): void {
    this.mutate((s) => {
      for (const id of VILLAGERS) {
        s.flags.npcFavor[id] = 5;
      }
    });
  }

  toggleVisitor(npcId: VillagerId): void {
    this.mutate((s) => {
      if (s.villageVisitors.includes(npcId)) {
        s.villageVisitors = s.villageVisitors.filter((v) => v !== npcId);
      } else {
        s.villageVisitors = [...s.villageVisitors, npcId];
      }
    });
  }

  getChainProgress(chainId: string): number {
    return this.save()?.flags.oneTimeQuests.questChainProgress[chainId] ?? 0;
  }

  setChainProgress(chainId: string, step: number): void {
    this.mutate((s) => {
      s.flags.oneTimeQuests.questChainProgress[chainId] = Math.max(0, Math.floor(Number(step) || 0));
    });
  }

  setSeasonalMissionStatus(status: 'active' | 'completed' | 'failed'): void {
    this.mutate((s) => {
      if (s.seasonalMission) {
        s.seasonalMission.status = status;
      }
    });
  }

  setSeasonalMissionNumber(field: 'targetAssets' | 'baseGoldReward' | 'onTimeBonusGold', val: number): void {
    this.mutate((s) => {
      if (s.seasonalMission) {
        s.seasonalMission[field] = Math.max(0, Math.floor(Number(val) || 0));
      }
    });
  }

  applyMissionPreset(): void {
    const presetId = this.selectedMissionPresetId();
    const def = this.allMissionPresets().find((m) => m.id === presetId);
    if (!def) return;
    this.mutate((s) => {
      s.seasonalMission = {
        ...def,
        targetAssets: def.deliveryRule?.fixedTarget ?? 25,
        baselineAssets: 0,
        startedYear: s.year,
        startedSeason: s.season,
        status: 'active',
      };
    });
  }

  removeIdFromFlagList(
    field: 'completedSeasonalMissionIds' | 'failedSeasonalMissionIds' | 'completedShortQuestIds',
    id: string,
  ): void {
    this.mutate((s) => {
      const list = s.flags.oneTimeQuests[field] ?? [];
      s.flags.oneTimeQuests[field] = list.filter((x) => x !== id);
    });
  }

  // =========================================================================
  // Raw JSON Editor
  // =========================================================================

  applyRawJson(): void {
    this.jsonError.set(null);
    try {
      const hydrated = hydrateGameSave(JSON.parse(this.rawJson()), this.bundle());
      if (!hydrated) {
        throw new Error('JSON ต้องเป็น GameSaveState ที่มี plots และ flags');
      }
      this.save.set(hydrated);
      this.rawJson.set(this.formatCompactJson(hydrated));
      this.dirty.set(true);
      this.flash('ok', '✅ อัปเดตจาก Raw JSON แล้ว (อย่าลืมกดปุ่มบันทึก)');
    } catch (err) {
      this.jsonError.set(err instanceof Error ? err.message : 'Invalid JSON');
    }
  }

  syncRawJsonFromState(): void {
    const current = this.save();
    if (!current) return;
    this.rawJson.set(this.formatCompactJson(current));
    this.jsonError.set(null);
  }

  // =========================================================================
  // Display Helpers
  // =========================================================================

  cardName(id: string): string {
    return this.bundle()?.cards[id]?.th ?? id;
  }

  npcName(id: string): string {
    return this.bundle()?.npcs[id as NpcId]?.name ?? id;
  }

  iconSrc(key?: string | null): string | null {
    return resolveGameIconSrc(key);
  }

  private formatCompactJson(state: GameSaveState): string {
    return JSON.stringify(compactGameSave(state), null, 2);
  }

  private mutate(fn: (draft: GameSaveState) => void): void {
    const current = this.save();
    if (!current) return;
    const draft = this.clone(current);
    fn(draft);
    this.save.set(draft);
    this.rawJson.set(this.formatCompactJson(draft));
    this.dirty.set(true);
  }

  private clone<T>(obj: T): T {
    return typeof structuredClone === 'function'
      ? structuredClone(obj)
      : (JSON.parse(JSON.stringify(obj)) as T);
  }

  private uid(): string {
    return 'dbg_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36);
  }

  private flash(kind: 'ok' | 'err', text: string): void {
    this.notice.set({ kind, text });
  }
}
