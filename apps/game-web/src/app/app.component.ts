import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet],
  template: `<router-outlet />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppComponent {
  constructor() {
    if ('serviceWorker' in navigator) {
      // Register root service worker immediately so Chrome WebAPK installability passes on first load
      void navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);

      // Clean up any legacy /play/-scoped worker in the background without delaying root SW registration
      void navigator.serviceWorker
        .getRegistrations()
        .then((regs) =>
          Promise.all(
            regs.filter((r) => r.scope.includes('/play')).map((r) => r.unregister()),
          ),
        )
        .catch(() => undefined);
    }
  }
}
