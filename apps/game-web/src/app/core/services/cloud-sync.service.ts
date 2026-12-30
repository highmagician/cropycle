import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import type { FirebaseApp } from 'firebase/app';
import type { Auth, User } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore/lite';
import { FIREBASE_CONFIG } from '../constants/firebase.config';
import {
  GAME_CONSTANTS,
  generateShortQuestsForSeason,
} from '../constants/game-data.constants';
import { GameContentStore } from '../content/game-content.store';
import { GameSaveState, InventoryCard, PlotSlot, SeasonId } from '../models/game-save.models';

export type CloudSyncStatus = 'idle' | 'syncing' | 'synced' | 'conflict' | 'offline' | 'error';

export interface SaveConflictSummary {
  year: number;
  week: number;
  seasonId: SeasonId;
  seasonLabel: string;
  seasonIcon: string;
  completedQuests: number;
  updatedAt: number;
}

export interface SyncConflictState {
  direction: 'read' | 'write';
  localState: GameSaveState;
  remoteState: GameSaveState;
  localSummary: SaveConflictSummary;
  remoteSummary: SaveConflictSummary;
}

const SYNC_READ_COOLDOWN_MS = 60_000;
const SYNC_WRITE_DEBOUNCE_MS = 6_000;
const DEVICE_ID_KEY = 'cropycle_device_id_v1';

type FirestoreLiteModule = typeof import('firebase/firestore/lite');

/**
 * Firebase Auth (Google Sign-In) + Firestore Lite quota-optimized Auto-Sync service.
 * Dynamically imports Firebase SDKs so initial route paint is never blocked and
 * guest players never download Firestore.
 * Strictly conforms to firestore.rules: users/{uid}/saves/cropycle with
 * { meta, run, savedAt, deviceId, schemaVersion: 1 }.
 */
@Injectable({ providedIn: 'root' })
export class CloudSyncService {
  private readonly destroyRef = inject(DestroyRef);
  private readonly content = inject(GameContentStore);

  private app: FirebaseApp | null = null;
  private auth: Auth | null = null;
  private db: Firestore | null = null;
  private firestoreMod: FirestoreLiteModule | null = null;
  private authInitPromise: Promise<Auth | null> | null = null;
  private firestoreInitPromise: Promise<Firestore | null> | null = null;
  private initialized = false;
  private listenersAttached = false;

  private readonly _user = signal<User | null>(null);
  private readonly _status = signal<CloudSyncStatus>('idle');
  private readonly _lastCloudSyncAt = signal<number | null>(null);
  private readonly _errorMessage = signal<string | null>(null);
  private readonly _pendingConflict = signal<SyncConflictState | null>(null);

  readonly user = this._user.asReadonly();
  readonly status = this._status.asReadonly();
  readonly lastCloudSyncAt = this._lastCloudSyncAt.asReadonly();
  readonly errorMessage = this._errorMessage.asReadonly();
  readonly pendingConflict = this._pendingConflict.asReadonly();
  readonly isSignedIn = computed(() => this._user() !== null);

  private lastReadAt = 0;
  private lastSyncedHash: string | null = null;
  private profileSyncedForUid: string | null = null;
  private dirty = false;
  private writeTimer: ReturnType<typeof setTimeout> | null = null;

  private getStateFn: (() => GameSaveState | null) | null = null;
  private applyCloudStateFn: ((state: GameSaveState) => Promise<void>) | null = null;

  init(
    getState: () => GameSaveState | null,
    applyCloudState: (state: GameSaveState) => Promise<void>,
  ): void {
    this.getStateFn = getState;
    this.applyCloudStateFn = applyCloudState;

    if (this.initialized) return;
    this.initialized = true;

    this.attachLifecycleListeners();
    void this.ensureAuth();
  }

