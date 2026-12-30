import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { resolveGameIconSrc } from '../../../game-web/src/app/core/constants/game-assets.constants';
import {
  GameContentBundle,
  GameContentEnv,
  resolveGameContentEnv,
} from '../../../game-web/src/app/core/content/game-content.types';

import { AdminUsersComponent } from './admin-users/admin-users.component';
import {
  ContentEditorComponent,
  ContentEditorSection,
} from './content-editor/content-editor.component';
import { SaveDebuggerComponent } from './debug-save/save-debugger.component';
import { ItemTreeComponent, TreeFocusTarget } from './item-tree/item-tree.component';
import { AdminFirebaseService } from './services/admin-firebase.service';

type Tab = ContentEditorSection | 'tree' | 'debug' | 'admins';

const CONTENT_BUNDLE_URL = '/api/v1/content/bundle.json';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    FormsModule,
    ContentEditorComponent,
    ItemTreeComponent,
    SaveDebuggerComponent,
    AdminUsersComponent,
  ],
  styleUrl: './app.component.scss',
  templateUrl: './app.component.html',
})
export class AppComponent implements OnInit {
  readonly fb = inject(AdminFirebaseService);

  readonly tab = signal<Tab>('items');
  readonly editCardTarget = signal<string | null>(null);
  readonly editRecipeTarget = signal<string | null>(null);
  readonly treeFocus = signal<TreeFocusTarget | null>(null);

  readonly contentEnv = signal<GameContentEnv>(resolveGameContentEnv());
  readonly contentSource = signal<'firestore' | 'static' | null>(null);
  readonly contentUpdatedAt = signal<number | null>(null);
  readonly contentDirty = signal(false);
  readonly contentNotice = signal<string | null>(null);
  readonly publishing = signal(false);

