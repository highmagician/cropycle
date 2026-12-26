import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { GAME_CONTENT_API } from './core/content/game-content.api';
import { MockGameContentService } from './core/content/mock-game-content.service';
import { GAME_ENGINE_API } from './core/engine/game-engine.api';
import { LocalGameEngineService } from './core/engine/local-game-engine.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    // Swap to RemoteGameContentService (HttpClient / CDN) in one line without touching UI/state
    { provide: GAME_CONTENT_API, useClass: MockGameContentService },
    // Swap to RemoteGameEngineService (HttpClient / Firestore) in one line without touching UI/state
    { provide: GAME_ENGINE_API, useClass: LocalGameEngineService },
  ],
};
