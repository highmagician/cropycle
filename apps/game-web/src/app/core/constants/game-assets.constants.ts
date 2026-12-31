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
      spring: '/assets/farm-world-spring.webp',
      summer: '/assets/farm-world-summer.webp',
      autumn: '/assets/farm-world-autumn.webp',
      winter: '/assets/farm-world-winter.webp',
    } as Record<SeasonId, string>,
    farmGround: {
      spring: '/assets/farm-ground-spring.webp',
      summer: '/assets/farm-ground-summer.webp',
      autumn: '/assets/farm-ground-autumn.webp',
      winter: '/assets/farm-ground-winter.webp',
    } as Record<SeasonId, string>,
    village: {
      spring: '/assets/village-world-spring.webp',
      summer: '/assets/village-world-summer.webp',
      autumn: '/assets/village-world-autumn.webp',
      winter: '/assets/village-world-winter.webp',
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
      gold_coin: '/assets/sprites/items/gold_coin.webp',
      turnip_seed: '/assets/sprites/items/turnip_seed.webp',
      wheat_seed: '/assets/sprites/items/wheat_seed.webp',
      watermelon_seed: '/assets/sprites/items/watermelon_seed.webp',
      strawberry_seed: '/assets/sprites/items/strawberry_seed.webp',
      cotton_seed: '/assets/sprites/items/cotton_seed.webp',
      pumpkin_seed: '/assets/sprites/items/pumpkin_seed.webp',
      gooseberry_seed: '/assets/sprites/items/gooseberry_seed.webp',
      flax_seed: '/assets/sprites/items/flax_seed.webp',
      hibiscus_seed: '/assets/sprites/items/hibiscus_seed.webp',
      frostberry_seed: '/assets/sprites/items/frostberry_seed.webp',
      wild_herb: '/assets/sprites/items/wild_herb.webp',
      turnip: '/assets/sprites/items/turnip.webp',
      wheat: '/assets/sprites/items/wheat.webp',
      watermelon: '/assets/sprites/items/watermelon.webp',
      strawberry: '/assets/sprites/items/strawberry.webp',
      cotton: '/assets/sprites/items/cotton.webp',
      pumpkin: '/assets/sprites/items/pumpkin.webp',
      gooseberry: '/assets/sprites/items/gooseberry.webp',
      flax: '/assets/sprites/items/flax.webp',
      hibiscus: '/assets/sprites/items/hibiscus.webp',
      frostberry: '/assets/sprites/items/frostberry.webp',
      flour: '/assets/sprites/items/flour.webp',
      watermelon_juice: '/assets/sprites/items/watermelon_juice.webp',
      berry_jam: '/assets/sprites/items/berry_jam.webp',
      pumpkin_pie: '/assets/sprites/items/pumpkin_pie.webp',
      linen: '/assets/sprites/items/linen.webp',
      hibiscus_tea: '/assets/sprites/items/hibiscus_tea.webp',
      fabric: '/assets/sprites/items/fabric.webp',
      fruit_cake: '/assets/sprites/items/fruit_cake.webp',
      pumpkin_soup: '/assets/sprites/items/pumpkin_soup.webp',
      cloth: '/assets/sprites/items/cloth.webp',
      frost_jam: '/assets/sprites/items/frost_jam.webp',
      winter_scarf: '/assets/sprites/items/winter_scarf.webp',
      farm_plot: '/assets/station-plot.webp',
      mill: '/assets/station-mill.webp',
      spinning_wheel: '/assets/sprites/items/spinning_wheel.webp',
      loom: '/assets/station-loom.webp',
      greenhouse: '/assets/station-greenhouse.webp',
      juice_extractor: '/assets/sprites/items/juice_extractor.webp',
      baking_station: '/assets/sprites/items/baking_station.webp',
      spa_kit: '/assets/sprites/items/spa_kit.webp',
      hoe: '/assets/sprites/items/hoe.webp',
      milling: '/assets/sprites/items/milling.webp',
      juicing: '/assets/icons/juicing.webp',
      weaving: '/assets/sprites/items/weaving.webp',
      soil_lore: '/assets/sprites/items/soil_lore.webp',
      frost_craft: '/assets/sprites/items/frost_craft.webp',
    } as Record<string, string>,

    /** Realistic miniature plant sprites overlaid on farm plots */
    plotPlants: {
      sprout: '/assets/sprites/plots/sprout.webp',
      turnip: '/assets/sprites/plots/turnip.webp',
      wheat: '/assets/sprites/plots/wheat.webp',
      watermelon: '/assets/sprites/items/watermelon.webp',
      strawberry: '/assets/sprites/plots/strawberry.webp',
      cotton: '/assets/sprites/plots/cotton.webp',
      pumpkin: '/assets/sprites/plots/pumpkin.webp',
      gooseberry: '/assets/sprites/items/gooseberry.webp',
      flax: '/assets/sprites/items/flax.webp',
      hibiscus: '/assets/sprites/items/hibiscus.webp',
      frostberry: '/assets/sprites/plots/frostberry.webp',
      wild_herb: '/assets/sprites/plots/wild_herb.webp',
    } as Record<string, string>,

    crops: {
      turnip: '/assets/sprites/items/turnip.webp',
      wheat: '/assets/sprites/items/wheat.webp',
      watermelon: '/assets/sprites/items/watermelon.webp',
      strawberry: '/assets/sprites/items/strawberry.webp',
      cotton: '/assets/sprites/items/cotton.webp',
      pumpkin: '/assets/sprites/items/pumpkin.webp',
      gooseberry: '/assets/sprites/items/gooseberry.webp',
      flax: '/assets/sprites/items/flax.webp',
      hibiscus: '/assets/sprites/items/hibiscus.webp',
      frostberry: '/assets/sprites/items/frostberry.webp',
      wild_herb: '/assets/sprites/items/wild_herb.webp',
    } as Record<string, string>,

    /** Ground-placed plots & modular crafting stations */
    stations: {
      farm_plot: '/assets/station-plot.webp',
      greenhouse: '/assets/station-greenhouse.webp',
      mill: '/assets/station-mill.webp',
      spinning_wheel: '/assets/sprites/items/spinning_wheel.webp',
      loom: '/assets/station-loom.webp',
      flour_mill: '/assets/station-mill.webp',
      juice_extractor: '/assets/sprites/items/juice_extractor.webp',
      baking_station: '/assets/sprites/items/baking_station.webp',
      spa_kit: '/assets/sprites/items/spa_kit.webp',
    } as Record<string, string>,
  },

  /** Hand-painted cozy tiny WebP icons replacing emojis across HUD, UI, skills, seasons, and NPC avatars */
  ICONS: {
    wild_herb: '/assets/icons/wild_herb.webp',
    turnip: '/assets/icons/turnip.webp',
    wheat: '/assets/icons/wheat.webp',
    watermelon: '/assets/icons/watermelon.webp',
    strawberry: '/assets/icons/strawberry.webp',
    cotton: '/assets/icons/cotton.webp',
    pumpkin: '/assets/icons/pumpkin.webp',
    gooseberry: '/assets/icons/gooseberry.webp',
    flax: '/assets/icons/flax.webp',
    hibiscus: '/assets/icons/hibiscus.webp',
    frostberry: '/assets/icons/frostberry.webp',
    gold_coin: '/assets/icons/gold_coin.webp',
    seed_packet: '/assets/icons/seed_packet.webp',
    seed_pouch: '/assets/icons/seed_pouch.webp',
    flour: '/assets/icons/flour.webp',
    watermelon_juice: '/assets/icons/watermelon_juice.webp',
    berry_jam: '/assets/icons/berry_jam.webp',
    pumpkin_pie: '/assets/icons/pumpkin_pie.webp',
    linen: '/assets/icons/linen.webp',
    hibiscus_tea: '/assets/icons/hibiscus_tea.webp',
    fabric: '/assets/icons/fabric.webp',
    fruit_cake: '/assets/icons/fruit_cake.webp',
    pumpkin_soup: '/assets/icons/pumpkin_soup.webp',
    cloth: '/assets/icons/cloth.webp',
    frost_jam: '/assets/icons/frost_jam.webp',
    winter_scarf: '/assets/icons/winter_scarf.webp',
    turnip_seed: '/assets/icons/seed_packet.webp',
    wheat_seed: '/assets/icons/wheat.webp',
    watermelon_seed: '/assets/icons/watermelon_seed.webp',
    strawberry_seed: '/assets/icons/strawberry.webp',
    cotton_seed: '/assets/icons/cotton.webp',
    pumpkin_seed: '/assets/icons/pumpkin.webp',
    gooseberry_seed: '/assets/icons/gooseberry_seed.webp',
    flax_seed: '/assets/icons/flax_seed.webp',
    hibiscus_seed: '/assets/icons/hibiscus_seed.webp',
    frostberry_seed: '/assets/icons/frostberry.webp',
    farm_plot: '/assets/icons/farm_plot.webp',
    mill: '/assets/icons/mill.webp',
    spinning_wheel: '/assets/icons/spinning_wheel.webp',
    loom: '/assets/icons/loom.webp',
    greenhouse: '/assets/icons/greenhouse.webp',
    juice_extractor: '/assets/icons/juice_extractor.webp',
    baking_station: '/assets/icons/baking_station.webp',
    spa_kit: '/assets/icons/spa_kit.webp',
    shop: '/assets/icons/shop.webp',
    hoe: '/assets/icons/hoe.webp',
    farming: '/assets/icons/hoe.webp',
    greenhouse_craft: '/assets/icons/greenhouse.webp',
    milling: '/assets/icons/milling.webp',
    juicing: '/assets/icons/juicing.webp',
    spinning: '/assets/icons/spinning_wheel.webp',
    baking: '/assets/icons/baking_station.webp',
    weaving: '/assets/icons/weaving.webp',
    soil_lore: '/assets/icons/soil_lore.webp',
    frost_craft: '/assets/icons/winter_gloves.webp',
    winter_gloves: '/assets/icons/winter_gloves.webp',
    grandpa_harvest_plus: '/assets/icons/wheat.webp',
    somsri_sell_bonus_10: '/assets/icons/tag_discount.webp',
    kamphon_winter_angpao: '/assets/icons/gold_coin.webp',
    tom_craft_plus: '/assets/icons/mill.webp',
    mint_extra_manday: '/assets/icons/npc_mint.webp',
    tag_discount: '/assets/icons/tag_discount.webp',
    hammer: '/assets/icons/hammer.webp',
    medal: '/assets/icons/medal.webp',
    frostberry_stock: '/assets/icons/winter.webp',
    somsri_seed_discount: '/assets/icons/tag_discount.webp',
    tom_station_discount: '/assets/icons/hammer.webp',
    mint_seasonal_seed: '/assets/icons/seed_pouch.webp',
    mint_processed_bonus: '/assets/icons/star.webp',
    debt_discount_10: '/assets/icons/scale.webp',
    artisan_seal: '/assets/icons/medal.webp',
    quick_hoe: '/assets/icons/hoe.webp',
    extra_hand: '/assets/icons/harvest_basket.webp',
    winter_glass: '/assets/icons/greenhouse.webp',
    npc_grandpa: '/assets/icons/npc_grandpa.webp',
    npc_kamphon: '/assets/icons/npc_kamphon.webp',
    npc_somsri: '/assets/icons/npc_somsri.webp',
    npc_tom: '/assets/icons/npc_tom.webp',
    npc_mint: '/assets/icons/npc_mint.webp',
    npc_player: '/assets/icons/npc_player.webp',
    grandpa: '/assets/icons/npc_grandpa.webp',
    kamphon: '/assets/icons/npc_kamphon.webp',
    somsri: '/assets/icons/npc_somsri.webp',
    tom: '/assets/icons/npc_tom.webp',
    mint: '/assets/icons/npc_mint.webp',
    player: '/assets/icons/npc_player.webp',
    summer: '/assets/icons/summer.webp',
    autumn: '/assets/icons/autumn.webp',
    winter: '/assets/icons/winter.webp',
    spring: '/assets/icons/spring.webp',
    lantern: '/assets/icons/lantern.webp',
    star: '/assets/icons/star.webp',
    scale: '/assets/icons/scale.webp',
    target: '/assets/icons/target.webp',
    bag: '/assets/icons/bag.webp',
    scroll: '/assets/icons/scroll.webp',
    book: '/assets/icons/book.webp',
    settings: '/assets/icons/settings.webp',
    village: '/assets/icons/village.webp',
    harvest_basket: '/assets/icons/harvest_basket.webp',
    hourglass: '/assets/icons/hourglass.webp',
    heart: '/assets/icons/heart.webp',
  } as Record<string, string>,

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

