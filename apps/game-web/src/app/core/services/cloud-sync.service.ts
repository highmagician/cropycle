import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import type { FirebaseApp } from 'firebase/app';
import type { Auth, User } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore/lite';
import { FIREBASE_CONFIG } from '../constants/firebase.config';
import { GAME_CONSTANTS } from '../constants/game-data.constants';
import { GameContentStore } from '../content/game-content.store';
import {
  buildCompactFirestoreSaveDoc,
  hydrateGameSave,
  markLocalSaveClean,
  readLocalSaveEnvelope,
} from '../engine/save-codec.helpers';
import { GameSaveState } from '../models/game-save.models';

export type CloudSyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

/** 15-minute periodic backup interval (Spark-plan friendly) */
export const SYNC_BACKUP_INTERVAL_MS = 15 * 60 * 1000;

type FirestoreLiteModule = typeof import('firebase/firestore/lite');

/**
 * Spark-plan-friendly Firebase Auth (Google Sign-In) + Firestore Lite Backup/Sync service.
 *
 * Architecture:
 * - `localStorage` is the primary store (written immediately on every action with
 *   `{ state, localUpdatedAt, dirty: true }`).
 * - Pull: executes a SINGLE `getDoc` on a new browser session or explicit re-login
 *   (guarded against duplicate calls on route changes, re-mounts, or auth flickers).
 *   Applies the newer cloud state unless `localStorage` has `dirty === true`, in which
 *   case unsynced local progress is preserved.
 * - Push: runs on a 15-minute `setInterval` timer and ONLY calls `setDoc` when BOTH
 *   `dirty === true` AND `document.visibilityState === 'visible'`.
 * - No `onSnapshot` listeners, no per-action writes, no `beforeunload`/`pagehide`/`sendBeacon`.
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

  private readonly _user = signal<User | null>(null);
  private readonly _status = signal<CloudSyncStatus>('idle');
  private readonly _lastCloudSyncAt = signal<number | null>(null);
  private readonly _errorMessage = signal<string | null>(null);
  private readonly _isDirty = signal<boolean>(false);

  readonly user = this._user.asReadonly();
  readonly status = this._status.asReadonly();
  readonly lastCloudSyncAt = this._lastCloudSyncAt.asReadonly();
  readonly errorMessage = this._errorMessage.asReadonly();
  readonly isDirty = this._isDirty.asReadonly();
  readonly isSignedIn = computed(() => this._user() !== null);

  private saveId = 'default';
  private pulledSessionUid: string | null = null;
  private pullInFlight: Promise<void> | null = null;
  private profileSyncedForUid: string | null = null;
  private backupIntervalId: ReturnType<typeof setInterval> | null = null;

  private getStateFn: (() => GameSaveState | null) | null = null;
  private applyCloudStateFn: ((state: GameSaveState) => Promise<void>) | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.stopBackupTimer();
    });
  }

  init(
    getState: () => GameSaveState | null,
    applyCloudState: (state: GameSaveState) => Promise<void>,
    saveId = 'default',
  ): void {
    this.getStateFn = getState;
    this.applyCloudStateFn = applyCloudState;
    this.saveId = saveId;

    // Seed dirty state from persisted localStorage envelope
    const env = readLocalSaveEnvelope(this.storageKey());
    this._isDirty.set(Boolean(env?.dirty));

    if (this.initialized) return;
    this.initialized = true;

    void this.ensureAuth();
  }

  private storageKey(): string {
    return `${GAME_CONSTANTS.STORAGE_PREFIX}${this.saveId}`;
  }

  private startBackupTimer(): void {
    if (this.backupIntervalId !== null) return;
    this.backupIntervalId = setInterval(() => {
      void this.runScheduledBackup();
    }, SYNC_BACKUP_INTERVAL_MS);
  }

  private stopBackupTimer(): void {
    if (this.backupIntervalId !== null) {
      clearInterval(this.backupIntervalId);
      this.backupIntervalId = null;
    }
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
            this.startBackupTimer();
            // Guard: execute at most ONE getDoc pull per browser session for this UID
            if (this.pulledSessionUid !== user.uid) {
              this.pulledSessionUid = user.uid;
              await this.pullFromCloud();
            }
          } else {
            this.stopBackupTimer();
            this.pulledSessionUid = null;
            this.profileSyncedForUid = null;
            this._status.set('idle');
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
        this.saveId,
      );
    }

    const auth = await this.ensureAuth();
    if (!auth) return false;

    this._errorMessage.set(null);
    // Explicit re-login should perform a fresh single getDoc pull
    this.pulledSessionUid = null;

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

  async signOutUser(): Promise<void> {
    this.stopBackupTimer();
    this.pulledSessionUid = null;
    this.profileSyncedForUid = null;
    if (!this.auth) return;
    const { signOut } = await import('firebase/auth');
    await signOut(this.auth);
    this._status.set('idle');
  }

  /**
   * Called after every player action (once localStorage has already been updated).
   * Intentionally does NOT write to Firestore — only marks local state dirty for the
   * 15-minute periodic backup timer.
   */
  markDirty(): void {
    this._isDirty.set(true);
  }

  /**
   * Checks both in-memory flag and persisted localStorage envelope to determine
   * whether unsynced local changes exist.
   */
  private isLocalDirty(): boolean {
    if (this._isDirty()) return true;
    const env = readLocalSaveEnvelope(this.storageKey());
    if (env?.dirty) {
      this._isDirty.set(true);
      return true;
    }
    return false;
  }

  /**
   * Periodic 15-minute backup tick.
   * Strictly gated on BOTH `dirty === true` AND `document.visibilityState === 'visible'`.
   */
  async runScheduledBackup(): Promise<boolean> {
    if (!this._user()) return false;
    if (!this.isLocalDirty()) return false;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
      return false;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this._status.set('offline');
      return false;
    }
    return this.pushNow(false);
  }

  /**
   * Pull Flow (Single `getDoc` on new browser session or explicit re-login):
   * - Compares Firestore `savedAt` against `localStorage.localUpdatedAt`.
   * - Preserves local state when `localStorage.dirty === true` so unsynced local
   *   progress is never silently overwritten.
   * - Applies cloud state when `!dirty` and Firestore is newer.
   */
  async pullFromCloud(): Promise<void> {
    if (this.pullInFlight) return this.pullInFlight;

    const user = this._user();
    if (!user) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this._status.set('offline');
      return;
    }

    this.pullInFlight = (async () => {
      const fs = await this.ensureFirestore();
      if (!fs) return;

      this._status.set('syncing');
      try {
        void this.syncUserProfile(fs, user);

        const ref = fs.mod.doc(fs.db, 'users', user.uid, 'saves', 'cropycle');
        const snap = await fs.mod.getDoc(ref);

        const localEnv = readLocalSaveEnvelope(this.storageKey());
        const localUpdatedAt = localEnv?.localUpdatedAt ?? 0;
        const localDirty = Boolean(localEnv?.dirty || this._isDirty());

        if (!snap.exists()) {
          this._status.set('synced');
          this._errorMessage.set(null);
          return;
        }

        const cloud = snap.data() as {
          meta?: Record<string, unknown>;
          run?: Record<string, unknown>;
          savedAt?: number;
        };
        const cloudUpdatedAt = Number(cloud.savedAt ?? 0);

        // Preserve unsynced local progress rather than silently wiping it
        if (localDirty) {
          this._isDirty.set(true);
          this._status.set('synced');
          this._errorMessage.set(null);
          return;
        }

        if (cloud.run && (!localEnv || cloudUpdatedAt > localUpdatedAt)) {
          const hydrated = hydrateGameSave(
            { ...cloud.run, meta: cloud.meta ?? {} },
            this.content.bundle(),
          );
          if (hydrated && this.applyCloudStateFn) {
            await this.applyCloudStateFn({
              ...hydrated,
              updatedAt: new Date(cloudUpdatedAt || Date.now()).toISOString(),
            });
            this._isDirty.set(false);
          }
        }

        this._lastCloudSyncAt.set(Date.now());
        this._status.set('synced');
        this._errorMessage.set(null);
      } catch (err) {
        this._status.set('error');
        this._errorMessage.set(
          err instanceof Error ? err.message : 'ไม่สามารถโหลดข้อมูลจาก Firestore ได้',
        );
      } finally {
        this.pullInFlight = null;
      }
    })();

    return this.pullInFlight;
  }

  /**
   * Direct last-write-wins push to Firestore (`setDoc` only — no pre-write `getDoc`).
   * Resets `dirty = false` and updates stored timestamp upon success.
   */
  async pushNow(force = false): Promise<boolean> {
    const user = this._user();
    const state = this.getStateFn?.() ?? null;
    if (!user || !state) return false;

    if (!force && !this.isLocalDirty()) {
      this._status.set('synced');
      return true;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this._status.set('offline');
      return false;
    }

    const fs = await this.ensureFirestore();
    if (!fs) return false;

    this._status.set('syncing');
    try {
      void this.syncUserProfile(fs, user);

      const ref = fs.mod.doc(fs.db, 'users', user.uid, 'saves', 'cropycle');
      const savedAt = Math.max(1, Math.floor(Date.parse(state.updatedAt) || Date.now()));
      const payload = buildCompactFirestoreSaveDoc(state, savedAt, 'web');
      await fs.mod.setDoc(ref, payload);

      markLocalSaveClean(this.storageKey(), savedAt);
      this._isDirty.set(false);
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

  /**
   * Manual "Sync Now" action from the Main Menu:
   * pushes if local has unsynced changes, otherwise pulls latest from Firestore.
   */
  async syncNow(): Promise<void> {
    if (this.isLocalDirty()) {
      await this.pushNow(true);
    } else {
      await this.pullFromCloud();
    }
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
      // Non-fatal: save sync must keep working independently of profile doc
    }
  }
}
