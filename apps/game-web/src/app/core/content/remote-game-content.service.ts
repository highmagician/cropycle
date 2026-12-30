import { Injectable, inject } from '@angular/core';
import { FIREBASE_CONFIG } from '../constants/firebase.config';
import {
  GAME_CONTENT_BASE_URL,
  GameContentApi,
  GameContentBundle,
  GameContentEnv,
  GameContentLoadOptions,
  GameContentMetadata,
  resolveGameContentEnv,
} from './game-content.api';

/** 12-hour Stale-While-Revalidate cache TTL (Spark-plan friendly: ~1-2 reads/player/day max) */
export const CONTENT_CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const CONTENT_CACHE_KEY_PREFIX = 'cropycle_game_content_v1_';

interface CachedContentRecord {
  env: GameContentEnv;
  source: 'firestore' | 'static';
  updatedAt: number | null;
  cachedAt: number;
  bundle: GameContentBundle;
}

/**
 * Loads game content from Firestore (`game_content/{env}`) with a localStorage
 * Stale-While-Revalidate cache and graceful fallback to static `/api/v1/content/bundle.json`.
 *
 * - Normal load: serves valid localStorage cache immediately (0 Firestore reads).
 *   If cache age exceeds `CONTENT_CACHE_TTL_MS`, revalidates silently in the background.
 * - No cache or manual Refresh (`forceRefresh: true`): fetches a single `getDoc` from
 *   Firestore `game_content/{env}`; falls back to static `bundle.json` if unseeded/offline.
 */
@Injectable()
export class RemoteGameContentService implements GameContentApi {
  private readonly baseUrl = inject(GAME_CONTENT_BASE_URL).replace(/\/+$/, '');
  private readonly env: GameContentEnv = resolveGameContentEnv();

  private inFlight: Promise<GameContentBundle> | null = null;
  private revalidating = false;
  private lastMeta: GameContentMetadata | null = null;

  getLastLoadedMeta(): GameContentMetadata | null {
    return this.lastMeta;
  }

  loadContentBundle(options?: GameContentLoadOptions): Promise<GameContentBundle> {
    const forceRefresh = Boolean(options?.forceRefresh) || this.isPrPreviewHost();

    if (!forceRefresh) {
      const cached = this.readCache();
      if (cached) {
        this.lastMeta = {
          env: cached.env,
          source: cached.source,
          updatedAt: cached.updatedAt,
          cachedAt: cached.cachedAt,
        };
        const isStale = Date.now() - cached.cachedAt >= CONTENT_CACHE_TTL_MS;
        if (isStale && !this.revalidating) {
          this.revalidateInBackground(options?.onRevalidated);
        }
        return Promise.resolve(cached.bundle);
      }
    }

    if (this.inFlight && !forceRefresh) {
      return this.inFlight;
    }

    const promise = this.fetchRemoteAndCache(forceRefresh)
      .then((res) => {
        this.lastMeta = res.meta;
        return res.bundle;
      })
      .finally(() => {
        if (this.inFlight === promise) {
          this.inFlight = null;
        }
      });

    this.inFlight = promise;
    return promise;
  }

  private revalidateInBackground(
    onRevalidated?: (bundle: GameContentBundle, meta: GameContentMetadata) => void,
  ): void {
    this.revalidating = true;
    void this.fetchRemoteAndCache(false)
      .then((res) => {
        this.lastMeta = res.meta;
        onRevalidated?.(res.bundle, res.meta);
      })
      .catch(() => {
        // Keep existing cached bundle silently on background revalidation error
      })
      .finally(() => {
        this.revalidating = false;
      });
  }

  private isPrPreviewHost(): boolean {
    return typeof window !== 'undefined' && /--pr\d+-/i.test(window.location.hostname);
  }

