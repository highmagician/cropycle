import {
  CardDefinition,
  CardQuality,
  FestivalDefinition,
  NpcDefinition,
  NpcId,
  QuestChainDefinition,
  RecipeDefinition,
  SeasonDefinition,
  SeasonId,
  SeasonalMissionDefinition,
  ShortQuestState,
} from '../models/game-save.models';

export const GAME_CONSTANTS = {
  SAVE_VERSION: 2,
  STORAGE_PREFIX: 'cropycle_ng_save_',
  WEEKS_PER_SEASON: 12,
  MAX_WEEKS: 48,
  BASE_DEBT_TARGET: 40,
  CREDITOR_FAVOR_DISCOUNT_HEARTS: 3,
  CREDITOR_FAVOR_DISCOUNT_AMOUNT: 10,
  GOLD_CARD_ID: 'gold_coin',
} as const;

export const QUALITY_MULTIPLIERS: Record<CardQuality, { label: string; badge: string; mult: number }> = {
  normal: { label: '', badge: '', mult: 1 },
  silver: { label: 'คุณภาพดี (Silver)', badge: '⭐', mult: 1.5 },
  gold: { label: 'คุณภาพเยี่ยม (Gold)', badge: '🌟', mult: 2 },
};

export const SEASONS: readonly SeasonDefinition[] = [
  {
    id: 'summer',
    name: 'Summer',
    th: 'ฤดูร้อน',
    icon: '☀️',
    themeClass: 'theme-summer',
    desc: 'พืชฤดูร้อนโตไวขึ้น 1 สัปดาห์ (Wheat, Strawberry, Cotton)',
  },
  {
    id: 'autumn',
    name: 'Autumn',
    th: 'ฤดูใบไม้ร่วง',
    icon: '🍂',
    themeClass: 'theme-autumn',
    desc: 'พืชฤดูใบไม้ร่วงได้ผลผลิตโบนัส +1 (Pumpkin, Cotton, Wheat)',
  },
  {
    id: 'winter',
    name: 'Winter',
    th: 'ฤดูหนาว',
    icon: '❄️',
    themeClass: 'theme-winter',
    desc: 'หิมะตก! แปลงปกติปลูกได้เฉพาะข้าวสาลี (1G) และ Frostberry (เว้นแต่มีเรือนกระจก)',
  },
  {
    id: 'spring',
    name: 'Spring',
    th: 'ฤดูใบไม้ผลิ',
    icon: '🌸',
    themeClass: 'theme-spring',
    desc: 'พืชฤดูใบไม้ผลิโตไวขึ้น 1 สัปดาห์ (Turnip, Strawberry, Wheat)',
  },
];

export const SEASON_MAP: Record<SeasonId, SeasonDefinition> = {
  summer: SEASONS[0],
  autumn: SEASONS[1],
  winter: SEASONS[2],
  spring: SEASONS[3],
};

export const FESTIVALS: Record<number, FestivalDefinition> = {
  6: {
    id: 'lantern_festival',
    week: 6,
    name: 'เทศกาลโคมไฟฤดูร้อน',
    icon: '🏮',
    lantern: '🏮',
    particle: '✨',
    colors: ['#fbbf24', '#f87171', '#fef08a', '#fb923c'],
    desc: 'โคมไฟสว่างไสวทั่วหมู่บ้าน ชาวบ้านรวมตัวกันครบทุกคน!',
  },
  18: {
    id: 'harvest_festival',
    week: 18,
    name: 'เทศกาลเก็บเกี่ยวฟักทอง',
    icon: '🎃',
    lantern: '🎃',
    particle: '🍁',
    colors: ['#f97316', '#dc2626', '#facc15', '#fb923c'],
    desc: 'กลิ่นซุปฟักทองหอมฟุ้ง ชาวบ้านทุกคนออกมาฉลองฤดูเก็บเกี่ยว!',
  },
  30: {
    id: 'starlight_festival',
    week: 30,
    name: 'เทศกาลหิมะและแสงดาว',
    icon: '🌟',
    lantern: '🌟',
    particle: '❄️',
    colors: ['#93c5fd', '#fde68a', '#e0f2fe', '#ffffff'],
    desc: 'ค่ำคืนแห่งดวงดาวกลางฤดูหนาว ชาวบ้านทุกคนมารวมตัวกัน!',
  },
  42: {
    id: 'sakura_festival',
    week: 42,
    name: 'เทศกาลดอกซากุระ',
    icon: '🌸',
    lantern: '🏮',
    particle: '🌸',
    colors: ['#f9a8d4', '#fde68a', '#fbcfe8', '#ffffff'],
    desc: 'ชาวบ้านทุกคนออกมาชมดอกไม้ที่จัตุรัสหมู่บ้าน!',
  },
};

/**
 * Card Catalog preserving prototype economy + strict Card Bartering invariants:
 * - Gold Card = 1G (sellValue === 1, buyValue === 1)
 * - Tier 0 Seeds: sellValue === 0G (prevents infinite seed-flipping exploits), buyValue >= 1G
 * - All tradeable non-currency cards enforce Buy > Sell
 */
