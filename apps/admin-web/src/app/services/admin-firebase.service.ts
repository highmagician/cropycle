import { Injectable, computed, signal } from '@angular/core';
import type { FirebaseApp } from 'firebase/app';
import type { Auth, User } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore/lite';
import { FIREBASE_CONFIG } from '../../../../game-web/src/app/core/constants/firebase.config';
import type {
  GameContentBundle,
  GameContentEnv,
} from '../../../../game-web/src/app/core/content/game-content.types';
import {
  buildCompactFirestoreSaveDoc,
  hydrateGameSave,
} from '../../../../game-web/src/app/core/engine/save-codec.helpers';
import type { GameSaveState } from '../../../../game-web/src/app/core/models/game-save.models';

export const BOOTSTRAP_OWNER_EMAIL = 'highmagician@gmail.com';

export type AdminRole = 'owner' | 'admin';
export type ResolvedAdminRole = AdminRole | 'none';

export interface LoadedGameContentDoc {
  env: GameContentEnv;
  bundle: GameContentBundle;
  updatedAt: number;
  updatedBy: string;
}

export interface PlayerProfileRecord {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  lastSeenAt: number;
}

export interface AdminMemberRecord {
  email: string;
  role: AdminRole;
  displayName: string;
  addedBy: string;
  updatedAt: number;
  isBootstrapOwner: boolean;
}

export interface LoadedCloudSave {
  uid: string;
  save: GameSaveState;
  savedAt: number;
  deviceId: string;
}

type FirestoreLiteModule = typeof import('firebase/firestore/lite');

@Injectable({ providedIn: 'root' })
export class AdminFirebaseService {
  private app: FirebaseApp | null = null;
  private auth: Auth | null = null;
  private db: Firestore | null = null;
  private firestoreMod: FirestoreLiteModule | null = null;
  private authInitPromise: Promise<Auth | null> | null = null;
  private firestoreInitPromise: Promise<Firestore | null> | null = null;

  private readonly _user = signal<User | null>(null);
  private readonly _role = signal<ResolvedAdminRole>('none');
  private readonly _authReady = signal(false);
  private readonly _authError = signal<string | null>(null);

  readonly user = this._user.asReadonly();
  readonly role = this._role.asReadonly();
  readonly authReady = this._authReady.asReadonly();
  readonly authError = this._authError.asReadonly();

  readonly isSignedIn = computed(() => this._user() !== null);
  readonly isOwner = computed(() => this._role() === 'owner');
  readonly isAdmin = computed(() => this._role() === 'owner' || this._role() === 'admin');