  private async fetchRemoteAndCache(
    forceRefresh: boolean,
  ): Promise<{ bundle: GameContentBundle; meta: GameContentMetadata }> {
    // 1. Primary source: Firestore `game_content/{env}` (1 single getDoc)
    //    On Firebase Hosting PR preview channels (--pr<N>-), prefer the PR's static bundle.json
    //    so content changes in the PR are immediately testable without overwriting STG Firestore.
    const firestoreResult = this.isPrPreviewHost() ? null : await this.tryFetchFromFirestore();
    if (firestoreResult) {
      const cachedAt = Date.now();
      const meta: GameContentMetadata = {
        env: this.env,
        source: 'firestore',
        updatedAt: firestoreResult.updatedAt,
        cachedAt,
      };
      this.writeCache({
        env: this.env,
        source: 'firestore',
        updatedAt: firestoreResult.updatedAt,
        cachedAt,
        bundle: firestoreResult.bundle,
      });
      return { bundle: firestoreResult.bundle, meta };
    }

    // 2. Fallback source: Static JSON bundle (/api/v1/content/bundle.json)
    const res = await fetch(`${this.baseUrl}/bundle.json`, {
      cache: forceRefresh ? 'no-cache' : 'default',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`Failed to load game content (${res.status} ${res.statusText})`);
    }
    const bundle = (await res.json()) as GameContentBundle;
    const cachedAt = Date.now();
    const meta: GameContentMetadata = {
      env: this.env,
      source: 'static',
      updatedAt: null,
      cachedAt,
    };
    this.writeCache({
      env: this.env,
      source: 'static',
      updatedAt: null,
      cachedAt,
      bundle,
    });
    return { bundle, meta };
  }

  private async tryFetchFromFirestore(): Promise<{
    bundle: GameContentBundle;
    updatedAt: number;
  } | null> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return null;
    }
    try {
      const [{ getApps, initializeApp }, fsMod] = await Promise.all([
        import('firebase/app'),
        import('firebase/firestore/lite'),
      ]);
      const app = getApps().length > 0 ? getApps()[0] : initializeApp(FIREBASE_CONFIG);
      const db = fsMod.getFirestore(app);
      const ref = fsMod.doc(db, 'game_content', this.env);
      const snap = await fsMod.getDoc(ref);
      if (!snap.exists()) return null;

      const data = snap.data() as {
        bundleJson?: unknown;
        updatedAt?: unknown;
      };
      if (typeof data.bundleJson !== 'string' || !data.bundleJson) return null;

      const parsed = JSON.parse(data.bundleJson) as GameContentBundle;
      if (!parsed || typeof parsed !== 'object' || !parsed.cards || !Array.isArray(parsed.recipes)) {
        return null;
      }
      return {
        bundle: parsed,
        updatedAt: Number(data.updatedAt ?? Date.now()),
      };
    } catch {
      return null;
    }
  }

  private cacheKey(): string {
    return `${CONTENT_CACHE_KEY_PREFIX}${this.env}`;
  }

  private readCache(): CachedContentRecord | null {
    try {
      const raw = localStorage.getItem(this.cacheKey());
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<CachedContentRecord> | null;
      if (
        !parsed ||
        !parsed.bundle ||
        typeof parsed.cachedAt !== 'number' ||
        !parsed.bundle.cards ||
        !Array.isArray(parsed.bundle.recipes)
      ) {
        return null;
      }
      return {
        env: parsed.env === 'prod' ? 'prod' : 'stg',
        source: parsed.source === 'firestore' ? 'firestore' : 'static',
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : null,
        cachedAt: parsed.cachedAt,
        bundle: parsed.bundle,
      };
    } catch {
      return null;
    }
  }

  private writeCache(record: CachedContentRecord): void {
    try {
      localStorage.setItem(this.cacheKey(), JSON.stringify(record));
    } catch {
      // Ignore storage quota / private-mode errors
    }
  }

  async getItems() {
    const bundle = await this.loadContentBundle();
    return bundle.items;
  }

  async getStationsAndTools() {
    const bundle = await this.loadContentBundle();
    return { stations: bundle.stations, tools: bundle.tools };
  }

  async getRecipes() {
    const bundle = await this.loadContentBundle();
    return bundle.recipes;
  }

  async getSeasonsAndFestivals() {
    const bundle = await this.loadContentBundle();
    return {
      seasons: bundle.seasons,
      seasonMap: bundle.seasonMap,
      festivals: bundle.festivals,
      seasonalSeedsBySeason: bundle.seasonalSeedsBySeason,
    };
  }

  async getNpcs() {
    const bundle = await this.loadContentBundle();
    return { npcs: bundle.npcs, roamingNpcIds: bundle.roamingNpcIds };
  }

  async getQuests() {
    const bundle = await this.loadContentBundle();
    return {
      perks: bundle.questPerks,
      chains: bundle.questChains,
      shortQuestPool: bundle.shortQuestPool,
    };
  }

  async getProgression() {
    const bundle = await this.loadContentBundle();
    return {
      metaUpgrades: bundle.metaUpgrades,
      startingDecks: bundle.startingDecks,
    };
  }
}