const EMOJI_TO_ICON_KEY: Record<string, keyof typeof GAME_ASSETS.ICONS> = {
  '🌿': 'wild_herb',
  '🥬': 'turnip',
  '🌾': 'wheat',
  '🍉': 'watermelon',
  '🍓': 'strawberry',
  '☁️': 'cotton',
  '☁': 'cotton',
  '🎃': 'pumpkin',
  '🟠': 'gooseberry',
  '🌺': 'hibiscus',
  '🫐': 'frostberry',
  '🪙': 'gold_coin',
  '🌱': 'seed_packet',
  '🥖': 'flour',
  '🫙': 'berry_jam',
  '🥧': 'pumpkin_pie',
  '🍵': 'hibiscus_tea',
  '🍰': 'fruit_cake',
  '🍲': 'pumpkin_soup',
  '🧶': 'cloth',
  '🧣': 'winter_scarf',
  '🟫': 'farm_plot',
  '⚙️': 'settings',
  '⚙': 'settings',
  '🧵': 'loom',
  '🏡': 'greenhouse',
  '🧃': 'juice_extractor',
  '🔥': 'baking_station',
  '🛁': 'spa_kit',
  '🏪': 'shop',
  '⛏️': 'hoe',
  '⛏': 'hoe',
  '🥣': 'milling',
  '🪡': 'weaving',
  '📘': 'soil_lore',
  '🧊': 'frost_craft',
  '🏷️': 'tag_discount',
  '🏷': 'tag_discount',
  '🔨': 'hammer',
  '🏅': 'medal',
  '☀️': 'summer',
  '☀': 'summer',
  '🍂': 'autumn',
  '❄️': 'winter',
  '❄': 'winter',
  '🌸': 'spring',
  '🏮': 'lantern',
  '🌟': 'star',
  '✨': 'star',
  '⚖️': 'scale',
  '⚖': 'scale',
  '🎯': 'target',
  '🎒': 'bag',
  '📜': 'scroll',
  '📋': 'scroll',
  '📖': 'book',
  '🏘️': 'village',
  '🏘': 'village',
  '🧺': 'harvest_basket',
  '⏳': 'hourglass',
  '⏭️': 'hourglass',
  '⏭': 'hourglass',
  '📅': 'hourglass',
  '❤️': 'heart',
  '❤': 'heart',
  '♥': 'heart',
  '👴': 'npc_grandpa',
  '🎩': 'npc_kamphon',
  '👩‍🌾': 'npc_somsri',
  '👒': 'npc_mint',
};