  private attachLifecycleListeners(): void {
    if (this.listenersAttached) return;
    this.listenersAttached = true;

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void this.pullOrPush(false);
      } else if (document.visibilityState === 'hidden' && this.dirty) {
        void this.pushNow(false);
      }
    };

    const onOnline = () => {
      void this.pullOrPush(false);
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('online', onOnline);

    this.destroyRef.onDestroy(() => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('online', onOnline);
      if (this.writeTimer) {
        clearTimeout(this.writeTimer);
        this.writeTimer = null;
      }
    });
  }

  private async ensureAuth(): Promise<Auth | null> {
    if (this.auth) return this.auth;
    if (this.authInitPromise) return this.authInitPromise;

    this.authInitPromise = (async () => {
      try {
        const [{ getApps, initializeApp }, { getAuth, onAuthStateChanged }] = await Promise.all([
          import('firebase/app'),
          import('firebase/auth'),
        ]);

        this.app = getApps().length > 0 ? getApps()[0] : initializeApp(FIREBASE_CONFIG);
        this.auth = getAuth(this.app);

        onAuthStateChanged(this.auth, async (user) => {
          this._user.set(user);
          this._errorMessage.set(null);
          if (user) {
            await this.pullOrPush(true);
          } else {
            this._pendingConflict.set(null);
            this._status.set('idle');
            this.lastSyncedHash = null;
            this.profileSyncedForUid = null;
          }
        });

        return this.auth;
      } catch (err) {
        this._status.set('error');
        this._errorMessage.set(err instanceof Error ? err.message : 'Firebase init failed');
        this.authInitPromise = null;
        return null;
      }
    })();

    return this.authInitPromise;
  }

  private async ensureFirestore(): Promise<{ db: Firestore; mod: FirestoreLiteModule } | null> {
    if (this.db && this.firestoreMod) {
      return { db: this.db, mod: this.firestoreMod };
    }

    const auth = await this.ensureAuth();
    if (!auth || !this.app) return null;

    if (!this.firestoreInitPromise) {
      this.firestoreInitPromise = (async () => {
        try {
          const mod = await import('firebase/firestore/lite');
          this.firestoreMod = mod;
          this.db = mod.getFirestore(this.app!);
          return this.db;
        } catch (err) {
          this._status.set('error');
          this._errorMessage.set(
            err instanceof Error ? err.message : 'Firestore Lite init failed',
          );
          this.firestoreInitPromise = null;
          return null;
        }
      })();
    }

    const db = await this.firestoreInitPromise;
    return db && this.firestoreMod ? { db, mod: this.firestoreMod } : null;
  }

  async signInWithGoogle(): Promise<boolean> {
    if (!this.initialized) {
      this.init(
        this.getStateFn ?? (() => null),
        this.applyCloudStateFn ?? (async () => undefined),
      );
    }

    const auth = await this.ensureAuth();
    if (!auth) return false;

    this._errorMessage.set(null);
    try {
      const { GoogleAuthProvider, signInWithPopup } = await import('firebase/auth');
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
      return true;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/unauthorized-domain') {
        this._errorMessage.set(
          'โดเมนนี้ยังไม่ได้เพิ่มใน Firebase Console → Authentication → Authorized domains',
        );
      } else if (code !== 'auth/popup-closed-by-user') {
        this._errorMessage.set(`เข้าสู่ระบบไม่สำเร็จ (${code || 'unknown'})`);
      }
      return false;
    }
  }

  async signOutUser(): Promise<boolean> {
    if (!this.auth) return false;
    if (this.dirty) {
      await this.pushNow(false);
      if (this._pendingConflict()) {
        return false;
      }
    }
    const { signOut } = await import('firebase/auth');
    await signOut(this.auth);
    return true;
  }

  markDirtyAndSchedule(): void {
    this.dirty = true;
    if (!this._user() || this._pendingConflict()) return;
    if (this.writeTimer) clearTimeout(this.writeTimer);
    this.writeTimer = setTimeout(() => {
      void this.pushNow(false);
    }, SYNC_WRITE_DEBOUNCE_MS);
  }

  /**
   * Sync Read:
   * - No remote doc -> keep local as-is.
   * - Remote newer (cloudAt > localAt) -> overwrite local immediately.
   * - Remote older (cloudAt < localAt) -> prompt user to choose Local or Remote.
   */
  async pullOrPush(forceRead = false): Promise<void> {
    const user = this._user();
    if (!user) return;
    if (!forceRead && this._pendingConflict()) return;
    if (!navigator.onLine) {
      this._status.set('offline');
      return;
    }

    const now = Date.now();
    if (!forceRead && now - this.lastReadAt < SYNC_READ_COOLDOWN_MS) return;

    const fs = await this.ensureFirestore();
    if (!fs) return;

    this._status.set('syncing');
    this.lastReadAt = now;

    try {
      void this.syncUserProfile(fs, user);
      const ref = fs.mod.doc(fs.db, 'users', user.uid, 'saves', 'cropycle');
      const snap = await fs.mod.getDoc(ref);
      const localState = this.getStateFn?.() ?? null;
      const localAt = localState ? Date.parse(localState.updatedAt) || 0 : 0;

      if (!snap.exists()) {
        // No remote data: keep local save without overwriting or prompting
        this._pendingConflict.set(null);
        this._lastCloudSyncAt.set(Date.now());
        this._status.set('synced');
        this._errorMessage.set(null);
        return;
      }

      const cloud = snap.data() as {
        meta?: Record<string, unknown>;
        run?: Record<string, unknown>;
        savedAt?: number;
      };
      const cloudAt = Number(cloud.savedAt ?? 0);
      const hydrated = cloud.run
        ? this.hydrateFromCloudDoc(cloud.meta ?? {}, cloud.run, cloudAt)
        : null;

      if (hydrated && (!localState || cloudAt > localAt)) {
        // Remote is newer (or no local state): overwrite local immediately
        await this.applyRemoteState(hydrated);
        return;
      }

      if (localState && hydrated && cloudAt < localAt) {
        // Remote is older: skip prompt if content is identical, otherwise ask user
        if (this.computeHash(localState) === this.computeHash(hydrated)) {
          this.lastSyncedHash = this.computeHash(localState);
          this.dirty = false;
          this._pendingConflict.set(null);
          this._lastCloudSyncAt.set(Date.now());
          this._status.set('synced');
          this._errorMessage.set(null);
          return;
        }
        this.openConflict('read', localState, localAt, hydrated, cloudAt);
        return;
      }

      // Same timestamp (or unhydratable cloud doc): treat as synced
      if (localState) {
        this.lastSyncedHash = this.computeHash(localState);
      }
      this.dirty = false;
      this._pendingConflict.set(null);
      this._lastCloudSyncAt.set(Date.now());
      this._status.set('synced');
      this._errorMessage.set(null);
    } catch (err) {
      this._status.set('error');
      this._errorMessage.set(
        err instanceof Error ? err.message : 'ไม่สามารถซิงก์ข้อมูลจาก Firestore ได้',
      );
    }
  }

  /**
   * Sync Write:
   * - No remote doc OR remote older/equal (cloudAt <= localAt) -> overwrite remote immediately.
   * - Remote newer (cloudAt > localAt) -> prompt user to choose Local or Remote.
   */
  async pushNow(force = false, skipConflictCheck = false, minSavedAt?: number): Promise<boolean> {
    const user = this._user();
    const state = this.getStateFn?.() ?? null;
    if (!user || !state) return false;
    if (!skipConflictCheck && this._pendingConflict()) return false;

    if (!navigator.onLine) {
      this._status.set('offline');
      return false;
    }

    if (this.writeTimer) {
      clearTimeout(this.writeTimer);
      this.writeTimer = null;
    }

    const hash = this.computeHash(state);
    if (!force && hash === this.lastSyncedHash) {
      this.dirty = false;
      this._status.set('synced');
      return true;
    }

    const fs = await this.ensureFirestore();
    if (!fs) return false;

    this._status.set('syncing');
    try {
      const ref = fs.mod.doc(fs.db, 'users', user.uid, 'saves', 'cropycle');
      const localAt = Math.max(1, Math.floor(Date.parse(state.updatedAt) || Date.now()));

      if (!skipConflictCheck) {
        const snap = await fs.mod.getDoc(ref);
        if (snap.exists()) {
          const cloud = snap.data() as {
            meta?: Record<string, unknown>;
            run?: Record<string, unknown>;
            savedAt?: number;
          };
          const cloudAt = Number(cloud.savedAt ?? 0);
          if (cloudAt > localAt && cloud.run) {
            const hydrated = this.hydrateFromCloudDoc(cloud.meta ?? {}, cloud.run, cloudAt);
            if (hydrated && this.computeHash(hydrated) !== hash) {
              this.openConflict('write', state, localAt, hydrated, cloudAt);
              return false;
            }
          }
        }
      }

      const savedAt = Math.max(1, Math.floor(minSavedAt ?? localAt));
      const payload = this.buildFirestorePayload(state, savedAt);
      await fs.mod.setDoc(ref, payload);

      this.lastSyncedHash = hash;
      this.dirty = false;
      this._pendingConflict.set(null);
      this._lastCloudSyncAt.set(Date.now());
      this._status.set('synced');
      this._errorMessage.set(null);
      return true;
    } catch (err) {
      this._status.set('error');
      this._errorMessage.set(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกข้อมูลขึ้น Firestore ได้',
      );
      return false;
    }
  }

  async resolveConflict(choice: 'local' | 'remote'): Promise<boolean> {
    const conflict = this._pendingConflict();
    if (!conflict) return true;

    this._pendingConflict.set(null);

    if (choice === 'remote') {
      await this.applyRemoteState(conflict.remoteState);
      return true;
    }

    const nextSavedAt = Math.max(
      Date.now(),
      conflict.remoteSummary.updatedAt + 1,
      conflict.localSummary.updatedAt,
    );
    const ok = await this.pushNow(true, true, nextSavedAt);
    if (!ok) {
      // Restore conflict modal if the forced write failed (e.g. went offline)
      this._pendingConflict.set(conflict);
      this._status.set('conflict');
    }
    return ok;
  }

  private async applyRemoteState(remoteState: GameSaveState): Promise<void> {
    if (this.applyCloudStateFn) {
      await this.applyCloudStateFn(remoteState);
    }
    this.lastSyncedHash = this.computeHash(remoteState);
    this.dirty = false;
    this._pendingConflict.set(null);
    this._lastCloudSyncAt.set(Date.now());
    this._status.set('synced');
    this._errorMessage.set(null);
  }

  private openConflict(
    direction: 'read' | 'write',
    localState: GameSaveState,
    localAt: number,
    remoteState: GameSaveState,
    cloudAt: number,
  ): void {
    this._pendingConflict.set({
      direction,
      localState,
      remoteState,
      localSummary: this.buildSaveSummary(localState, localAt),
      remoteSummary: this.buildSaveSummary(remoteState, cloudAt),
    });
    this._status.set('conflict');
    this._errorMessage.set(null);
  }

  private buildSaveSummary(state: GameSaveState, updatedAtMs: number): SaveConflictSummary {
    const seasons = this.content.bundle()?.seasons ?? [];
    const seasonMeta = seasons.find((s) => s.id === state.season) ?? seasons[0];
    const otq = state.flags?.oneTimeQuests;
    const completedSeasonal = otq?.completedSeasonalMissionIds?.length ?? 0;
    const completedChains = Object.values(otq?.questChainProgress ?? {}).reduce(
      (sum, count) => sum + Math.max(0, Number(count) || 0),
      0,
    );
    const completedShorts = otq?.completedShortQuestIds?.length ?? 0;

    return {
      year: state.year ?? 1,
      week: state.week ?? 1,
      seasonId: seasonMeta?.id ?? state.season ?? 'summer',
      seasonLabel: seasonMeta?.th ?? state.season ?? 'ฤดูร้อน',
      seasonIcon: seasonMeta?.icon ?? '☀️',
      completedQuests: completedSeasonal + completedChains + completedShorts,
      updatedAt: updatedAtMs,
    };
  }

  private async syncUserProfile(
    fs: { db: Firestore; mod: FirestoreLiteModule },
    user: User,
  ): Promise<void> {
    if (this.profileSyncedForUid === user.uid) return;
    try {
      const profileRef = fs.mod.doc(fs.db, 'users', user.uid);
      await fs.mod.setDoc(profileRef, {
        uid: user.uid,
        email: (user.email ?? '').slice(0, 120),
        displayName: (user.displayName ?? '').slice(0, 100),
        photoURL: (user.photoURL ?? '').slice(0, 500),
        lastSeenAt: Date.now(),
      });
      this.profileSyncedForUid = user.uid;
    } catch {
      // Non-fatal: save sync must keep working even if profile rules aren't deployed yet
    }
  }

  // =========================================================================
  // Firestore Schema Adapter (100% compatible with firestore.rules v1)
  // =========================================================================

  private buildFirestorePayload(state: GameSaveState, savedAt: number) {
    return {
      meta: {
        cycle: state.year,
        victories: state.flags.oneTimeQuests.victories,
        bestAssetValue: state.flags.oneTimeQuests.bestAssetValue,
        npcHearts: state.flags.npcFavor,
        questProgress: state.flags.oneTimeQuests.questChainProgress,
        completedShortQuestIds: state.flags.oneTimeQuests.completedShortQuestIds,
        completedSeasonalMissionIds: state.flags.oneTimeQuests.completedSeasonalMissionIds ?? [],
        failedSeasonalMissionIds: state.flags.oneTimeQuests.failedSeasonalMissionIds ?? [],
        unlockedUpgrades: state.flags.oneTimeQuests.unlockedUpgrades,
        tutorialDone: state.flags.world.tutorialDone,
        tutorialRewardClaimed: state.flags.world.tutorialRewardClaimed,
      },
      run: {
        saveId: state.saveId,
        year: state.year,
        season: state.season,
        week: state.week,
        inventory: state.inventory,
        plots: state.plots,
        tools: state.tools,
        marketStock: state.marketStock,
        villageVisitors: state.villageVisitors,
        shortQuests: state.shortQuests,
        seasonalMission: state.seasonalMission ?? null,
        flags: state.flags,
        activeBroadcasts: state.activeBroadcasts,
        activeScene: state.activeScene,
        phase: state.phase,
        updatedAt: new Date(savedAt).toISOString(),
        version: state.version,
      },
      savedAt,
      deviceId: this.getDeviceId(),
      schemaVersion: 1,
    };
  }

  private hydrateFromCloudDoc(
    meta: Record<string, unknown>,
    run: Record<string, unknown>,
    savedAt: number,
  ): GameSaveState | null {
    // Native Angular GameSaveState format
    if (Array.isArray(run['plots']) && run['flags']) {
      return {
        ...(run as unknown as GameSaveState),
        updatedAt: new Date(savedAt).toISOString(),
      };
    }

    // Legacy prototype save migration (meta + run with turn/stations/hand)
    const bundle = this.content.bundle();
    const seasons = bundle?.seasons ?? [];
    const cards = bundle?.cards ?? {};
    const week = Number(run['turn'] ?? 1);
    const seasonIdx = Math.min(
      3,
      Math.max(0, Math.floor((week - 1) / GAME_CONSTANTS.WEEKS_PER_SEASON)),
    );
    const season: SeasonId = seasons[seasonIdx]?.id ?? 'summer';

    const legacyStations = Array.isArray(run['stations'])
      ? (run['stations'] as Array<{
          uid?: string;
          cardId?: string;
          job?: {
            recipeId: string;
            outputId: string;
            qty: number;
            remaining: number;
            total: number;
          } | null;
        }>)
      : [];

    const plots: PlotSlot[] = legacyStations.map((st, idx) => {
      const stationId = st.cardId ?? 'farm_plot';
      return {
        id: st.uid ?? `plot-${idx + 1}`,
        stationId,
        kind: stationId === 'farm_plot' || stationId === 'greenhouse' ? 'crop' : 'tool_station',
        job: st.job
          ? {
              recipeId: st.job.recipeId,
              outputId: st.job.outputId,
              qty: st.job.qty,
              remainingWeeks: st.job.remaining,
              totalWeeks: st.job.total,
              quality: 'normal',
            }
          : null,
      };
    });

    const legacyHand = Array.isArray(run['hand'])
      ? (run['hand'] as Array<{ uid?: string; cardId?: string; quality?: string }>)
      : [];

    const inventory: InventoryCard[] = legacyHand
      .filter((c) => !!c.cardId)
      .map((c, idx) => ({
        uid: c.uid ?? `card-${idx}`,
        cardId: c.cardId!,
        tier: cards[c.cardId!]?.tier ?? 1,
        quality: c.quality === 'silver' || c.quality === 'gold' ? c.quality : 'normal',
      }));

    const npcHearts = (meta['npcHearts'] as Record<string, number>) ?? {};

    return {
      saveId: 'default',
      year: Number(meta['cycle'] ?? 1),
      season,
      week,
      inventory,
      plots,
      tools: Array.isArray(run['tools']) ? (run['tools'] as string[]) : ['hoe'],
      marketStock: Array.isArray(run['marketStock'])
        ? (run['marketStock'] as Array<{ id?: string; cardId?: string; stockTag?: string }>).map(
            (m) => ({
              cardId: m.cardId ?? m.id ?? 'wheat_seed',
              stockTag: m.stockTag ?? 'เมล็ด',
            }),
          )
        : [],
      villageVisitors: Array.isArray(run['villageVisitors'])
        ? (run['villageVisitors'] as Array<'kamphon' | 'somsri' | 'tom' | 'mint'>)
        : ['kamphon', 'tom'],
      shortQuests: bundle ? generateShortQuestsForSeason(seasonIdx, bundle.shortQuestPool) : {},
      flags: {
        world: {
          foragedThisWeek: Boolean(run['foragedThisTurn']),
          lastSeasonNotified: season,
          activeFestivalId: null,
          tutorialStep:
            typeof run['tutorialStep'] === 'number' ? (run['tutorialStep'] as number) : null,
          tutorialDone: Boolean(meta['tutorialDone'] ?? true),
          tutorialRewardClaimed: Boolean(meta['tutorialRewardClaimed'] ?? true),
          seenIntro: true,
        },
        npcFavor: {
          kamphon: Number(npcHearts['kamphon'] ?? 0),
          somsri: Number(npcHearts['somsri'] ?? 0),
          tom: Number(npcHearts['tom'] ?? 0),
          mint: Number(npcHearts['mint'] ?? 0),
        },
        oneTimeQuests: {
          questChainProgress: (meta['questProgress'] as Record<string, number>) ?? {},
          completedShortQuestIds: Array.isArray(meta['completedShortQuestIds'])
            ? (meta['completedShortQuestIds'] as string[])
            : [],
          completedSeasonalMissionIds: Array.isArray(meta['completedSeasonalMissionIds'])
            ? (meta['completedSeasonalMissionIds'] as string[])
            : [],
          unlockedUpgrades: Array.isArray(meta['unlockedUpgrades'])
            ? (meta['unlockedUpgrades'] as string[])
            : [],
          victories: Number(meta['victories'] ?? 0),
          bestAssetValue: Number(meta['bestAssetValue'] ?? 0),
        },
      },
      activeBroadcasts: [],
      activeScene: run['activeTab'] === 'village' ? 'village' : 'farm',
      phase: 'playing',
      updatedAt: new Date(savedAt).toISOString(),
      version: GAME_CONSTANTS.SAVE_VERSION,
    };
  }

  private getDeviceId(): string {
    try {
      let id = localStorage.getItem(DEVICE_ID_KEY);
      if (!id) {
        id = 'dev_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
        localStorage.setItem(DEVICE_ID_KEY, id);
      }
      return id.slice(0, 64);
    } catch {
      return 'dev_ephemeral';
    }
  }

  private computeHash(state: GameSaveState): string {
    const str = JSON.stringify({
      y: state.year,
      w: state.week,
      s: state.season,
      inv: state.inventory,
      plots: state.plots,
      tools: state.tools,
      flags: state.flags,
      sq: state.shortQuests,
      phase: state.phase,
    });
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
  }
}