  async init(): Promise<void> {
    await this.ensureAuth();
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
          this._authError.set(null);
          if (user) {
            await this.refreshRole(user);
          } else {
            this._role.set('none');
          }
          this._authReady.set(true);
        });

        return this.auth;
      } catch (err) {
        this._authError.set(err instanceof Error ? err.message : 'Firebase init failed');
        this._authReady.set(true);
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
          this._authError.set(err instanceof Error ? err.message : 'Firestore init failed');
          this.firestoreInitPromise = null;
          return null;
        }
      })();
    }

    const db = await this.firestoreInitPromise;
    return db && this.firestoreMod ? { db, mod: this.firestoreMod } : null;
  }

  async signInWithGoogle(): Promise<boolean> {
    const auth = await this.ensureAuth();
    if (!auth) return false;
    this._authError.set(null);
    try {
      const { GoogleAuthProvider, signInWithPopup } = await import('firebase/auth');
      await signInWithPopup(auth, new GoogleAuthProvider());
      return true;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/unauthorized-domain') {
        this._authError.set(
          'โดเมนนี้ยังไม่ได้เพิ่มใน Firebase Console → Authentication → Authorized domains',
        );
      } else if (code !== 'auth/popup-closed-by-user') {
        this._authError.set(`เข้าสู่ระบบไม่สำเร็จ (${code || 'unknown'})`);
      }
      return false;
    }
  }

  async signOutUser(): Promise<void> {
    if (!this.auth) return;
    const { signOut } = await import('firebase/auth');
    await signOut(this.auth);
    this._role.set('none');
  }

  async refreshRole(user: User | null = this._user()): Promise<ResolvedAdminRole> {
    if (!user || !user.email || !user.emailVerified) {
      this._role.set('none');
      return 'none';
    }
    const email = user.email.trim().toLowerCase();
    if (email === BOOTSTRAP_OWNER_EMAIL) {
      this._role.set('owner');
      return 'owner';
    }
    const fs = await this.ensureFirestore();
    if (!fs) {
      this._role.set('none');
      return 'none';
    }
    try {
      const ref = fs.mod.doc(fs.db, 'admins', email);
      const snap = await fs.mod.getDoc(ref);
      if (snap.exists()) {
        const data = snap.data() as { role?: string };
        const role: ResolvedAdminRole =
          data.role === 'owner' ? 'owner' : data.role === 'admin' ? 'admin' : 'none';
        this._role.set(role);
        return role;
      }
    } catch {
      // No permission or doc missing
    }
    this._role.set('none');
    return 'none';
  }

  // =========================================================================
  // Player Profiles & Saves (Admin + Owner)
  // =========================================================================

  async listPlayers(): Promise<PlayerProfileRecord[]> {
    const fs = await this.ensureFirestore();
    if (!fs) throw new Error('Firestore ยังไม่พร้อมใช้งาน');
    const colRef = fs.mod.collection(fs.db, 'users');
    const snap = await fs.mod.getDocs(colRef);
    const list: PlayerProfileRecord[] = snap.docs.map((d) => {
      const data = d.data() as Partial<PlayerProfileRecord>;
      return {
        uid: data.uid ?? d.id,
        email: data.email ?? '',
        displayName: data.displayName ?? '',
        photoURL: data.photoURL ?? '',
        lastSeenAt: Number(data.lastSeenAt ?? 0),
      };
    });
    return list.sort((a, b) => b.lastSeenAt - a.lastSeenAt);
  }

  async loadPlayerSave(
    uid: string,
    bundle: GameContentBundle | null = null,
  ): Promise<LoadedCloudSave | null> {
    const cleanUid = uid.trim();
    if (!cleanUid) return null;
    const fs = await this.ensureFirestore();
    if (!fs) throw new Error('Firestore ยังไม่พร้อมใช้งาน');
    const ref = fs.mod.doc(fs.db, 'users', cleanUid, 'saves', 'cropycle');
    const snap = await fs.mod.getDoc(ref);
    if (!snap.exists()) return null;

    const data = snap.data() as {
      meta?: Record<string, unknown>;
      run?: Record<string, unknown>;
      savedAt?: number;
      deviceId?: string;
    };
    const savedAt = Number(data.savedAt ?? Date.now());
    const hydrated = hydrateGameSave(
      data.run ? { ...data.run, meta: data.meta ?? {} } : null,
      bundle,
    );
    if (!hydrated) {
      throw new Error('เซฟนี้เป็นฟอร์แมตเก่าที่ยังไม่รองรับการแก้ไขโดยตรงใน Admin');
    }
    const save: GameSaveState = {
      ...hydrated,
      updatedAt: new Date(savedAt).toISOString(),
    };
    return {
      uid: cleanUid,
      save,
      savedAt,
      deviceId: String(data.deviceId ?? ''),
    };
  }

  async savePlayerSave(uid: string, state: GameSaveState, savedAtMs: number): Promise<void> {
    const cleanUid = uid.trim();
    if (!cleanUid) throw new Error('กรุณาระบุ UID ผู้เล่น');
    const fs = await this.ensureFirestore();
    if (!fs) throw new Error('Firestore ยังไม่พร้อมใช้งาน');

    const ref = fs.mod.doc(fs.db, 'users', cleanUid, 'saves', 'cropycle');
    const payload = buildCompactFirestoreSaveDoc(state, savedAtMs, 'admin_web');
    await fs.mod.setDoc(ref, payload);
  }

  async deletePlayerSave(uid: string): Promise<void> {
    const cleanUid = uid.trim();
    if (!cleanUid) return;
    const fs = await this.ensureFirestore();
    if (!fs) throw new Error('Firestore ยังไม่พร้อมใช้งาน');
    const ref = fs.mod.doc(fs.db, 'users', cleanUid, 'saves', 'cropycle');
    await fs.mod.deleteDoc(ref);
  }

  // =========================================================================
  // Admin Roster Management (List: Admin+, Write: Owner only)
  // =========================================================================

  async listAdmins(): Promise<AdminMemberRecord[]> {
    const fs = await this.ensureFirestore();
    if (!fs) throw new Error('Firestore ยังไม่พร้อมใช้งาน');
    const colRef = fs.mod.collection(fs.db, 'admins');
    const snap = await fs.mod.getDocs(colRef);

    const byEmail = new Map<string, AdminMemberRecord>();
    for (const d of snap.docs) {
      const data = d.data() as Partial<AdminMemberRecord>;
      const email = (data.email ?? d.id).trim().toLowerCase();
      byEmail.set(email, {
        email,
        role: email === BOOTSTRAP_OWNER_EMAIL ? 'owner' : data.role === 'owner' ? 'owner' : 'admin',
        displayName: data.displayName ?? '',
        addedBy: data.addedBy ?? '',
        updatedAt: Number(data.updatedAt ?? 0),
        isBootstrapOwner: email === BOOTSTRAP_OWNER_EMAIL,
      });
    }

    if (!byEmail.has(BOOTSTRAP_OWNER_EMAIL)) {
      byEmail.set(BOOTSTRAP_OWNER_EMAIL, {
        email: BOOTSTRAP_OWNER_EMAIL,
        role: 'owner',
        displayName: 'Primary Owner',
        addedBy: 'system',
        updatedAt: 0,
        isBootstrapOwner: true,
      });
    }

    return Array.from(byEmail.values()).sort((a, b) => {
      if (a.isBootstrapOwner) return -1;
      if (b.isBootstrapOwner) return 1;
      if (a.role !== b.role) return a.role === 'owner' ? -1 : 1;
      return a.email.localeCompare(b.email);
    });
  }

  async upsertAdmin(emailRaw: string, role: AdminRole, displayName = ''): Promise<void> {
    const email = emailRaw.trim().toLowerCase();
    if (!email || !email.includes('@') || email.length < 3 || email.length > 120) {
      throw new Error('กรุณากรอกอีเมลให้ถูกต้อง');
    }
    if (email === BOOTSTRAP_OWNER_EMAIL && role !== 'owner') {
      throw new Error('ไม่สามารถลดระดับ Owner หลักได้');
    }
    const fs = await this.ensureFirestore();
    if (!fs) throw new Error('Firestore ยังไม่พร้อมใช้งาน');

    const addedBy = (this._user()?.email ?? BOOTSTRAP_OWNER_EMAIL).trim().toLowerCase().slice(0, 120);
    const ref = fs.mod.doc(fs.db, 'admins', email);
    await fs.mod.setDoc(ref, {
      email,
      role,
      displayName: displayName.trim().slice(0, 100),
      addedBy,
      updatedAt: Date.now(),
    });
  }

  async removeAdmin(emailRaw: string): Promise<void> {
    const email = emailRaw.trim().toLowerCase();
    if (email === BOOTSTRAP_OWNER_EMAIL) {
      throw new Error('ไม่สามารถลบ Owner หลักออกได้');
    }
    const fs = await this.ensureFirestore();
    if (!fs) throw new Error('Firestore ยังไม่พร้อมใช้งาน');
    const ref = fs.mod.doc(fs.db, 'admins', email);
    await fs.mod.deleteDoc(ref);
  }

  // =========================================================================
  // Game Content DB (`game_content/{stg|prod}`)
  // =========================================================================

  async loadGameContent(env: GameContentEnv): Promise<LoadedGameContentDoc | null> {
    const fs = await this.ensureFirestore();
    if (!fs) throw new Error('Firestore ยังไม่พร้อมใช้งาน');
    const ref = fs.mod.doc(fs.db, 'game_content', env);
    const snap = await fs.mod.getDoc(ref);
    if (!snap.exists()) return null;

    const data = snap.data() as {
      bundleJson?: unknown;
      updatedAt?: unknown;
      updatedBy?: unknown;
    };
    if (typeof data.bundleJson !== 'string' || !data.bundleJson) return null;
    const bundle = JSON.parse(data.bundleJson) as GameContentBundle;
    return {
      env,
      bundle,
      updatedAt: Number(data.updatedAt ?? 0),
      updatedBy: String(data.updatedBy ?? ''),
    };
  }

  async saveGameContent(env: GameContentEnv, bundle: GameContentBundle): Promise<number> {
    const user = this._user();
    if (!user || !this.isAdmin()) {
      throw new Error('ต้องเข้าสู่ระบบด้วยบัญชี Admin หรือ Owner ก่อนบันทึก Game Content');
    }
    const bundleJson = JSON.stringify(bundle);
    if (bundleJson.length < 2 || bundleJson.length > 500_000) {
      throw new Error(`ขนาด bundleJson (${bundleJson.length}) เกินขีดจำกัด 500,000 ตัวอักษร`);
    }
    const fs = await this.ensureFirestore();
    if (!fs) throw new Error('Firestore ยังไม่พร้อมใช้งาน');

    const updatedAt = Date.now();
    const ref = fs.mod.doc(fs.db, 'game_content', env);
    await fs.mod.setDoc(ref, {
      schemaVersion: 1,
      bundleJson,
      updatedAt,
      updatedBy: user.uid,
    });
    return updatedAt;
  }
}
