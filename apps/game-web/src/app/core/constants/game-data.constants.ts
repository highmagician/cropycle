/**
 * Backwards-compatible barrel re-exporting all modular game content catalogs from core/data/
 * plus the scriptable seasonal missions catalog from seasonal-missions.script.ts.
 */
export * from '../data/index';
export {
  REPEATABLE_SEASONAL_MISSIONS,
  SEASONAL_STORY_MISSIONS,
} from './seasonal-missions.script';
export type { MetaUpgradeDefinition, StartingDeckDefinition } from '../models/game-save.models';
