import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { GAME_ASSETS } from '../../core/constants/game-assets.constants';
import { GameStateService } from '../../core/services/game-state.service';

@Component({
  selector: 'app-landing-page',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './landing-page.component.html',
  styleUrl: './landing-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LandingPageComponent implements OnInit {
  private readonly router = inject(Router);
  readonly store = inject(GameStateService);

  readonly heroBanner = GAME_ASSETS.BACKGROUNDS.landingHero;
  readonly grandpaPortrait = GAME_ASSETS.SPRITES.portraits.grandpa;
  readonly isSigningIn = signal<boolean>(false);

  ngOnInit(): void {
    // If launched as an installed PWA (including iOS Home Screen bookmarks), jump straight into the farm scene
    const isStandalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (isStandalone) {
      void this.router.navigate(['/play/farm'], { replaceUrl: true });
      return;
    }

    // Initialize Firebase Auth listener so returning signed-in users are recognized immediately
    void this.store.load('default');
  }

  async onGoogleSignIn(): Promise<void> {
    this.isSigningIn.set(true);
    try {
      const ok = await this.store.cloudSync.signInWithGoogle();
      if (ok) {
        void this.router.navigate(['/play/farm']);
      }
    } finally {
      this.isSigningIn.set(false);
    }
  }

  onContinueSignedIn(): void {
    void this.router.navigate(['/play/farm']);
  }

  onPlayAsGuest(): void {
    void this.router.navigate(['/play/farm']);
  }
}
