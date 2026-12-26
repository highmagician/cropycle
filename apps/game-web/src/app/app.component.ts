import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet],
  template: `<router-outlet />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppComponent {
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);

  private swRegistered = false;

  constructor() {
    this.syncPwaForUrl(this.router.url || this.document.location?.pathname || '/');

    const navSub = this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((event) => {
        this.syncPwaForUrl(event.urlAfterRedirects);
      });

    // Block install prompt on landing page (non-/play routes)
    const blockLandingInstall = (event: Event) => {
      const path = this.document.location?.pathname ?? '/';
      if (!path.startsWith('/play')) {
        event.preventDefault();
      }
    };
    window.addEventListener('beforeinstallprompt', blockLandingInstall);

    this.destroyRef.onDestroy(() => {
      navSub.unsubscribe();
      window.removeEventListener('beforeinstallprompt', blockLandingInstall);
    });
  }

  private syncPwaForUrl(url: string): void {
    const isPlayRoute = url.startsWith('/play');
    const head = this.document.head;
    const existingManifest = this.document.getElementById('pwa-manifest');
    const existingIosMeta = this.document.getElementById('pwa-ios-capable');

    if (isPlayRoute) {
      if (!existingManifest) {
        const link = this.document.createElement('link');
        link.id = 'pwa-manifest';
        link.rel = 'manifest';
        link.href = '/play/manifest.webmanifest';
        head.appendChild(link);
      }
      if (!existingIosMeta) {
        const meta = this.document.createElement('meta');
        meta.id = 'pwa-ios-capable';
        meta.name = 'apple-mobile-web-app-capable';
        meta.content = 'yes';
        head.appendChild(meta);
      }
      if (!this.swRegistered && 'serviceWorker' in navigator) {
        this.swRegistered = true;
        void navigator.serviceWorker
          .register('/play/sw.js', { scope: '/play/' })
          .catch(() => {
            this.swRegistered = false;
          });
      }
    } else {
      existingManifest?.remove();
      existingIosMeta?.remove();
    }
  }
}