export const CARDS: Record<string, CardDefinition> = {
  // --- CURRENCY ---
  gold_coin: {
    id: 'gold_coin',
    type: 'currency',
    tier: 1,
    name: 'Gold Coin',
    th: 'เหรียญทอง',
    icon: '🪙',
    sellValue: 1,
    buyValue: 1,
    desc: 'การ์ดทองคำมูลค่าคงที่ 1G ใช้แลกเปลี่ยนสินค้าในตลาดได้เสมอ',
  },

  // --- STATIONS & MODULAR TOOLS ---
  farm_plot: {
    id: 'farm_plot',
    type: 'station',
    tier: 1,
    name: 'Farm Plot',
    th: 'แปลงปลูก',
    icon: '🟫',
    sellValue: 0,
    buyValue: 6,
    assetValue: 5,
    reqTool: 'hoe',
    desc: 'พื้นที่ปลูกพืช ใช้ร่วมกับจอบ (Hoe) เพื่อลงเมล็ดพันธุ์',
  },
  mill: {
    id: 'mill',
    type: 'station',
    tier: 2,
    name: 'Flour Mill',
    th: 'โรงสี-ปั่น',
    icon: '⚙️',
    sellValue: 0,
    buyValue: 9,
    assetValue: 8,
    reqTool: 'milling',
    desc: 'เครื่องแปรรูปผลผลิตเป็นแป้ง แยม และซุปมูลค่าสูง',
  },
  loom: {
    id: 'loom',
    type: 'station',
    tier: 2,
    name: 'Weaving Loom',
    th: 'กี่ทอผ้า',
    icon: '🧵',
    sellValue: 0,
    buyValue: 12,
    assetValue: 11,
    reqTool: 'weaving',
    desc: 'เครื่องทอฝ้ายเป็นผ้าทอและผ้าพันคอราคาแพง',
  },
  greenhouse: {
    id: 'greenhouse',
    type: 'station',
    tier: 3,
    name: 'Greenhouse',
    th: 'เรือนกระจก',
    icon: '🏡',
    sellValue: 0,
    buyValue: 16,
    assetValue: 15,
    reqTool: 'hoe',
    desc: 'ปลูกพืชได้ทุกฤดูรวมถึงฤดูหนาว และลดเวลาโต -1 สัปดาห์',
  },
  juice_extractor: {
    id: 'juice_extractor',
    type: 'station',
    tier: 2,
    name: 'Juice Extractor',
    th: 'เครื่องคั้นน้ำผลไม้',
    icon: '🧃',
    sellValue: 0,
    buyValue: 10,
    assetValue: 9,
    reqTool: 'milling',
    desc: 'คั้นเบอร์รีและผลไม้สดเป็นน้ำผลไม้และแยมคุณภาพสูง',
  },
  baking_station: {
    id: 'baking_station',
    type: 'station',
    tier: 2,
    name: 'Baking Station',
    th: 'เตาอบขนมปัง',
    icon: '🔥',
    sellValue: 0,
    buyValue: 11,
    assetValue: 10,
    reqTool: 'milling',
    desc: 'อบแป้งสาลีและฟักทองเป็นขนมปังและพายหอมกรุ่น',
  },
  spa_kit: {
    id: 'spa_kit',
    type: 'station',
    tier: 3,
    name: 'Herbal Spa Kit',
    th: 'ชุดสปาสมุนไพร',
    icon: '🛁',
    sellValue: 0,
    buyValue: 14,
    assetValue: 13,
    reqTool: 'frost_craft',
    desc: 'กลั่นสมุนไพรป่าและฟรอสต์เบอร์รีเป็นชุดสปาพรีเมียม',
  },

  // --- SKILLS / TOOLS ---
  hoe: {
    id: 'hoe',
    type: 'tool',
    tier: 1,
    name: 'Iron Hoe',
    th: 'จอบทำไร่',
    icon: '⛏️',
    sellValue: 0,
    buyValue: 5,
    assetValue: 4,
    desc: 'ปลดล็อกการใช้งาน แปลงปลูก (Farm Plot) และ เรือนกระจก',
  },
  milling: {
    id: 'milling',
    type: 'tool',
    tier: 2,
    name: 'Milling Skill',
    th: 'ทักษะโรงสี',
    icon: '🥣',
    sellValue: 0,
    buyValue: 6,
    assetValue: 5,
    desc: 'ปลดล็อกการใช้งาน โรงสี-ปั่น (Flour Mill)',
  },
  weaving: {
    id: 'weaving',
    type: 'tool',
    tier: 2,
    name: 'Weaving Skill',
    th: 'ทักษะเย็บทอ',
    icon: '🪡',
    sellValue: 0,
    buyValue: 8,
    assetValue: 7,
    desc: 'ปลดล็อกการใช้งาน กี่ทอผ้า (Weaving Loom)',
  },
  soil_lore: {
    id: 'soil_lore',
    type: 'tool',
    tier: 2,
    name: 'Soil Mastery',
    th: 'ทักษะบำรุงดิน',
    icon: '📘',
    sellValue: 0,
    buyValue: 10,
    assetValue: 9,
    desc: 'เก็บเกี่ยวพืชจากแปลงปลูกได้ผลผลิตเพิ่ม +1 ใบเสมอ',
  },
  frost_craft: {
    id: 'frost_craft',
    type: 'tool',
    tier: 3,
    name: 'Frost Craft',
    th: 'ทักษะงานหนาว',
    icon: '🧊',
    sellValue: 0,
    buyValue: 10,
    assetValue: 9,
    desc: 'ปลดล็อกสูตร Winter Scarf (มูลค่า 24G) และ Frost Jam',
  },

  // --- TIER 0 SEEDS (Sell = 0G, Buy >= 1G) ---
  turnip_seed: {
    id: 'turnip_seed',
    type: 'good',
    subtype: 'seed',
    tier: 0,
    name: 'Turnip Seed',
    th: 'เมล็ดไชเท้า',
    icon: '🌱',
    sellValue: 0,
    buyValue: 2,
    seasons: ['spring', 'summer', 'autumn'],
    desc: 'เมล็ดพื้นฐาน ปลูกง่าย โตไว (1 เมล็ด → 2 หัวไชเท้า)',
  },
  wheat_seed: {
    id: 'wheat_seed',
    type: 'good',
    subtype: 'seed',
    tier: 0,
    name: 'Wheat Seed',
    th: 'เมล็ดข้าวสาลี',
    icon: '🌾',
    sellValue: 0,
    buyValue: 1,
    seasons: ['spring', 'summer', 'autumn', 'winter'],
    desc: 'เมล็ดตั้งตัวราคา 1G ปลูกได้ทุกฤดูแม้ในหน้าหนาว! (1 เมล็ด → 2 ข้าวสาลี)',
  },
  strawberry_seed: {
    id: 'strawberry_seed',
    type: 'good',
    subtype: 'seed',
    tier: 0,
    name: 'Berry Seed',
    th: 'เมล็ดเบอร์รี',
    icon: '🍓',
    sellValue: 0,
    buyValue: 4,
    seasons: ['spring', 'summer'],
    desc: 'ผลไม้ราคาดี นำไปปั่นทำแยมได้ (1 เมล็ด → 2 สตรอว์เบอร์รี)',
  },
  cotton_seed: {
    id: 'cotton_seed',
    type: 'good',
    subtype: 'seed',
    tier: 0,
    name: 'Cotton Seed',
    th: 'เมล็ดฝ้าย',
    icon: '☁️',
    sellValue: 0,
    buyValue: 4,
    seasons: ['summer', 'autumn'],
    desc: 'วัตถุดิบสำหรับกี่ทอผ้า (1 เมล็ด → 2 ฝ้าย)',
  },
  pumpkin_seed: {
    id: 'pumpkin_seed',
    type: 'good',
    subtype: 'seed',
    tier: 0,
    name: 'Pumpkin Seed',
    th: 'เมล็ดฟักทอง',
    icon: '🎃',
    sellValue: 0,
    buyValue: 5,
    seasons: ['autumn'],
    desc: 'ราชาแห่งฤดูใบไม้ร่วง มูลค่าสูงมาก (1 เมล็ด → 2 ฟักทอง)',
  },
  frostberry_seed: {
    id: 'frostberry_seed',
    type: 'good',
    subtype: 'seed',
    tier: 0,
    name: 'Frost Seed',
    th: 'เมล็ดหิมะ',
    icon: '🫐',
    sellValue: 0,
    buyValue: 5,
    seasons: ['winter'],
    rare: true,
    desc: 'เติบโตได้ดีในหิมะฤดูหนาว! ใช้ทำแยมและย้อมผ้าพันคอ',
  },

  // --- TIER 1 RAW CROPS (Buy > Sell) ---
  wild_herb: {
    id: 'wild_herb',
    type: 'good',
    subtype: 'crop',
    tier: 1,
    name: 'Wild Herb',
    th: 'สมุนไพรป่า',
    icon: '🌿',
    sellValue: 1,
    buyValue: 2,
    desc: 'เก็บได้ฟรีจากชายป่าสัปดาห์ละครั้ง ใช้แลกเมล็ดข้าวสาลีเริ่มต้น',
  },
  turnip: {
    id: 'turnip',
    type: 'good',
    subtype: 'crop',
    tier: 1,
    name: 'Turnip',
    th: 'หัวไชเท้า',
    icon: '🥬',
    sellValue: 2,
    buyValue: 4,
    desc: 'ผักสดกรอบ ขายแลกของหรือส่งภารกิจชาวบ้านได้ดี',
  },
  wheat: {
    id: 'wheat',
    type: 'good',
    subtype: 'crop',
    tier: 1,
    name: 'Wheat',
    th: 'ข้าวสาลี',
    icon: '🌾',
    sellValue: 2,
    buyValue: 4,
    desc: 'นำไปบดในโรงสีเพื่อทำแป้ง แยม หรือซุป',
  },
  strawberry: {
    id: 'strawberry',
    type: 'good',
    subtype: 'crop',
    tier: 1,
    name: 'Strawberry',
    th: 'สตรอว์เบอร์รี',
    icon: '🍓',
    sellValue: 4,
    buyValue: 7,
    desc: 'หวานฉ่ำ มูลค่าขายสูง หรือใช้ทำ Berry Jam',
  },
  cotton: {
    id: 'cotton',
    type: 'good',
    subtype: 'crop',
    tier: 1,
    name: 'Cotton',
    th: 'ปุยฝ้าย',
    icon: '☁️',
    sellValue: 4,
    buyValue: 7,
    desc: 'เส้นใยนุ่ม ใช้ทอเป็นผ้าทอในกี่ทอผ้า',
  },
  pumpkin: {
    id: 'pumpkin',
    type: 'good',
    subtype: 'crop',
    tier: 1,
    name: 'Pumpkin',
    th: 'ฟักทอง',
    icon: '🎃',
    sellValue: 6,
    buyValue: 10,
    desc: 'ฟักทองลูกโตสีทอง ใช้ต้มซุปฟักทองมูลค่าสูง',
  },
  frostberry: {
    id: 'frostberry',
    type: 'good',
    subtype: 'crop',
    tier: 1,
    name: 'Frostberry',
    th: 'ฟรอสต์เบอร์รี',
    icon: '🫐',
    sellValue: 6,
    buyValue: 10,
    desc: 'ผลเบอร์รีหิมะหายาก กลิ่นหอมเย็นสดชื่น',
  },

  // --- TIER 2 & TIER 3 PROCESSED GOODS (Buy > Sell) ---
  flour: {
    id: 'flour',
    type: 'good',
    subtype: 'processed',
    tier: 2,
    name: 'Fine Flour',
    th: 'แป้งสาลี',
    icon: '🥖',
    sellValue: 7,
    buyValue: 11,
    desc: 'แป้งเนื้อละเอียดจากโรงสี มูลค่าพุ่งกว่าข้าวสาลีดิบ',
  },
  berry_jam: {
    id: 'berry_jam',
    type: 'good',
    subtype: 'processed',
    tier: 2,
    name: 'Berry Jam',
    th: 'แยมเบอร์รี',
    icon: '🫙',
    sellValue: 11,
    buyValue: 16,
    desc: 'แยมโฮมเมดสูตรคุณปู่ หอมหวาน ขายได้ราคาดีมาก',
  },
  pumpkin_soup: {
    id: 'pumpkin_soup',
    type: 'good',
    subtype: 'processed',
    tier: 2,
    name: 'Golden Soup',
    th: 'ซุปฟักทอง',
    icon: '🍲',
    sellValue: 15,
    buyValue: 20,
    desc: 'ซุปอุ่นๆ หอมมัน ชาวบ้านและเสี่ยกำพลชื่นชอบเป็นพิเศษ',
  },
  cloth: {
    id: 'cloth',
    type: 'good',
    subtype: 'processed',
    tier: 2,
    name: 'Woven Cloth',
    th: 'ผ้าทอมือ',
    icon: '🧶',
    sellValue: 12,
    buyValue: 18,
    desc: 'ผ้าฝ้ายทอมือเนื้อแน่น สามารถขายหรือนำไปเย็บเป็นผ้าพันคอต่อได้',
  },
  frost_jam: {
    id: 'frost_jam',
    type: 'good',
    subtype: 'processed',
    tier: 3,
    name: 'Frost Jam',
    th: 'แยมหิมะ',
    icon: '❄️',
    sellValue: 16,
    buyValue: 22,
    desc: 'แยมสีฟ้าใสจากฟรอสต์เบอร์รี ของดีหายากประจำฤดูหนาว',
  },
  winter_scarf: {
    id: 'winter_scarf',
    type: 'good',
    subtype: 'processed',
    tier: 3,
    name: 'Winter Scarf',
    th: 'ผ้าพันคอ',
    icon: '🧣',
    sellValue: 24,
    buyValue: 32,
    desc: 'สุดยอดงานฝีมือ! ทอจากผ้าทอมือย้อมสีฟรอสต์เบอร์รี',
  },
};

