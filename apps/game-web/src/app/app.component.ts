import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet],
  template: `<router-outlet />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppComponent {
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    if ('serviceWorker' in navigator) {
      // Unregister any old /play/-scoped worker so the unified root /sw.js controls cleanly
      void navigator.serviceWorker
        .getRegistrations()
        .then((regs) =>
          Promise.all(
            regs
              .filter((r) => r.scope.includes('/play'))
              .map((r) => r.unregister()),
          ),
        )
        .then(() => navigator.serviceWorker.register('/sw.js', { scope: '/' }))
        .catch(() => undefined);
    }

    // Suppress automatic install mini-infobar on landing page (manual Chrome menu Install still uses /manifest.webmanifest -> /play/farm)
    const blockLandingAutoPrompt = (event: Event) => {
      const path = this.document.location?.pathname ?? '/';
      if (!path.startsWith('/play')) {
        event.preventDefault();
      }
    };
    window.addEventListener('beforeinstallprompt', blockLandingAutoPrompt);

    this.destroyRef.onDestroy(() => {
      window.removeEventListener('beforeinstallprompt', blockLandingAutoPrompt);
    });
  }
}
