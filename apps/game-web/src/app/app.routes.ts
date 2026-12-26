import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () =>
      import('./features/landing/landing-page.component').then((m) => m.LandingPageComponent),
  },
  {
    path: 'play',
    pathMatch: 'full',
    redirectTo: 'play/farm',
  },
  {
    path: 'play/:scene',
    loadComponent: () =>
      import('./features/game/components/game-shell/game-shell.component').then(
        (m) => m.GameShellComponent,
      ),
    canDeactivate: [
      (
        component: { canDeactivateGame?: (nextUrl?: string) => boolean },
        _currentRoute: unknown,
        _currentState: unknown,
        nextState: { url?: string },
      ) => (component?.canDeactivateGame ? component.canDeactivateGame(nextState?.url) : true),
    ],
  },
  {
    path: '**',
    redirectTo: '',
  },
];