export const RECIPES: readonly RecipeDefinition[] = [
  // Crop Growing Recipes
  {
    id: 'grow_turnip',
    stations: ['farm_plot', 'greenhouse'],
    reqTool: 'hoe',
    inputs: [{ cardId: 'turnip_seed', qty: 1 }],
    outputCardId: 'turnip',
    qty: 2,
    turns: 2,
    favSeasons: ['spring'],
  },
  {
    id: 'grow_wheat',
    stations: ['farm_plot', 'greenhouse'],
    reqTool: 'hoe',
    inputs: [{ cardId: 'wheat_seed', qty: 1 }],
    outputCardId: 'wheat',
    qty: 2,
    turns: 2,
    favSeasons: ['spring', 'summer', 'autumn'],
    winterHardy: true,
  },
  {
    id: 'grow_strawberry',
    stations: ['farm_plot', 'greenhouse'],
    reqTool: 'hoe',
    inputs: [{ cardId: 'strawberry_seed', qty: 1 }],
    outputCardId: 'strawberry',
    qty: 2,
    turns: 3,
    favSeasons: ['spring', 'summer'],
  },
  {
    id: 'grow_cotton',
    stations: ['farm_plot', 'greenhouse'],
    reqTool: 'hoe',
    inputs: [{ cardId: 'cotton_seed', qty: 1 }],
    outputCardId: 'cotton',
    qty: 2,
    turns: 3,
    favSeasons: ['summer', 'autumn'],
  },
  {
    id: 'grow_pumpkin',
    stations: ['farm_plot', 'greenhouse'],
    reqTool: 'hoe',
    inputs: [{ cardId: 'pumpkin_seed', qty: 1 }],
    outputCardId: 'pumpkin',
    qty: 2,
    turns: 3,
    favSeasons: ['autumn'],
  },
  {
    id: 'grow_frostberry',
    stations: ['farm_plot', 'greenhouse'],
    reqTool: 'hoe',
    inputs: [{ cardId: 'frostberry_seed', qty: 1 }],
    outputCardId: 'frostberry',
    qty: 2,
    turns: 2,
    favSeasons: ['winter'],
    winterHardy: true,
  },

  // Crafting & Processing Chains
  {
    id: 'make_flour',
    stations: ['mill', 'flour_mill', 'baking_station'],
    reqTool: 'milling',
    inputs: [{ cardId: 'wheat', qty: 2 }],
    outputCardId: 'flour',
    qty: 1,
    turns: 2,
  },
  {
    id: 'make_jam',
    stations: ['mill', 'juice_extractor'],
    reqTool: 'milling',
    inputs: [
      { cardId: 'strawberry', qty: 1 },
      { cardId: 'wheat', qty: 1 },
    ],
    outputCardId: 'berry_jam',
    qty: 1,
    turns: 2,
  },
  {
    id: 'make_soup',
    stations: ['mill', 'baking_station'],
    reqTool: 'milling',
    inputs: [
      { cardId: 'pumpkin', qty: 1 },
      { cardId: 'wheat', qty: 1 },
    ],
    outputCardId: 'pumpkin_soup',
    qty: 1,
    turns: 2,
  },
  {
    id: 'make_frost_jam',
    stations: ['mill', 'juice_extractor', 'spa_kit'],
    reqTool: 'frost_craft',
    inputs: [
      { cardId: 'frostberry', qty: 1 },
      { cardId: 'wheat', qty: 1 },
    ],
    outputCardId: 'frost_jam',
    qty: 1,
    turns: 2,
  },
  {
    id: 'make_cloth',
    stations: ['loom'],
    reqTool: 'weaving',
    inputs: [{ cardId: 'cotton', qty: 2 }],
    outputCardId: 'cloth',
    qty: 1,
    turns: 2,
  },
  {
    id: 'make_scarf',
    stations: ['loom'],
    reqTool: 'frost_craft',
    inputs: [
      { cardId: 'cloth', qty: 1 },
      { cardId: 'frostberry', qty: 1 },
    ],
    outputCardId: 'winter_scarf',
    qty: 1,
    turns: 3,
  },
];

