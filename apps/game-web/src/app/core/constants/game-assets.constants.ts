import { NpcId, SceneId, SeasonId } from '../models/game-save.models';

/**
 * Centralized asset manifest for Cropycle.
 * Maps to actual prototype artwork under /assets/ and provides semantic
 * placeholder paths for modular stations, crops, and 9-slice UI textures
 * with graceful CSS fallbacks when placeholder files are not yet added.
 */
export const GAME_ASSETS = {
  BACKGROUNDS: {
    landingHero: '/assets/banner-landing-hero.jpg?v=2',
    sky: {
      spring: '/assets/backgrounds/sky-spring.png',
      summer: '/assets/backgrounds/sky-summer.png',
      autumn: '/assets/backgrounds/sky-autumn.png',
      winter: '/assets/backgrounds/sky-winter.png',
    } as Record<SeasonId, string>,
    farm: {
      spring: '/assets/diorama-farm-spring.jpg',
      summer: '/assets/diorama-bg.jpg',
      autumn: '/assets/diorama-farm-autumn.jpg',
      winter: '/assets/diorama-farm-winter.jpg',
    } as Record<SeasonId, string>,
    village: {
      spring: '/assets/diorama-village-spring.jpg',
      summer: '/assets/diorama-village-bg.jpg',
      autumn: '/assets/diorama-village-autumn.jpg',
      winter: '/assets/diorama-village-winter.jpg',
    } as Record<SeasonId, string>,
  },

  SPRITES: {
    characters: {
      player: '/assets/chibi-player.png',
      grandpa: '/assets/chibi-grandpa.png',
      kamphon: '/assets/chibi-kamphon.png',
      somsri: '/assets/chibi-somsri.png',
      tom: '/assets/chibi-tom.png',
      mint: '/assets/chibi-mint.png',
    } as Record<'player' | NpcId, string>,

    portraits: {
      grandpa: '/assets/npc-grandpa.jpg',
      kamphon: '/assets/npc-kamphon.jpg',
      somsri: '/assets/npc-somsri.jpg',
      tom: '/assets/npc-tom.jpg',
      mint: '/assets/npc-mint.jpg',
    } as Record<NpcId, string>,

    banners: {
      grandpa: '/assets/banner-npc-grandpa.jpg',
      kamphon: '/assets/banner-npc-kamphon.jpg',
      somsri: '/assets/banner-npc-somsri.jpg',
      tom: '/assets/banner-npc-tom.jpg',
      mint: '/assets/banner-npc-mint.jpg',
    } as Record<NpcId, string>,

    crops: {
      turnip: '/assets/sprites/crops/turnip.png',
      wheat: '/assets/sprites/crops/wheat.png',
      strawberry: '/assets/sprites/crops/strawberry.png',
      cotton: '/assets/sprites/crops/cotton.png',
      pumpkin: '/assets/sprites/crops/pumpkin.png',
      frostberry: '/assets/sprites/crops/frostberry.png',
      wild_herb: '/assets/sprites/crops/wild-herb.png',
    } as Record<string, string>,

    /** Ground-placed plots & modular crafting stations */
    stations: {
      farm_plot: '/assets/station-plot.png',
      greenhouse: '/assets/station-greenhouse.png',
      mill: '/assets/station-mill.png',
      loom: '/assets/station-loom.png',
      // Modular tool slots prepared for future/extended PNG assets (fallback to station-mill/loom)
      flour_mill: '/assets/station-mill.png',
      juice_extractor: '/assets/sprites/tools/juice-extractor.png',
      baking_station: '/assets/sprites/tools/baking-station.png',
      spa_kit: '/assets/sprites/tools/spa-kit.png',
    } as Record<string, string>,
  },

  /** 9-slice UI frame textures used via border-image in component .scss files */
  UI_TEXTURES: {
    woodPanel9Slice: '/assets/ui/frame-wood-panel-9slice.png',
    woodPill9Slice: '/assets/ui/frame-wood-pill-9slice.png',
    woodDock9Slice: '/assets/ui/frame-wood-dock-9slice.png',
    parchment9Slice: '/assets/ui/frame-parchment-9slice.png',
    badgeGold: '/assets/ui/badge-gold.png',
    chatBubbleTail: '/assets/ui/chat-bubble-frame-9slice.png',
  },
} as const;

export function getSceneBackground(scene: SceneId, season: SeasonId): string {
  return GAME_ASSETS.BACKGROUNDS[scene][season] ?? GAME_ASSETS.BACKGROUNDS.farm.spring;
}

export function getStationSprite(stationId: string): string {
  return GAME_ASSETS.SPRITES.stations[stationId] ?? GAME_ASSETS.SPRITES.stations['farm_plot'];
}