export function resolveGameIconSrc(keyOrEmoji?: string | null): string | null {
  if (!keyOrEmoji) return null;
  const trimmed = keyOrEmoji.trim();
  if (GAME_ASSETS.ICONS[trimmed]) {
    return GAME_ASSETS.ICONS[trimmed];
  }
  const mappedKey = EMOJI_TO_ICON_KEY[trimmed];
  if (mappedKey) {
    return GAME_ASSETS.ICONS[mappedKey];
  }
  return GAME_ASSETS.SPRITES.items[trimmed] ?? null;
}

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

export function getFarmGroundTile(season: SeasonId): string {
  return GAME_ASSETS.BACKGROUNDS.farmGround[season] ?? GAME_ASSETS.BACKGROUNDS.farmGround.summer;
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
  if (!cardId) return null;
  return GAME_ASSETS.SPRITES.items[cardId] ?? `/assets/sprites/items/${cardId}.webp`;
}

export function getPlotPlantSprite(cropCardId: string, remainingWeeks: number): string {
  if (remainingWeeks >= 2) {
    return GAME_ASSETS.SPRITES.plotPlants['sprout'];
  }
  return GAME_ASSETS.SPRITES.plotPlants[cropCardId] ?? `/assets/sprites/plots/${cropCardId}.webp`;
}