export const NPCS: Record<NpcId, NpcDefinition> = {
  grandpa: {
    id: 'grandpa',
    name: 'คุณปู่',
    role: 'เจ้าของฟาร์มรุ่นก่อน',
    avatar: '👴',
    dialogues: [
      '“ค่อยๆ ทำไปนะหลาน... เก็บสมุนไพรริมป่า แลกเมล็ดข้าวสาลีราคา 1G แล้วลงปลูก เดี๋ยวที่นาก็กลับมามีชีวิตชีวาเอง!”',
      '“จำไว้นะหลาน ถ้าได้ข้าวสาลีหรือผลไม้เยอะแล้ว ลองหาซื้อโรงสีหรือกี่ทอผ้ามาแปรรูปดู มูลค่าจะพุ่งขึ้นหลายเท่าเลยล่ะ”',
      '“แวะไปคุยกับชาวบ้านในหมู่บ้านบ่อยๆ นะ ป้าสมศรี ช่างต้อม และมิ้นท์มีภารกิจดีๆ ที่ช่วยปลดล็อกเครื่องมือให้หลานด้วย”',
      '“หน้าหนาวถึงหิมะจะตก แต่ข้าวสาลี (1G) กับฟรอสต์เบอร์รียังโตได้นะหลาน ไม่ต้องห่วงว่าจะตั้งตัวไม่ได้!”',
    ],
  },
  kamphon: {
    id: 'kamphon',
    name: 'เสี่ยกำพล',
    role: 'เจ้าหนี้ประจำหมู่บ้าน',
    avatar: '🎩',
    dialogues: [
      '“ที่นาผืนนี้ปู่เอ็งติดหนี้ข้าอยู่! ฤดูร้อนนี้เอาผลผลิตหรือของในกระเป๋ามาส่งใช้หนี้ให้มูลค่าครบเป้าภายในสิ้นฤดู ถ้าทำไม่ได้ก็ถือว่าพลาดโอกาสนี้ไปเลยนะ!”',
      '“หืม... ส่งงานตรงเวลาใช้ได้นี่นา แต่อย่าเพิ่งเหลิงล่ะ ยังเหลือทางอีกไกล”',
      '“จริงๆ สมัยหนุ่มๆ ข้ากับปู่เอ็งก็เคยช่วยกันบุกเบิกหมู่บ้านนี้มาก่อน... ปู่เอ็งดื้อจะตายไป แต่ใจสู้เหมือนเอ็งนี่แหละ”',
      '“เอ็งทำให้ข้านึกถึงวันเก่าๆ... ถ้าทำภารกิจให้ข้าสำเร็จ ข้าจะลดเป้าหมายภารกิจประจำฤดูให้เป็นพิเศษเลย!”',
    ],
  },
  somsri: {
    id: 'somsri',
    name: 'ป้าสมศรี',
    role: 'เจ้าของร้านเมล็ดพันธุ์',
    avatar: '👩‍🌾',
    dialogues: [
      '“ยินดีต้อนรับกลับหมู่บ้านนะหลาน! ที่นาของคุณปู่อาจจะเก่าหน่อย แต่ดินที่นี่อุดมสมบูรณ์ที่สุดในหุบเขาเลยนะ”',
      '“อุ๊ย! ผักจากแปลงหลานสดกรอบจังเลย ป้าจำกลิ่นดินแบบนี้ได้ดีเลยล่ะ”',
      '“หลานขยันแบบนี้ มาช่วยงานป้าสิ ป้ามีเมล็ดพันธุ์หายากกับส่วนลดพิเศษเตรียมไว้ให้ด้วยนะ!”',
      '“สำหรับหลานคนเก่ง มีภารกิจสนุกๆ รออยู่เสมอเลยจ้ะ สู้ๆ นะ”',
    ],
  },
  tom: {
    id: 'tom',
    name: 'ช่างต้อม',
    role: 'ช่างตีเหล็กและเครื่องจักร',
    avatar: '🔨',
    dialogues: [
      '“โย่ว! หลานคุณปู่ใช่ไหม? ถ้าอยากทำเงินให้ไว อย่าขายแต่ผักดิบ ลองหาซื้อโรงสีกับกี่ทอผ้าไปแปรรูปดูสิ!”',
      '“โอ้ ของดีเลยนี่! ขอบใจมาก กำลังหิวอยู่พอดี”',
      '“ฝีมือใช้ได้นี่นา! มาช่วยงานโรงตีเหล็กพี่สิ เดี๋ยวพี่มีส่วนลดค่าเครื่องจักรกับของดีตอบแทนให้!”',
      '“รู้ไหมว่ากี่ทอผ้าถ้าจับคู่กับสีย้อมจากฟรอสต์เบอร์รี จะได้ผ้าพันคอที่แพงที่สุดในหมู่บ้านเลยนะ”',
    ],
  },
  mint: {
    id: 'mint',
    name: 'มิ้นท์',
    role: 'นักพฤกษศาสตร์เพื่อนบ้าน',
    avatar: '👒',
    dialogues: [
      '“สวัสดีค่ะ! มิ้นท์อยู่บ้านข้างๆ นี่เอง ดีใจจังที่มีคนมาดูแลฟาร์มคุณปู่อีกครั้ง ถ้าสงสัยเรื่องฤดูกาลถามมิ้นท์ได้เสมอนะคะ”',
      '“ว้าว สีสวยจังเลยค่ะ! มิ้นท์ขอเก็บตัวอย่างไปจดบันทึกวิจัยหน่อยนะคะ”',
      '“ถ้าช่วยงานวิจัยของมิ้นท์สำเร็จ มิ้นท์จะแบ่งเมล็ดพันธุ์ตามฤดูกาลให้ทุกต้นฤดูเลยนะคะ!”',
      '“สูตรแปรรูปที่คุณคิดขึ้นกลายเป็นของขึ้นชื่อประจำหมู่บ้านไปแล้วค่ะ!”',
    ],
  },
};

