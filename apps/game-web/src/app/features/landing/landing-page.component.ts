import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { GAME_ASSETS } from '../../core/constants/game-assets.constants';

@Component({
  selector: 'app-landing-page',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './landing-page.component.html',
  styleUrl: './landing-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LandingPageComponent {
  private readonly router = inject(Router);

  readonly heroBg = GAME_ASSETS.BACKGROUNDS.farm.spring;
  readonly grandpaPortrait = GAME_ASSETS.SPRITES.portraits.grandpa;

  email = '';
  password = '';
  readonly authNotice = signal<string | null>(null);

  onLoginSubmit(): void {
    if (!this.email.trim() || !this.password.trim()) {
      this.authNotice.set('กรุณากรอกอีเมลและรหัสผ่าน หรือกดเล่นแบบผู้เยี่ยมชมด้านล่างได้เลย');
      return;
    }
    this.authNotice.set(
      'ระบบบัญชีสมาชิกกำลังอยู่ระหว่างเชื่อมต่อ — ตอนนี้คุณสามารถเข้าเล่นแบบผู้เยี่ยมชม (บันทึกในเครื่องอัตโนมัติ) ได้เลยครับ!',
    );
  }

  onPlayAsGuest(): void {
    void this.router.navigate(['/play/farm']);
  }
}
