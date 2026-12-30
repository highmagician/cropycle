import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  AdminFirebaseService,
  AdminMemberRecord,
  AdminRole,
  BOOTSTRAP_OWNER_EMAIL,
} from '../services/admin-firebase.service';

@Component({
  selector: 'app-admin-users',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './admin-users.component.html',
  styleUrl: './admin-users.component.scss',
})
export class AdminUsersComponent implements OnInit {
  readonly fb = inject(AdminFirebaseService);

  readonly admins = signal<AdminMemberRecord[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly notice = signal<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Add form
  readonly newEmail = signal('');
  readonly newDisplayName = signal('');
  readonly newRole = signal<AdminRole>('admin');

  readonly bootstrapOwnerEmail = BOOTSTRAP_OWNER_EMAIL;

  private readonly dateFormatter = new Intl.DateTimeFormat('th-TH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  ngOnInit(): void {
    void this.fb.init();
  }

  async onSignIn(): Promise<void> {
    this.notice.set(null);
    const ok = await this.fb.signInWithGoogle();
    if (ok) {
      await this.fb.refreshRole();
    }
  }

  async onSignOut(): Promise<void> {
    await this.fb.signOutUser();
    this.admins.set([]);
    this.notice.set(null);
  }

  async loadAdmins(): Promise<void> {
    if (!this.fb.isAdmin()) return;
    this.loading.set(true);
    this.notice.set(null);
    try {
      this.admins.set(await this.fb.listAdmins());
      this.notice.set({ kind: 'ok', text: '☁️ โหลดรายชื่อ Admin จาก Firestore แล้ว' });
    } catch (err) {
      this.notice.set({
        kind: 'err',
        text: `โหลดรายชื่อ Admin ไม่สำเร็จ: ${err instanceof Error ? err.message : 'Permission denied'}`,
      });
    } finally {
      this.loading.set(false);
    }
  }

  async onAddAdmin(): Promise<void> {
    if (!this.fb.isOwner() || this.saving()) return;
    this.saving.set(true);
    this.notice.set(null);
    try {
      const email = this.newEmail().trim().toLowerCase();
      const role = this.newRole();
      const displayName = this.newDisplayName().trim();
      await this.fb.upsertAdmin(email, role, displayName);
      this.admins.update((list) => {
        const filtered = list.filter((m) => m.email !== email);
        return [
          ...filtered,
          {
            email,
            role,
            displayName,
            addedBy: (this.fb.user()?.email ?? BOOTSTRAP_OWNER_EMAIL).toLowerCase(),
            updatedAt: Date.now(),
            isBootstrapOwner: email === BOOTSTRAP_OWNER_EMAIL,
          },
        ];
      });
      this.newEmail.set('');
      this.newDisplayName.set('');
      this.newRole.set('admin');
      this.notice.set({ kind: 'ok', text: '✅ บันทึกสิทธิ์ Admin เรียบร้อยแล้ว' });
    } catch (err) {
      this.notice.set({
        kind: 'err',
        text: err instanceof Error ? err.message : 'เพิ่ม Admin ไม่สำเร็จ',
      });
    } finally {
      this.saving.set(false);
    }
  }

  async onChangeRole(member: AdminMemberRecord, role: AdminRole): Promise<void> {
    if (!this.fb.isOwner() || member.isBootstrapOwner || this.saving()) return;
    this.saving.set(true);
    this.notice.set(null);
    try {
      await this.fb.upsertAdmin(member.email, role, member.displayName);
      this.admins.update((list) =>
        list.map((m) => (m.email === member.email ? { ...m, role, updatedAt: Date.now() } : m)),
      );
      this.notice.set({
        kind: 'ok',
        text: `✅ เปลี่ยนระดับของ ${member.email} เป็น ${role === 'owner' ? 'Owner' : 'Admin'} แล้ว`,
      });
    } catch (err) {
      this.notice.set({
        kind: 'err',
        text: err instanceof Error ? err.message : 'เปลี่ยนระดับไม่สำเร็จ',
      });
    } finally {
      this.saving.set(false);
    }
  }

  async onRemoveAdmin(member: AdminMemberRecord): Promise<void> {
    if (!this.fb.isOwner() || member.isBootstrapOwner || this.saving()) return;
    if (!window.confirm(`ต้องการถอดสิทธิ์ Admin ของ "${member.email}" ใช่หรือไม่?`)) return;
    this.saving.set(true);
    this.notice.set(null);
    try {
      await this.fb.removeAdmin(member.email);
      this.admins.update((list) => list.filter((m) => m.email !== member.email));
      this.notice.set({ kind: 'ok', text: `🗑️ ลบ ${member.email} ออกจากรายชื่อ Admin แล้ว` });
    } catch (err) {
      this.notice.set({
        kind: 'err',
        text: err instanceof Error ? err.message : 'ลบไม่สำเร็จ',
      });
    } finally {
      this.saving.set(false);
    }
  }

  formatTime(ms: number): string {
    if (!ms) return 'ค่าเริ่มต้นระบบ';
    return this.dateFormatter.format(new Date(ms));
  }
}