export const SEASONAL_STORY_MISSIONS: readonly SeasonalMissionDefinition[] = [
  {
    id: 'story_repay_grandpa_debt',
    storyOrder: 1,
    season: 'summer',
    objectiveType: 'deliver_value',
    failBehavior: 'forfeit_bag',
    npcId: 'kamphon',
    icon: '⚖️',
    title: 'ใช้หนี้คุณปู่',
    desc: 'เลือกผลผลิต สินค้าแปรรูป หรือเหรียญทองจากกระเป๋า ส่งให้เสี่ยกำพลให้มูลค่าขายรวมมากกว่าหรือเท่ากับเป้าหมาย',
    introLines: [
      {
        npcId: 'kamphon',
        text: '“อ้าว! นี่หลานของตาเฒ่าเจ้าของฟาร์มสินะ... ฟังให้ดี ที่นาผืนนี้ปู่เอ็งติดหนี้ข้าไว้อยู่!”',
      },
      {
        npcId: 'kamphon',
        text: '“ฤดูร้อนนี้ (12 สัปดาห์) หาผลผลิตหรือของในกระเป๋ามาส่งใช้หนี้ให้มูลค่าครบเป้าให้ได้ สิ้นฤดูข้าจะแวะมาทวงถึงที่ ถ้ามีไม่ครบข้าจะรับของในกระเป๋าไปทั้งหมดเท่าที่มีนะ!”',
      },
      {
        npcId: 'grandpa',
        text: '“ไม่ต้องกังวลไปนะหลาน... เดี๋ยวปู่จะสอนวิธีเก็บของป่า แลกเมล็ด และปลูกข้าวสาลีให้ก่อน ค่อยๆ ทำไป เดี๋ยวก็หาของใช้หนี้เสี่ยกำพลได้ทันแน่นอน!”',
      },
    ],
    seasonEndPrompt:
      '“หมดฤดูร้อนแล้วนะหลาน! ถึงเวลานัดใช้หนี้คุณปู่แล้ว ไหนเอาผลผลิตหรือของในกระเป๋ามาวางส่งให้ข้าดูหน่อยซิ ครบตามเป้าหรือเปล่า?”',
    doneLines: [
      {
        npcId: 'kamphon',
        text: '“ไม่เลวเลยหลาน! รับของใช้หนี้ครบถ้วนแล้ว ข้ายกหนี้ของคุณปู่ให้ทั้งหมดเลย ตั้งแต่นี้ไปฟาร์มนี้เป็นของเอ็งเต็มตัวแล้วนะ!”',
      },
      {
        npcId: 'grandpa',
        text: '“ปู่ภูมิใจในตัวหลานมากเลย! รักษาที่นาผืนนี้ไว้ได้สำเร็จแล้ว ต่อไปเรามาพัฒนาฟาร์มให้รุ่งเรืองไปด้วยกันนะ!”',
      },
    ],
    failLines: [
      {
        npcId: 'kamphon',
        text: '“เฮ้อ... หมดฤดูร้อนแล้วยังหาของมาส่งไม่ครบเป้าสินะ เอาเถอะ! ข้ายอมรับของทั้งหมดในกระเป๋าเอ็งเท่าที่มีเพื่อหักล้างหนี้แล้วจบกันแค่นี้ ฤดูหน้าก็เริ่มหาทุนกันใหม่จากศูนย์ล่ะ!”',
      },
      {
        npcId: 'grandpa',
        text: '“ไม่เป็นไรนะหลาน... อย่างน้อยที่นากับแปลงปลูกของเราก็ยังอยู่ครบ! พอเข้าฤดูใบไม้ร่วงค่อยเก็บสมุนไพรป่าตั้งตัวกันใหม่ได้เสมอ ปู่เอาใจช่วยนะ!”',
      },
    ],
    baseGoldReward: 5,
    heartGain: 1,
    onTimeBonusGold: 3,
  },
  {
    id: 'story_autumn_stockpile',
    storyOrder: 2,
    season: 'autumn',
    objectiveType: 'assets',
    npcId: 'somsri',
    icon: '🍂',
    title: 'คลังเสบียงรับลมหนาว',
    desc: 'ขยายแปลงปลูกและสะสมผลผลิตแปรรูปให้ฟาร์มมั่นคง ก่อนที่ลมหนาวจะพัดมาเยือนหุบเขา',
    introLines: [
      {
        npcId: 'somsri',
        text: '“เข้าสู่ฤดูใบไม้ร่วงแล้วจ้ะหลาน! ช่วงนี้พืชฤดูใบไม้ร่วงได้ผลผลิตโบนัส +1 ด้วยนะ”',
      },
      {
        npcId: 'mint',
        text: '“ฟักทองกับฝ้ายจะโตงามเป็นพิเศษในฤดูนี้เลยค่ะ เหมาะแก่การขยายฟาร์มและเก็บเสบียงก่อนหน้าหนาวมาก!”',
      },
      {
        npcId: 'somsri',
        text: '“ป้าอยากให้หลานช่วยขยายฟาร์มและสะสมมูลค่าทรัพย์สินให้ถึงเป้าก่อนลมหนาวจะมาเยือนหมู่บ้านเรานะจ๊ะ!”',
      },
    ],
    seasonEndPrompt:
      '“ลมหนาวเริ่มพัดมาแล้วจ้ะหลาน ป้าแวะมาตรวจดูความพร้อมของฟาร์มก่อนเข้าฤดูหนาว ทรัพย์สินฟาร์มของเราถึงเป้าหมายหรือยังจ๊ะ?”',
    doneLines: [
      {
        npcId: 'somsri',
        text: '“เก่งมากจ้ะหลาน! คลังเสบียงแน่นปึ้กแบบนี้ หน้าหนาวปีนี้หมู่บ้านเราอุ่นใจแน่นอน!”',
      },
      {
        npcId: 'grandpa',
        text: '“ฟาร์มเราโตขึ้นเยอะเลยนะหลาน เตรียมรับมือฤดูหนาวได้อย่างสบายใจแล้วล่ะ!”',
      },
    ],
    failLines: [
      {
        npcId: 'somsri',
        text: '“ไม่เป็นไรนะหลาน ฤดูใบไม้ร่วงผ่านไปไวเหลือเกิน ถึงจะยังไม่ถึงเป้าแต่ของที่สร้างไว้ก็ยังอยู่ครบจ้ะ”',
      },
      {
        npcId: 'grandpa',
        text: '“สู้ต่อไปนะหลาน หน้าหนาวยังมีข้าวสาลีกับฟรอสต์เบอร์รีให้ตั้งตัวได้เสมอ!”',
      },
    ],
    baseGoldReward: 6,
    heartGain: 1,
    onTimeBonusGold: 4,
  },
  {
    id: 'story_winter_warmth',
    storyOrder: 3,
    season: 'winter',
    objectiveType: 'assets',
    npcId: 'tom',
    icon: '❄️',
    title: 'ฟาร์มกลางหิมะที่อบอุ่น',
    desc: 'พิสูจน์ว่าฟาร์มคุณปู่ยังสร้างรายได้และงานฝีมือได้ดีแม้ท่ามกลางหิมะฤดูหนาว',
    introLines: [
      {
        npcId: 'tom',
        text: '“โย่ว! หิมะตกหนักแบบนี้ แปลงปกติปลูกได้แค่ข้าวสาลีกับฟรอสต์เบอร์รีนะ”',
      },
      {
        npcId: 'tom',
        text: '“แต่ถ้าใช้โรงสีหรือกี่ทอผ้าแปรรูปของดีๆ ฟาร์มก็โตได้สบาย! ฤดูหนาวนี้มาลองปั้นมูลค่าฟาร์มให้ถึงเป้าให้พี่ดูหน่อย!”',
      },
    ],
    seasonEndPrompt:
      '“หิมะเริ่มละลายแล้ว! พี่แวะมาดูผลงานช่วงหน้าหนาวของฟาร์มเราสักหน่อย เป็นไงบ้าง ถึงเป้าหมายที่ตั้งไว้ไหม?”',
    doneLines: [
      {
        npcId: 'tom',
        text: '“สุดยอดไปเลย! ขนาดหิมะตกหนักยังทำฟาร์มรุ่งขนาดนี้ คุณปู่ต้องภูมิใจแน่ๆ!”',
      },
      {
        npcId: 'mint',
        text: '“เก่งมากๆ เลยค่ะ ผลงานฤดูหนาวของคุณกลายเป็นตัวอย่างให้ชาวบ้านทั้งหุบเขาเลย!”',
      },
    ],
    failLines: [
      {
        npcId: 'tom',
        text: '“หน้าหนาวมันโหดจริงๆ แหละ ไม่ต้องเสียดายนะ ถือเป็นประสบการณ์ เดี๋ยวพอเข้าฤดูใบไม้ผลิก็ลุยกันใหม่ได้เลย!”',
      },
    ],
    baseGoldReward: 8,
    heartGain: 1,
    onTimeBonusGold: 5,
  },
  {
    id: 'story_spring_revival',
    storyOrder: 4,
    season: 'spring',
    objectiveType: 'assets',
    npcId: 'mint',
    icon: '🌸',
    title: 'ฟื้นฟูสวนมรดกคุณปู่',
    desc: 'เมื่อฤดูใบไม้ผลิเวียนมาถึง มาพัฒนาฟาร์มคุณปู่ให้เบ่งบานและรุ่งเรืองที่สุดในหุบเขากันเถอะ!',
    introLines: [
      {
        npcId: 'mint',
        text: '“สวัสดีฤดูใบไม้ผลิค่ะ! ดอกไม้บานเต็มหุบเขาแล้ว ช่วงนี้พืชฤดูใบไม้ผลิโตไวขึ้น 1 สัปดาห์เลยนะคะ”',
      },
      {
        npcId: 'grandpa',
        text: '“เผลอแป๊บเดียวก็ใกล้ครบ 1 ปีแล้วนะหลาน ปู่อยากเห็นฟาร์มเรากลับมามีชีวิตชีวาเหมือนวันวานอีกครั้งจัง”',
      },
      {
        npcId: 'mint',
        text: '“มาช่วยกันพัฒนาฟาร์มคุณปู่ให้มูลค่าถึงเป้าเพื่อปิดปีแรกอย่างสวยงามกันเถอะค่ะ!”',
      },
    ],
    seasonEndPrompt:
      '“จะจบฤดูใบไม้ผลิแล้วค่ะ มิ้นท์แวะมาจดบันทึกผลการฟื้นฟูฟาร์มคุณปู่ในฤดูนี้ เป็นยังไงบ้างคะ ถึงเป้าหมายไหมเอ่ย?”',
    doneLines: [
      {
        npcId: 'mint',
        text: '“ยินดีด้วยค่ะ! ฟาร์มคุณปู่กลับมามีชีวิตชีวาและโด่งดังไปทั่วทั้งหุบเขาแล้วนะคะ!”',
      },
      {
        npcId: 'kamphon',
        text: '“ฮ่าๆ ข้ายอมรับเลยว่าเอ็งมีฝีมือไม่แพ้ปู่เอ็งสมัยหนุ่มๆ จริงๆ!”',
      },
      {
        npcId: 'grandpa',
        text: '“ขอบใจมากนะหลาน... จากนี้ไปฟาร์มของเราจะมีแต่เรื่องราวดีๆ รออยู่แน่นอน!”',
      },
    ],
    failLines: [
      {
        npcId: 'mint',
        text: '“เสียดายนิดหน่อยที่ยังไม่ถึงเป้าในฤดูนี้ แต่ฟาร์มคุณปู่ก็เติบโตขึ้นเยอะเลยค่ะ”',
      },
      {
        npcId: 'grandpa',
        text: '“ปีใหม่ฟ้าใหม่ เดี๋ยวฤดูร้อนหน้าเรามาลุยกันต่อนะหลาน!”',
      },
    ],
    baseGoldReward: 10,
    heartGain: 1,
    onTimeBonusGold: 6,
  },
];

