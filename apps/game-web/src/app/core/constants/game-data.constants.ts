/**
 * Backwards-compatible barrel re-exporting all modular game content catalogs from core/data/.
 * New code should prefer loading content asynchronously via GameContentStore / GAME_CONTENT_API.
 */
export * from '../data/index';
export type { MetaUpgradeDefinition, StartingDeckDefinition } from '../models/game-save.models';
