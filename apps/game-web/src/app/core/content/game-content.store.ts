import { Injectable, computed, inject, signal } from '@angular/core';
import {
  CardDefinition,
  FestivalDefinition,
  MetaUpgradeDefinition,
  NpcDefinition,
  NpcId,
  QuestChainDefinition,
  QuestPerkDefinition,
  RecipeDefinition,
  SeasonDefinition,
  SeasonId,
  StartingDeckDefinition,
} from '../models/game-save.models';
import {
  GAME_CONTENT_API,
  GameContentBundle,
  GameContentMetadata,
} from './game-content.api';

/**
 * Reactive Content Store backed by GAME_CONTENT_API (Firestore `game_content/{env}`
 * with localStorage SWR cache + static fallback).
 * Loads the versioned GameContentBundle once per session and exposes Signal selectors
 * plus manual `refreshContent()` for mobile/PWA players.
 */
@Injectable({ providedIn: 'root' })
export class GameContentStore {
  private readonly api = inject(GAME_CONTENT_API);

  private readonly _bundle = signal<GameContentBundle | null>(null);
  private readonly _meta = signal<GameContentMetadata | null>(null);
  private readonly _isLoading = signal<boolean>(false);
  private readonly _error = signal<string | null>(null);
  private inFlight: Promise<GameContentBundle> | null = null;

  readonly bundle = this._bundle.asReadonly();
  readonly meta = this._meta.asReadonly();
  readonly isLoading = this._isLoading.asReadonly();
  readonly isLoaded = computed(() => this._bundle() !== null);
  readonly error = this._error.asReadonly();

  readonly cards = computed<Record<string, CardDefinition>>(() => this._bundle()?.cards ?? {});
  readonly recipes = computed<readonly RecipeDefinition[]>(() => this._bundle()?.recipes ?? []);
  readonly seasons = computed<readonly SeasonDefinition[]>(() => this._bundle()?.seasons ?? []);
  readonly seasonMap = computed<Partial<Record<SeasonId, SeasonDefinition>>>(
    () => this._bundle()?.seasonMap ?? {},
  );
  readonly festivals = computed<Record<number, FestivalDefinition>>(
    () => this._bundle()?.festivals ?? {},
  );
  readonly npcs = computed<Partial<Record<NpcId, NpcDefinition>>>(
    () => this._bundle()?.npcs ?? {},
  );
  readonly questPerks = computed<readonly QuestPerkDefinition[]>(
    () => this._bundle()?.questPerks ?? [],
  );
  readonly questChains = computed<readonly QuestChainDefinition[]>(
    () => this._bundle()?.questChains ?? [],
  );
  readonly metaUpgrades = computed<readonly MetaUpgradeDefinition[]>(
    () => this._bundle()?.metaUpgrades ?? [],
  );
  readonly startingDecks = computed<readonly StartingDeckDefinition[]>(
    () => this._bundle()?.startingDecks ?? [],
  );
  readonly seasonalStoryMissions = computed(
    () => this._bundle()?.seasonalStoryMissions ?? [],
  );
  readonly repeatableSeasonalMissions = computed(
    () => this._bundle()?.repeatableSeasonalMissions ?? null,
  );

  requireBundle(): GameContentBundle {
    const bundle = this._bundle();
    if (!bundle) {
      throw new Error('GameContentBundle has not been loaded yet. Call ensureLoaded() first.');
    }
    return bundle;
  }

  ensureLoaded(): Promise<GameContentBundle> {
    const existing = this._bundle();
    if (existing) {
      return Promise.resolve(existing);
    }
    if (this.inFlight) {
      return this.inFlight;
    }

    this._isLoading.set(true);
    this._error.set(null);

    this.inFlight = this.api
      .loadContentBundle({
        onRevalidated: (fresh, meta) => {
          this._bundle.set(fresh);
          this._meta.set(meta);
        },
      })
      .then((bundle) => {
        this._bundle.set(bundle);
        this._meta.set(this.api.getLastLoadedMeta?.() ?? null);
        return bundle;
      })
      .catch((err) => {
        this._error.set(err instanceof Error ? err.message : 'Failed to load game content');
        this.inFlight = null;
        throw err;
      })
      .finally(() => {
        this._isLoading.set(false);
      });

    return this.inFlight;
  }

  async refreshContent(): Promise<boolean> {
    this._isLoading.set(true);
    this._error.set(null);
    try {
      const fresh = await this.api.loadContentBundle({ forceRefresh: true });
      this._bundle.set(fresh);
      this._meta.set(this.api.getLastLoadedMeta?.() ?? null);
      this.inFlight = Promise.resolve(fresh);
      return true;
    } catch (err) {
      this._error.set(err instanceof Error ? err.message : 'ไม่สามารถอัปเดตข้อมูลเกมได้');
      return false;
    } finally {
      this._isLoading.set(false);
    }
  }
}