export const REPEATABLE_SEASONAL_MISSIONS: Record<SeasonId, SeasonalMissionDefinition> = {
  summer: {
    id: 'repeat_summer_harvest',
    season: 'summer',
    objectiveType: 'assets',
    npcId: 'kamphon',
    icon: '☀️',
    title: 'มหกรรมผลผลิตฤดูร้อน',
    desc: 'เร่งเพาะปลูกและแปรรูปผลผลิตฤดูร้อนเพื่อขยายมูลค่าฟาร์มให้เติบโตยิ่งขึ้น',
    introLines: [
      {
        npcId: 'kamphon',
        text: '“เข้าสู่ฤดูร้อนอีกปีแล้วนะหลาน! รอบนี้ข้าตั้งเป้ามหกรรมผลผลิตฤดูร้อนไว้ให้ ลองขยายมูลค่าฟาร์มให้ถึงเป้าภายใน 12 สัปดาห์ดูสิ!”',
      },
    ],
    seasonEndPrompt:
      '“หมดฤดูร้อนแล้ว! ไหนดูซิว่าผลประกอบการฟาร์มฤดูนี้ถึงเป้าที่ข้าตั้งไว้ไหม?”',
    doneLines: [
      {
        npcId: 'kamphon',
        text: '“ฤดูร้อนปีนี้ผลประกอบการยอดเยี่ยมมากหลาน! เอาโบนัสไปต่อยอดเลย!”',
      },
    ],
    failLines: [
      {
        npcId: 'kamphon',
        text: '“ฤดูนี้ยังไม่ถึงเป้าสินะ ไม่เป็นไร เตรียมลุยฤดูใบไม้ร่วงต่อได้เลย!”',
      },
    ],
    baseGoldReward: 6,
    heartGain: 1,
    onTimeBonusGold: 4,
  },
  autumn: {
    id: 'repeat_autumn_harvest',
    season: 'autumn',
    objectiveType: 'assets',
    npcId: 'somsri',
    icon: '🍂',
    title: 'ฤดูเก็บเกี่ยวทองคำ',
    desc: 'ใช้จังหวะโบนัสผลผลิตฤดูใบไม้ร่วงสร้างมูลค่าทรัพย์สินให้ถึงเป้าหมาย',
    introLines: [
      {
        npcId: 'somsri',
        text: '“ฤดูใบไม้ร่วงเวียนมาอีกแล้วจ้ะหลาน! มาใช้โบนัสผลผลิต +1 ของฤดูนี้ปั้นมูลค่าฟาร์มให้ถึงเป้ากันเถอะ!”',
      },
    ],
    seasonEndPrompt:
      '“จบฤดูใบไม้ร่วงแล้วจ้ะหลาน มาตรวจผลเก็บเกี่ยวทองคำของฤดูนี้กันหน่อยซิ!”',
    doneLines: [
      {
        npcId: 'somsri',
        text: '“ฟักทองและผลผลิตฤดูใบไม้ร่วงปีนี้งามมากจ้ะ ป้าภูมิใจในตัวหลานจริงๆ!”',
      },
    ],
    failLines: [
      {
        npcId: 'somsri',
        text: '“ไม่เป็นไรจ้ะหลาน ฤดูหน้าค่อยลุยกันใหม่นะ!”',
      },
    ],
    baseGoldReward: 6,
    heartGain: 1,
    onTimeBonusGold: 4,
  },
  winter: {
    id: 'repeat_winter_craft',
    season: 'winter',
    objectiveType: 'assets',
    npcId: 'tom',
    icon: '❄️',
    title: 'ช่างฝีมือแห่งเหมันต์',
    desc: 'ใช้เครื่องแปรรูปและพืชทนหนาวรักษามูลค่าฟาร์มให้เติบโตข้ามฤดูหนาว',
    introLines: [
      {
        npcId: 'tom',
        text: '“หน้าหนาวกลับมาแล้ว! ได้เวลาโชว์ฝีมือเครื่องแปรรูปกับฟรอสต์เบอร์รี ปั้นมูลค่าฟาร์มให้ถึงเป้าก่อนหิมะละลายเลย!”',
      },
    ],
    seasonEndPrompt:
      '“หมดหน้าหนาวแล้ว! ไหนพี่ขอเช็กผลงานช่างฝีมือแห่งเหมันต์หน่อยซิ!”',
    doneLines: [
      {
        npcId: 'tom',
        text: '“ฝีมือแปรรูปหน้าหนาวไม่เป็นสองรองใครจริงๆ เอารางวัลไปเลย!”',
      },
    ],
    failLines: [
      {
        npcId: 'tom',
        text: '“หน้าหนาวรอบนี้พลาดไปนิดเดียว ไม่เป็นไร ไปต่อฤดูใบไม้ผลิกัน!”',
      },
    ],
    baseGoldReward: 8,
    heartGain: 1,
    onTimeBonusGold: 5,
  },
  spring: {
    id: 'repeat_spring_bloom',
    season: 'spring',
    objectiveType: 'assets',
    npcId: 'mint',
    icon: '🌸',
    title: 'เทศกาลบุปผาและผลผลิต',
    desc: 'ปลูกพืชฤดูใบไม้ผลิที่โตไวและต่อยอดฟาร์มให้รุ่งเรืองรับปีใหม่',
    introLines: [
      {
        npcId: 'mint',
        text: '“ฤดูใบไม้ผลิมาถึงแล้วค่ะ! ช่วงนี้พืชโตไวมาก มาช่วยกันต่อยอดฟาร์มให้ถึงเป้าก่อนขึ้นปีใหม่กันนะคะ!”',
      },
    ],
    seasonEndPrompt:
      '“จะหมดฤดูใบไม้ผลิแล้วค่ะ มิ้นท์แวะมาดูผลลัพธ์ของฤดูนี้ค่ะ ถึงเป้าหมายไหมคะ?”',
    doneLines: [
      {
        npcId: 'mint',
        text: '“ฟาร์มฤดูใบไม้ผลิสดใสและเติบโตขึ้นมากเลยค่ะ เก่งมากๆ เลย!”',
      },
    ],
    failLines: [
      {
        npcId: 'mint',
        text: '“ไม่เป็นไรค่ะ ปีใหม่ฟ้าใหม่ ลุยกันต่อในฤดูร้อนนะคะ!”',
      },
    ],
    baseGoldReward: 8,
    heartGain: 1,
    onTimeBonusGold: 5,
  },
};

