import { DialogSceneId, NpcId, SceneId, SeasonId } from '../models/game-save.models';

/**
 * Centralized asset manifest for Cropycle.
 * Maps to actual prototype artwork under /assets/ and provides semantic
 * placeholder paths for modular stations, crops, and 9-slice UI textures
 * with graceful CSS fallbacks when placeholder files are not yet added.
 */
export const GAME_ASSETS = {
  BACKGROUNDS: {
    landingHero: '/assets/banner-landing-hero.webp',
    farm: {
      spring: '/assets/diorama-farm-spring.webp',
      summer: '/assets/diorama-bg.webp',
      autumn: '/assets/diorama-farm-autumn.webp',
      winter: '/assets/diorama-farm-winter.webp',
    } as Record<SeasonId, string>,
    village: {
      spring: '/assets/diorama-village-spring.webp',
      summer: '/assets/diorama-village-bg.webp',
      autumn: '/assets/diorama-village-autumn.webp',
      winter: '/assets/diorama-village-winter.webp',
    } as Record<SeasonId, string>,
    /** Character-free dialog scene backdrops for compositing any NPC speaker */
    dialogScenes: {
      farm: '/assets/banner-bg-grandpa.webp',
      office: '/assets/banner-bg-kamphon.webp',
      greenhouse: '/assets/banner-bg-mint.webp',
      shop: '/assets/banner-bg-somsri.webp',
      workshop: '/assets/banner-bg-tom.webp',
    } as Record<DialogSceneId, string>,
  },

  SPRITES: {
    characters: {
      player: '/assets/chibi-player.webp',
      grandpa: '/assets/chibi-grandpa.webp',
      kamphon: '/assets/chibi-kamphon.webp',
      somsri: '/assets/chibi-somsri.webp',
      tom: '/assets/chibi-tom.webp',
      mint: '/assets/chibi-mint.webp',
    } as Record<'player' | NpcId, string>,

    portraits: {
      grandpa: '/assets/npc-grandpa.webp',
      kamphon: '/assets/npc-kamphon.webp',
      somsri: '/assets/npc-somsri.webp',
      tom: '/assets/npc-tom.webp',
      mint: '/assets/npc-mint.webp',
    } as Record<NpcId, string>,

    /** Transparent-background NPC bust cutouts composited over any dialog scene */
    busts: {
      grandpa: '/assets/npc-bust-grandpa.webp',
      kamphon: '/assets/npc-bust-kamphon.webp',
      somsri: '/assets/npc-bust-somsri.webp',
      tom: '/assets/npc-bust-tom.webp',
      mint: '/assets/npc-bust-mint.webp',
    } as Record<NpcId, string>,

    /** Legacy baked banners retained for compatibility */
    banners: {
      grandpa: '/assets/banner-npc-grandpa.webp',
      kamphon: '/assets/banner-npc-kamphon.webp',
      somsri: '/assets/banner-npc-somsri.webp',
      tom: '/assets/banner-npc-tom.webp',
      mint: '/assets/banner-npc-mint.webp',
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
      farm_plot: '/assets/station-plot.webp',
      greenhouse: '/assets/station-greenhouse.webp',
      mill: '/assets/station-mill.webp',
      loom: '/assets/station-loom.webp',
      // Modular tool slots prepared for future/extended assets (fallback to station-mill/loom)
      flour_mill: '/assets/station-mill.webp',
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

const NPC_DEFAULT_DIALOG_SCENE: Record<NpcId, DialogSceneId> = {
  grandpa: 'farm',
  kamphon: 'office',
  mint: 'greenhouse',
  somsri: 'shop',
  tom: 'workshop',
};

export function getSceneBackground(scene: SceneId, season: SeasonId): string {
  return GAME_ASSETS.BACKGROUNDS[scene][season] ?? GAME_ASSETS.BACKGROUNDS.farm.summer;
}

export function getNpcDefaultDialogScene(npcId: NpcId): DialogSceneId {
  return NPC_DEFAULT_DIALOG_SCENE[npcId] ?? 'farm';
}

export function getDialogSceneBackground(sceneId: DialogSceneId): string {
  return GAME_ASSETS.BACKGROUNDS.dialogScenes[sceneId] ?? GAME_ASSETS.BACKGROUNDS.dialogScenes.farm;
}

export function getNpcBustSprite(npcId: NpcId): string {
  return GAME_ASSETS.SPRITES.busts[npcId] ?? GAME_ASSETS.SPRITES.busts.grandpa;
}

export function getStationSprite(stationId: string): string {
  return GAME_ASSETS.SPRITES.stations[stationId] ?? GAME_ASSETS.SPRITES.stations['farm_plot'];
}
