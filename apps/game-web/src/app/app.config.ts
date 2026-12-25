import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { GAME_ENGINE_API } from './core/engine/game-engine.api';
import { LocalGameEngineService } from './core/engine/local-game-engine.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    // Swap to RemoteGameEngineService (HttpClient / Firestore) in one line without touching UI/state
    { provide: GAME_ENGINE_API, useClass: LocalGameEngineService },
  ],
};
