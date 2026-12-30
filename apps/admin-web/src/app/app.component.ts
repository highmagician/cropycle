import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { resolveGameIconSrc } from '../../../game-web/src/app/core/constants/game-assets.constants';
import {
  GameContentBundle,
  GameContentEnv,
  resolveGameContentEnv,
} from '../../../game-web/src/app/core/content/game-content.api';

import { AdminUsersComponent } from './admin-users/admin-users.component';
import {
  ContentEditorComponent,
  ContentEditorSection,
} from './content-editor/content-editor.component';
import { SaveDebuggerComponent } from './debug-save/save-debugger.component';
import { AdminFirebaseService } from './services/admin-firebase.service';

type Tab = ContentEditorSection | 'debug' | 'admins';

const CONTENT_BUNDLE_URL = '/api/v1/content/bundle.json';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [FormsModule, ContentEditorComponent, SaveDebuggerComponent, AdminUsersComponent],
  styleUrl: './app.component.scss',
  templateUrl: './app.component.html',
})
export class AppComponent implements OnInit {
  readonly fb = inject(AdminFirebaseService);

  readonly tab = signal<Tab>('items');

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
    void this.loadContent();
  }

  onChangeEnv(env: GameContentEnv): void {
    if (
      this.contentDirty() &&
      !window.confirm('มีการแก้ไขที่ยังไม่บันทึกขึ้น Firestore ต้องการสลับ Environment หรือไม่?')
    ) {
      return;
    }
    this.contentEnv.set(env);
    void this.loadContent();
  }

  onBundleChange(next: GameContentBundle): void {
    this.bundle.set(next);
    this.contentDirty.set(true);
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
        this.contentDirty.set(false);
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
      this.contentDirty.set(false);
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

  iconSrc(keyOrEmoji?: string | null): string | null {
    return resolveGameIconSrc(keyOrEmoji);
  }
}
