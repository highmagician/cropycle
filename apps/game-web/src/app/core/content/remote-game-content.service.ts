import { Injectable, inject } from '@angular/core';
import {
  GAME_CONTENT_BASE_URL,
  GameContentApi,
  GameContentBundle,
} from './game-content.api';

/**
 * Fetches versioned static JSON game content from apps/game-api (/api/v1/content/bundle.json).
 * Caches the loaded bundle in memory with single-flight deduplication and clears on error
 * so subsequent calls can retry.
 */
@Injectable()
export class RemoteGameContentService implements GameContentApi {
  private readonly baseUrl = inject(GAME_CONTENT_BASE_URL).replace(/\/+$/, '');
  private bundlePromise: Promise<GameContentBundle> | null = null;

  loadContentBundle(): Promise<GameContentBundle> {
    if (!this.bundlePromise) {
      this.bundlePromise = fetch(`${this.baseUrl}/bundle.json`, {
        headers: { Accept: 'application/json' },
      })
        .then(async (res) => {
          if (!res.ok) {
            throw new Error(`Failed to load game content (${res.status} ${res.statusText})`);
          }
          return (await res.json()) as GameContentBundle;
        })
        .catch((err) => {
          this.bundlePromise = null;
          throw err;
        });
    }
    return this.bundlePromise;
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