  readonly bundle = signal<GameContentBundle | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    void this.fb.init();
    void this.loadStaticBundle();
  }

  selectTab(next: Tab): void {
    this.editCardTarget.set(null);
    this.editRecipeTarget.set(null);
    this.tab.set(next);
  }

  onEditItemFromTree(cardId: string): void {
    this.editRecipeTarget.set(null);
    this.editCardTarget.set(cardId);
    this.tab.set('items');
  }

  onEditRecipeFromTree(recipeId: string): void {
    this.editCardTarget.set(null);
    this.editRecipeTarget.set(recipeId);
    this.tab.set('recipes');
  }

  onOpenItemTree(cardId: string): void {
    this.treeFocus.set({ kind: 'item', id: cardId });
    this.tab.set('tree');
  }

  onOpenRecipeTree(recipeId: string): void {
    this.treeFocus.set({ kind: 'recipe', id: recipeId });
    this.tab.set('tree');
  }

  onChangeEnv(env: GameContentEnv): void {
    if (
      this.contentDirty() &&
      !window.confirm('มีการแก้ไขที่ยังไม่บันทึกขึ้น Firestore ต้องการสลับ Environment หรือไม่?')
    ) {
      return;
    }
    this.contentEnv.set(env);
    this.contentNotice.set(
      `เลือก Environment: ${env.toUpperCase()} แล้ว — กด "☁️ โหลด ${env.toUpperCase()}" เพื่อดึงข้อมูลจาก Firestore`,
    );
  }

  onBundleChange(next: GameContentBundle): void {
    this.bundle.set(next);
    this.contentDirty.set(true);
  }

  /** Loads static /api/v1/content/bundle.json (0 Firestore reads). */
  async loadStaticBundle(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    this.contentNotice.set(null);
    try {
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
      this.contentDirty.set(false);
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'ไม่สามารถโหลด Static bundle ได้');
    } finally {
      this.loading.set(false);
    }
  }

  /** Explicitly loads game_content/{env} from Firestore on user click only. */
  async loadFromFirestore(): Promise<void> {
    if (
      this.contentDirty() &&
      !window.confirm('มีการแก้ไขที่ยังไม่บันทึก ต้องการโหลดทับจาก Firestore หรือไม่?')
    ) {
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.contentNotice.set(null);
    const env = this.contentEnv();
    try {
      const cloudDoc = await this.fb.loadGameContent(env);
      if (!cloudDoc) {
        this.contentNotice.set(
          `ℹ️ ยังไม่มีข้อมูลบน Firestore game_content/${env} (ตอนนี้แสดงข้อมูล Static อยู่ — กด "☁️ บันทึก ${env.toUpperCase()}" เพื่อ Seed ได้)`,
        );
        return;
      }
      this.bundle.set(cloudDoc.bundle);
      this.contentSource.set('firestore');
      this.contentUpdatedAt.set(cloudDoc.updatedAt);
      this.contentDirty.set(false);
      this.contentNotice.set(`☁️ โหลดข้อมูลจาก Firestore game_content/${env} เรียบร้อยแล้ว`);
    } catch (err) {
      this.contentNotice.set(
        `❌ โหลดจาก Firestore ไม่สำเร็จ: ${err instanceof Error ? err.message : 'Error'}`,
      );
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
      this.contentNotice.set('⛔ ต้องใช้บัญชี Admin หรือ Owner เพื่อบันทึก Game Content ขึ้น Firestore');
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
      this.contentDirty.set(false);
      this.contentNotice.set(`✅ บันทึกขึ้น Firestore game_content/${env} เรียบร้อยแล้ว`);
    } catch (err) {
      this.contentNotice.set(
        `❌ บันทึกไม่สำเร็จ: ${err instanceof Error ? err.message : 'Permission denied'}`,
      );
    } finally {
      this.publishing.set(false);
    }
  }

  /** Fetches static /api/v1/content/restore-bundle.json and overwrites Firestore game_content/{env}. */
  async restoreFromStaticToFirestore(): Promise<void> {
    if (this.publishing() || this.loading()) return;
    const env = this.contentEnv();
    if (!this.fb.isSignedIn()) {
      const ok = await this.fb.signInWithGoogle();
      if (!ok) return;
      await this.fb.refreshRole();
    }
    if (!this.fb.isAdmin()) {
      this.contentNotice.set('⛔ ต้องใช้บัญชี Admin หรือ Owner เพื่อ Restore Game Content ขึ้น Firestore');
      return;
    }
    if (
      !window.confirm(
        `ยืนยัน Restore ข้อมูลจาก Static Restore Bundle ไปทับ Firestore (game_content/${env})?\nข้อมูลเดิมบน Firestore ${env.toUpperCase()} จะถูกเขียนทับด้วยชุดข้อมูลพื้นฐานล่าสุดจาก Git`,
      )
    ) {
      return;
    }
    this.publishing.set(true);
    this.contentNotice.set(null);
    try {
      const res = await fetch('/api/v1/content/restore-bundle.json', {
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) {
        throw new Error(`โหลด restore-bundle.json ไม่สำเร็จ (HTTP ${res.status})`);
      }
      const restoreBundle = (await res.json()) as GameContentBundle;
      const updatedAt = await this.fb.saveGameContent(env, restoreBundle);
      this.bundle.set(restoreBundle);
      this.contentSource.set('firestore');
      this.contentUpdatedAt.set(updatedAt);
      this.contentDirty.set(false);
      this.contentNotice.set(
        `♻️ Restore จาก Static Restore Bundle ทับ Firestore game_content/${env} เรียบร้อยแล้ว`,
      );
    } catch (err) {
      this.contentNotice.set(
        `❌ Restore ไม่สำเร็จ: ${err instanceof Error ? err.message : 'Permission denied'}`,
      );
    } finally {
      this.publishing.set(false);
    }
  }

  iconSrc(keyOrEmoji?: string | null): string | null {
    return resolveGameIconSrc(keyOrEmoji);
  }
}