export const QUEST_PERKS: readonly { id: string; icon: string; label: string }[] = [
  { id: 'frostberry_stock', icon: '❄️', label: 'ปลดล็อกเมล็ด Frostberry ในร้านทุกฤดู' },
  { id: 'somsri_seed_discount', icon: '🏷️', label: 'ส่วนลดเมล็ดพันธุ์ในร้าน -1G' },
  { id: 'tom_station_discount', icon: '🔨', label: 'ส่วนลดเครื่องจักรในตลาด -2G' },
  { id: 'mint_seasonal_seed', icon: '🌱', label: 'รับเมล็ดฟรี 1 ซองทุกต้นฤดูใหม่' },
  { id: 'mint_processed_bonus', icon: '✨', label: 'สินค้าแปรรูปมูลค่าขาย +1G' },
  { id: 'debt_discount_10', icon: '⚖️', label: 'ลดเป้าหมายภารกิจรายฤดู -10G' },
  { id: 'winter_glass', icon: '🧊', label: 'โดมกันหนาว: แปลงปลูกปกติปลูกพืชได้ทุกชนิดในฤดูหนาว' },
];

export const QUEST_CHAINS: readonly QuestChainDefinition[] = [
  {
    id: 'grandpa_jam',
    title: 'สูตรแยมคุณปู่ที่หายไป',
    icon: '🫙',
    steps: [
      {
        npcId: 'somsri',
        reqHearts: 0,
        title: 'ช่วยป้าสมศรีค้นสมุดบันทึก',
        desc: 'ป้าสมศรีจำได้ว่าเคยเก็บสมุดสูตรของคุณปู่ไว้หลังร้าน ขอผักสดไปจัดแผงหน่อยนะ',
        reqs: [
          { cardId: 'turnip', qty: 1 },
          { cardId: 'wheat', qty: 1 },
        ],
        hearts: { somsri: 1 },
        reward: {
          type: 'tool',
          id: 'milling',
          perk: 'frostberry_stock',
          label: '🥣 ทักษะโรงสี + ❄️ ปลดล็อกเมล็ด Frostberry ทุกฤดู',
        },
        doneText:
          '“เจอแล้วจ้ะ! สมุดสูตรแยมของคุณปู่ แถมป้าสอนวิธีใช้โรงสีและเปิดขายเมล็ด Frostberry ให้ทุกฤดูเลยนะ ลองเอาสมุดไปให้มิ้นท์ช่วยแกะลายมือดูสิ!”',
      },
      {
        npcId: 'mint',
        reqHearts: 1,
        title: 'ให้มิ้นท์ช่วยถอดสูตรแยม',
        desc: 'มิ้นท์ตื่นเต้นมากกับสูตรคุณปู่ ขอสตรอว์เบอร์รีสดไปทดลองวัดความหวาน',
        reqs: [{ cardId: 'strawberry', qty: 2 }],
        hearts: { mint: 1 },
        reward: {
          type: 'card',
          id: 'strawberry_seed',
          qty: 2,
          perk: 'mint_seasonal_seed',
          label: '🍓 เมล็ดเบอร์รี ×2 + 🌱 รับเมล็ดฟรี 1 ซองทุกต้นฤดู',
        },
        doneText:
          '“ถอดสูตรสำเร็จแล้วค่ะ! ต่อไปทุกต้นฤดูมิ้นท์จะแวะเอาเมล็ดฟรีมาฝาก 1 ซองนะคะ ลองทำแยมไปให้เสี่ยกำพลชิมดูสิ!”',
      },
      {
        npcId: 'kamphon',
        reqHearts: 2,
        title: 'แยมรำลึกความหลัง',
        desc: 'นำแยมเบอร์รีสูตรคุณปู่ไปให้เสี่ยกำพลชิม',
        reqs: [{ cardId: 'berry_jam', qty: 1 }],
        hearts: { kamphon: 2, somsri: 1 },
        reward: {
          type: 'meta',
          id: 'artisan_seal',
          perk: 'debt_discount_10',
          label: '🏅 Artisan Seal (+1 มูลค่าแปรรูป) + ⚖️ ลดเป้าหมายภารกิจรายฤดู -10G',
        },
        doneText:
          '“รสชาตินี้... เหมือนที่ปู่เอ็งเคยตักแบ่งให้ข้ากินตอนหนุ่มๆ เป๊ะเลย! ข้าลดเป้าหมายภารกิจให้ 10G พร้อมมอบตราช่างฝีมือของปู่ให้เอ็งเลย!”',
      },
    ],
  },
  {
    id: 'winter_loom',
    title: 'กี่ทอผ้าแห่งหุบเขา',
    icon: '🧣',
    steps: [
      {
        npcId: 'tom',
        reqHearts: 0,
        title: 'เสบียงสำหรับโรงตีเหล็ก',
        desc: 'ช่างต้อมกำลังซ่อมฟันเฟืองเครื่องจักร ขอข้าวสาลีทำเสบียงหน่อย',
        reqs: [{ cardId: 'wheat', qty: 2 }],
        hearts: { tom: 1 },
        reward: {
          type: 'tool',
          id: 'weaving',
          perk: 'tom_station_discount',
          label: '🪡 ทักษะเย็บทอ + 🔨 ลดราคาเครื่องจักรในตลาด -2G',
        },
        doneText:
          '“ขอบใจมาก! พี่สอนพื้นฐานการทอผ้าและลดราคาเครื่องจักรในตลาดให้ 2 แต้มเลย เดี๋ยวลองไปคุยกับมิ้นท์เรื่องสีย้อมผ้าธรรมชาติดูนะ!”',
      },
      {
        npcId: 'mint',
        reqHearts: 2,
        title: 'ทดลองเส้นใยฝ้ายกับสีย้อมหิมะ',
        desc: 'มิ้นท์อยากลองย้อมปุยฝ้ายด้วยสูตรสีทนหนาว ขอปุยฝ้ายสดมาทดลอง',
        reqs: [{ cardId: 'cotton', qty: 2 }],
        hearts: { mint: 1 },
        reward: {
          type: 'tool',
          id: 'frost_craft',
          perk: 'mint_processed_bonus',
          label: '🧊 ทักษะงานหนาว + ✨ สินค้าแปรรูปมูลค่าขาย +1G',
        },
        doneText:
          '“สำเร็จค่ะ! มิ้นท์สอนทักษะงานหนาวให้แล้ว แถมสินค้าแปรรูปของคุณขายได้ราคาเพิ่ม +1G ด้วยนะ เอาผ้าทอไปอวดช่างต้อมกัน!”',
      },
      {
        npcId: 'tom',
        reqHearts: 2,
        title: 'ผ้าทอมือชั้นยอด',
        desc: 'นำผ้าทอมือที่ทอเองไปให้ช่างต้อมช่วยตรวจสอบคุณภาพ',
        reqs: [{ cardId: 'cloth', qty: 1 }],
        hearts: { tom: 2, mint: 1 },
        reward: {
          type: 'card',
          id: 'gold_coin',
          qty: 8,
          perk: 'winter_glass',
          label: '🪙 เหรียญทอง ×8 + 🧊 โดมกันหนาว (ปลูกพืชได้ทุกชนิดในฤดูหนาว)',
        },
        doneText:
          '“ฝีเข็มเนี้ยบสุดยอด! พี่ติดโดมกันหนาวให้แปลงปลูก แถมให้เหรียญทองเป็นทุนติดตัวอีก 8G ลุยเลย!”',
      },
    ],
  },
  {
    id: 'soup_festival',
    title: 'เทศกาลซุปฟักทองหมู่บ้าน',
    icon: '🍲',
    steps: [
      {
        npcId: 'somsri',
        reqHearts: 1,
        title: 'เตรียมแป้งขนมปังงานเทศกาล',
        desc: 'ป้าสมศรีอยากอบขนมปังกินคู่ซุปฟักทอง ขอแป้งสาลีชั้นดีจากโรงสีหน่อยจ้ะ',
        reqs: [{ cardId: 'flour', qty: 1 }],
        hearts: { somsri: 1 },
        reward: {
          type: 'tool',
          id: 'soil_lore',
          perk: 'somsri_seed_discount',
          label: '📘 ทักษะบำรุงดิน (เก็บเกี่ยว +1) + 🏷️ ลดราคาเมล็ดพันธุ์ -1G',
        },
        doneText:
          '“แป้งเนื้อเนียนมาก! ป้ามอบตำราบำรุงดินของคุณปู่และลดราคาเมล็ดพันธุ์ให้พิเศษ -1G เลยจ้ะ! ฝากทำซุปฟักทองไปให้เสี่ยกำพลด้วยนะ”',
      },
      {
        npcId: 'kamphon',
        reqHearts: 1,
        title: 'ซุปฟักทองอุ่นใจทั้งหมู่บ้าน',
        desc: 'เสี่ยกำพลรับเป็นเจ้าภาพงานเลี้ยง ขอซุปฟักทองร้อนๆ จากฟาร์มเรา',
        reqs: [{ cardId: 'pumpkin_soup', qty: 1 }],
        hearts: { kamphon: 2, tom: 1 },
        reward: {
          type: 'meta',
          id: 'quick_hoe',
          label: '✨ ทักษะติดตัวถาวร: Golden Hoe (ปลูกพืชเร็วขึ้น -1 สัปดาห์)',
        },
        doneText:
          '“ฮ่าๆ ชาวบ้านชมซุปฟักทองเอ็งกันไม่ขาดปากเลย! ข้าขอคืน ‘จอบทองคำ’ ของปู่เอ็งให้เอาไว้ใช้ติดตัวไปทุกฤดูเลยละกัน!”',
      },
    ],
  },
];

