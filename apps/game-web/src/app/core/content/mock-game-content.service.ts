import { Injectable } from '@angular/core';
import { GameContentApi, GameContentBundle } from './game-content.api';

/**
 * Mock Backend implementation of GameContentApi.
 * Lazily loads the modular content catalogs from core/data via dynamic import()
 * and caches the assembled GameContentBundle in memory (single-flight deduplication).
 *
 * When apps/game-api is ready, replace this provider in app.config.ts with
 * RemoteGameContentService (HttpClient) without changing any UI or store code.
 */
@Injectable()
export class MockGameContentService implements GameContentApi {
  private bundlePromise: Promise<GameContentBundle> | null = null;

  loadContentBundle(): Promise<GameContentBundle> {
    if (!this.bundlePromise) {
      this.bundlePromise = import('../data/index').then((data) => ({
        schemaVersion: data.CONTENT_SCHEMA_VERSION,
        items: data.ITEM_CARDS,
        stations: data.STATION_CARDS,
        tools: data.TOOL_CARDS,
        cards: data.CARDS,
        qualityMultipliers: data.QUALITY_MULTIPLIERS,
        recipes: data.RECIPES,
        seasons: data.SEASONS,
        seasonMap: data.SEASON_MAP,
        festivals: data.FESTIVALS,
        seasonalSeedsBySeason: data.SEASONAL_SEEDS_BY_SEASON,
        npcs: data.NPCS,
        roamingNpcIds: data.ROAMING_NPC_IDS,
        questPerks: data.QUEST_PERKS,
        questChains: data.QUEST_CHAINS,
        shortQuestPool: data.SHORT_QUEST_POOL,
        metaUpgrades: data.META_UPGRADES,
        startingDecks: data.STARTING_DECKS,
      }));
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
