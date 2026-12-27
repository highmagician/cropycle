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

    /** Miniature model item icons (seeds, crops, processed goods, tools, stations) */
    items: {
      gold_coin: '/assets/sprites/items/gold_coin.webp?v=2',
      turnip_seed: '/assets/sprites/items/turnip_seed.webp?v=2',
      wheat_seed: '/assets/sprites/items/wheat_seed.webp?v=2',
      strawberry_seed: '/assets/sprites/items/strawberry_seed.webp?v=2',
      cotton_seed: '/assets/sprites/items/cotton_seed.webp?v=2',
      pumpkin_seed: '/assets/sprites/items/pumpkin_seed.webp?v=2',
      frostberry_seed: '/assets/sprites/items/frostberry_seed.webp?v=2',
      wild_herb: '/assets/sprites/items/wild_herb.webp?v=2',
      turnip: '/assets/sprites/items/turnip.webp?v=2',
      wheat: '/assets/sprites/items/wheat.webp?v=2',
      strawberry: '/assets/sprites/items/strawberry.webp?v=2',
      cotton: '/assets/sprites/items/cotton.webp?v=2',
      pumpkin: '/assets/sprites/items/pumpkin.webp?v=2',
      frostberry: '/assets/sprites/items/frostberry.webp?v=2',
      flour: '/assets/sprites/items/flour.webp?v=2',
      berry_jam: '/assets/sprites/items/berry_jam.webp?v=2',
      pumpkin_soup: '/assets/sprites/items/pumpkin_soup.webp?v=2',
      cloth: '/assets/sprites/items/cloth.webp?v=2',
      frost_jam: '/assets/sprites/items/frost_jam.webp?v=2',
      winter_scarf: '/assets/sprites/items/winter_scarf.webp?v=2',
      farm_plot: '/assets/station-plot.webp',
      mill: '/assets/station-mill.webp',
      loom: '/assets/station-loom.webp',
      greenhouse: '/assets/station-greenhouse.webp',
      juice_extractor: '/assets/sprites/items/juice_extractor.webp?v=2',
      baking_station: '/assets/sprites/items/baking_station.webp?v=2',
      spa_kit: '/assets/sprites/items/spa_kit.webp?v=2',
      hoe: '/assets/sprites/items/hoe.webp?v=2',
      milling: '/assets/sprites/items/milling.webp?v=2',
      weaving: '/assets/sprites/items/weaving.webp?v=2',
      soil_lore: '/assets/sprites/items/soil_lore.webp?v=2',
      frost_craft: '/assets/sprites/items/frost_craft.webp?v=2',
    } as Record<string, string>,

    /** Realistic miniature plant sprites overlaid on farm plots */
    plotPlants: {
      sprout: '/assets/sprites/plots/sprout.webp?v=2',
      turnip: '/assets/sprites/plots/turnip.webp?v=2',
      wheat: '/assets/sprites/plots/wheat.webp?v=2',
      strawberry: '/assets/sprites/plots/strawberry.webp?v=2',
      cotton: '/assets/sprites/plots/cotton.webp?v=2',
      pumpkin: '/assets/sprites/plots/pumpkin.webp?v=2',
      frostberry: '/assets/sprites/plots/frostberry.webp?v=2',
      wild_herb: '/assets/sprites/plots/wild_herb.webp?v=2',
    } as Record<string, string>,

    crops: {
      turnip: '/assets/sprites/items/turnip.webp?v=2',
      wheat: '/assets/sprites/items/wheat.webp?v=2',
      strawberry: '/assets/sprites/items/strawberry.webp?v=2',
      cotton: '/assets/sprites/items/cotton.webp?v=2',
      pumpkin: '/assets/sprites/items/pumpkin.webp?v=2',
      frostberry: '/assets/sprites/items/frostberry.webp?v=2',
      wild_herb: '/assets/sprites/items/wild_herb.webp?v=2',
    } as Record<string, string>,

    /** Ground-placed plots & modular crafting stations */
    stations: {
      farm_plot: '/assets/station-plot.webp',
      greenhouse: '/assets/station-greenhouse.webp',
      mill: '/assets/station-mill.webp',
      loom: '/assets/station-loom.webp',
      flour_mill: '/assets/station-mill.webp',
      juice_extractor: '/assets/sprites/items/juice_extractor.webp',
      baking_station: '/assets/sprites/items/baking_station.webp',
      spa_kit: '/assets/sprites/items/spa_kit.webp',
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

export function getItemSprite(cardId: string): string | null {
  return GAME_ASSETS.SPRITES.items[cardId] ?? null;
}

export function getPlotPlantSprite(cropCardId: string, remainingWeeks: number): string {
  if (remainingWeeks >= 2) {
    return GAME_ASSETS.SPRITES.plotPlants['sprout'];
  }
  return GAME_ASSETS.SPRITES.plotPlants[cropCardId] ?? GAME_ASSETS.SPRITES.plotPlants['sprout'];
}