const SHORT_QUEST_POOL: Record<
  Exclude<NpcId, 'grandpa'>,
  Array<Omit<ShortQuestState, 'completed'>>
> = {
  somsri: [
    {
      id: 'sq_somsri_1',
      npcId: 'somsri',
      title: 'ผักสดหน้าร้านป้าสมศรี',
      reqs: [{ cardId: 'turnip', qty: 2 }],
      reward: { type: 'card', id: 'strawberry_seed', qty: 1, label: '🍓 เมล็ดเบอร์รี ×1' },
    },
    {
      id: 'sq_somsri_2',
      npcId: 'somsri',
      title: 'เมล็ดพันธุ์ทดลอง',
      reqs: [{ cardId: 'wheat', qty: 2 }],
      reward: { type: 'card', id: 'cotton_seed', qty: 1, label: '☁️ เมล็ดฝ้าย ×1' },
    },
  ],
  tom: [
    {
      id: 'sq_tom_1',
      npcId: 'tom',
      title: 'มื้อเที่ยงช่างตีเหล็ก',
      reqs: [{ cardId: 'turnip', qty: 2 }],
      reward: { type: 'card', id: 'wheat_seed', qty: 2, label: '🌾 เมล็ดข้าวสาลี ×2' },
    },
    {
      id: 'sq_tom_2',
      npcId: 'tom',
      title: 'แป้งทำขนมปังช่างต้อม',
      reqs: [{ cardId: 'flour', qty: 1 }],
      reward: { type: 'card', id: 'gold_coin', qty: 5, label: '🪙 เหรียญทอง ×5' },
    },
  ],
  mint: [
    {
      id: 'sq_mint_1',
      npcId: 'mint',
      title: 'ตัวอย่างผลไม้วิจัย',
      reqs: [{ cardId: 'strawberry', qty: 1 }],
      reward: { type: 'card', id: 'pumpkin_seed', qty: 1, label: '🎃 เมล็ดฟักทอง ×1' },
    },
    {
      id: 'sq_mint_2',
      npcId: 'mint',
      title: 'เส้นใยธรรมชาติ',
      reqs: [{ cardId: 'cotton', qty: 1 }],
      reward: { type: 'card', id: 'frostberry_seed', qty: 1, label: '🫐 เมล็ดหิมะ ×1' },
    },
  ],
  kamphon: [
    {
      id: 'sq_kamphon_1',
      npcId: 'kamphon',
      title: 'ตรวจคุณภาพผลผลิต',
      reqs: [
        { cardId: 'strawberry', qty: 1 },
        { cardId: 'turnip', qty: 1 },
      ],
      reward: { type: 'card', id: 'gold_coin', qty: 4, label: '🪙 เหรียญทอง ×4' },
    },
    {
      id: 'sq_kamphon_2',
      npcId: 'kamphon',
      title: 'ของฝากเจ้าหนี้',
      reqs: [{ cardId: 'pumpkin', qty: 1 }],
      reward: { type: 'card', id: 'gold_coin', qty: 6, label: '🪙 เหรียญทอง ×6' },
    },
  ],
};

export function generateShortQuestsForSeason(
  seasonIdx: number,
): Partial<Record<Exclude<NpcId, 'grandpa'>, ShortQuestState>> {
  const out: Partial<Record<Exclude<NpcId, 'grandpa'>, ShortQuestState>> = {};
  (Object.keys(SHORT_QUEST_POOL) as Array<Exclude<NpcId, 'grandpa'>>).forEach((npcId) => {
    const list = SHORT_QUEST_POOL[npcId];
    const pick = list[Math.abs(seasonIdx) % list.length];
    out[npcId] = { ...pick, completed: false };
  });
  return out;
}

export const SEASONAL_SEEDS_BY_SEASON: Record<SeasonId, string[]> = {
  spring: ['turnip_seed', 'wheat_seed', 'strawberry_seed'],
  summer: ['wheat_seed', 'strawberry_seed', 'cotton_seed'],
  autumn: ['wheat_seed', 'cotton_seed', 'pumpkin_seed'],
  winter: ['frostberry_seed', 'turnip_seed', 'wheat_seed'],
};

export const ROAMING_NPC_IDS: Array<Exclude<NpcId, 'grandpa' | 'somsri'>> = [
  'kamphon',
  'tom',
  'mint',
];
