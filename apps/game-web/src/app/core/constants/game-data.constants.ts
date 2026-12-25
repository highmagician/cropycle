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
  ShortQuestState,
} from '../models/game-save.models';

export const GAME_CONSTANTS = {
  SAVE_VERSION: 2,
  STORAGE_PREFIX: 'cropycle_ng_save_',
  WEEKS_PER_SEASON: 12,
  MAX_WEEKS: 48,
  BASE_DEBT_TARGET: 120,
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
    id: 'spring',
    name: 'Spring',
    th: 'ฤดูใบไม้ผลิ',
    icon: '🌸',
    themeClass: 'theme-spring',
    desc: 'พืชฤดูใบไม้ผลิโตไวขึ้น 1 สัปดาห์ (Turnip, Strawberry, Wheat)',
  },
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
];

export const SEASON_MAP: Record<SeasonId, SeasonDefinition> = {
  spring: SEASONS[0],
  summer: SEASONS[1],
  autumn: SEASONS[2],
  winter: SEASONS[3],
};

export const FESTIVALS: Record<number, FestivalDefinition> = {
  6: {
    id: 'sakura_festival',
    week: 6,
    name: 'เทศกาลดอกซากุระ',
    icon: '🌸',
    lantern: '🏮',
    particle: '🌸',
    colors: ['#f9a8d4', '#fde68a', '#fbcfe8', '#ffffff'],
    desc: 'ชาวบ้านทุกคนออกมาชมดอกไม้ที่จัตุรัสหมู่บ้าน!',
  },
  18: {
    id: 'lantern_festival',
    week: 18,
    name: 'เทศกาลโคมไฟฤดูร้อน',
    icon: '🏮',
    lantern: '🏮',
    particle: '✨',
    colors: ['#fbbf24', '#f87171', '#fef08a', '#fb923c'],
    desc: 'โคมไฟสว่างไสวทั่วหมู่บ้าน ชาวบ้านรวมตัวกันครบทุกคน!',
  },
  30: {
    id: 'harvest_festival',
    week: 30,
    name: 'เทศกาลเก็บเกี่ยวฟักทอง',
    icon: '🎃',
    lantern: '🎃',
    particle: '🍁',
    colors: ['#f97316', '#dc2626', '#facc15', '#fb923c'],
    desc: 'กลิ่นซุปฟักทองหอมฟุ้ง ชาวบ้านทุกคนออกมาฉลองฤดูเก็บเกี่ยว!',
  },
  42: {
    id: 'starlight_festival',
    week: 42,
    name: 'เทศกาลหิมะและแสงดาว',
    icon: '🌟',
    lantern: '🌟',
    particle: '❄️',
    colors: ['#93c5fd', '#fde68a', '#e0f2fe', '#ffffff'],
    desc: 'ค่ำคืนแห่งดวงดาวกลางฤดูหนาว ชาวบ้านทุกคนมารวมตัวกัน!',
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
    perkText: 'คอยให้คำแนะนำประจำสัปดาห์และกำลังใจที่ริมฟาร์ม',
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
    perkText: '♥3: ลดหนี้เป้าหมายลง 10 แต้ม (120 → 110)',
    dialogues: [
      '“ที่นาผืนนี้ปู่เอ็งติดหนี้ข้าไว้ 120 แต้ม! ข้าให้เวลา 1 ปีเต็ม (48 สัปดาห์) ถ้าหามาหักลบไม่พอ ข้าจะยึดคืนแล้วให้เอ็งเริ่มนับหนึ่งใหม่!”',
      '“หืม... ส่งงานตรงเวลาใช้ได้นี่นา แต่อย่าเพิ่งเหลิงล่ะ ยังเหลือทางอีกไกล”',
      '“จริงๆ สมัยหนุ่มๆ ข้ากับปู่เอ็งก็เคยช่วยกันบุกเบิกหมู่บ้านนี้มาก่อน... ปู่เอ็งดื้อจะตายไป แต่ใจสู้เหมือนเอ็งนี่แหละ”',
      '“เอ็งทำให้ข้านึกถึงวันเก่าๆ... เอาเป็นว่าข้าลดดอกเบี้ยให้ 10 แต้มละกัน! ตั้งใจทำฟาร์มให้ดีล่ะ!”',
    ],
  },
  somsri: {
    id: 'somsri',
    name: 'ป้าสมศรี',
    role: 'เจ้าของร้านเมล็ดพันธุ์',
    avatar: '👩‍🌾',
    perkText: '♥2: ปลดล็อกเมล็ด Frostberry ทุกฤดู · ♥4: เมล็ดลดราคา -1',
    dialogues: [
      '“ยินดีต้อนรับกลับหมู่บ้านนะหลาน! ที่นาของคุณปู่อาจจะเก่าหน่อย แต่ดินที่นี่อุดมสมบูรณ์ที่สุดในหุบเขาเลยนะ”',
      '“อุ๊ย! ผักจากแปลงหลานสดกรอบจังเลย ป้าจำกลิ่นดินแบบนี้ได้ดีเลยล่ะ”',
      '“หลานขยันแบบนี้ ป้าขอแบ่ง ‘เมล็ดฟรอสต์เบอร์รี’ หายากมาวางขายที่ร้านให้พิเศษเลยนะ เอาไว้ปลูกตอนหน้าหนาว!”',
      '“สำหรับหลานคนเก่ง ป้าลดราคาเมล็ดพันธุ์ให้พิเศษเลยจ้ะ! สู้ๆ นะ”',
    ],
  },
  tom: {
    id: 'tom',
    name: 'ช่างต้อม',
    role: 'ช่างตีเหล็กและเครื่องจักร',
    avatar: '🔨',
    perkText: '♥2: เครื่องจักรในตลาดลดราคา -2 · ♥4: ปลดล็อกเด็ค Weaver',
    dialogues: [
      '“โย่ว! หลานคุณปู่ใช่ไหม? ถ้าอยากทำเงินให้ไว อย่าขายแต่ผักดิบ ลองหาซื้อโรงสีกับกี่ทอผ้าไปแปรรูปดูสิ!”',
      '“โอ้ ของดีเลยนี่! ขอบใจมาก กำลังหิวอยู่พอดี”',
      '“ฝีมือใช้ได้นี่นา! ต่อไปถ้าจะซื้อเครื่องจักรหรือแปลงเพิ่มที่ตลาด เดี๋ยวพี่ลดค่าแรงให้ 2 แต้มเลย!”',
      '“รู้ไหมว่ากี่ทอผ้าถ้าจับคู่กับสีย้อมจากฟรอสต์เบอร์รี จะได้ผ้าพันคอที่แพงที่สุดในหมู่บ้านเลยนะ”',
    ],
  },
  mint: {
    id: 'mint',
    name: 'มิ้นท์',
    role: 'นักพฤกษศาสตร์เพื่อนบ้าน',
    avatar: '👒',
    perkText: '♥2: เมล็ดฟรี 1 ซองทุกต้นฤดู · ♥4: สินค้าแปรรูปมูลค่าขาย +1',
    dialogues: [
      '“สวัสดีค่ะ! มิ้นท์อยู่บ้านข้างๆ นี่เอง ดีใจจังที่มีคนมาดูแลฟาร์มคุณปู่อีกครั้ง ถ้าสงสัยเรื่องฤดูกาลถามมิ้นท์ได้เสมอนะคะ”',
      '“ว้าว สีสวยจังเลยค่ะ! มิ้นท์ขอเก็บตัวอย่างไปจดบันทึกวิจัยหน่อยนะคะ”',
      '“มิ้นท์เพาะเมล็ดพันธุ์ไว้เยอะเลย ต่อไปทุกต้นฤดูใหม่ มิ้นท์จะแวะเอาเมล็ดตามฤดูกาลมาฝาก 1 ซองเสมอนะคะ!”',
      '“สูตรแปรรูปที่คุณคิดขึ้นกลายเป็นของขึ้นชื่อประจำหมู่บ้านไปแล้วค่ะ! สินค้าแปรรูปทุกชิ้นขายได้ราคาเพิ่ม +1 แต้มเลยนะ”',
    ],
  },
};

export const QUEST_CHAINS: readonly QuestChainDefinition[] = [
  {
    id: 'grandpa_jam',
    title: 'สูตรแยมคุณปู่ที่หายไป',
    icon: '🫙',
    steps: [
      {
        npcId: 'somsri',
        title: 'ช่วยป้าสมศรีค้นสมุดบันทึก',
        desc: 'ป้าสมศรีจำได้ว่าเคยเก็บสมุดสูตรของคุณปู่ไว้หลังร้าน ขอผักสดไปจัดแผงหน่อยนะ',
        reqs: [
          { cardId: 'turnip', qty: 1 },
          { cardId: 'wheat', qty: 1 },
        ],
        hearts: { somsri: 1 },
        reward: { type: 'tool', id: 'milling', label: '🥣 ทักษะโรงสี (Milling Skill)' },
        doneText:
          '“เจอแล้วจ้ะ! สมุดสูตรแยมของคุณปู่ แถมป้าสอนวิธีใช้โรงสีให้ด้วยนะ ลองเอาสมุดไปให้มิ้นท์ช่วยแกะลายมือดูสิ!”',
      },
      {
        npcId: 'mint',
        title: 'ให้มิ้นท์ช่วยถอดสูตรแยม',
        desc: 'มิ้นท์ตื่นเต้นมากกับสูตรคุณปู่ ขอสตรอว์เบอร์รีสดไปทดลองวัดความหวาน',
        reqs: [{ cardId: 'strawberry', qty: 2 }],
        hearts: { mint: 1 },
        reward: {
          type: 'card',
          id: 'strawberry_seed',
          qty: 2,
          label: '🍓 เมล็ดเบอร์รี ×2 + ปลดล็อกข่าวเมล็ดหิมะ',
        },
        doneText:
          '“ถอดสูตรสำเร็จแล้วค่ะ! ใช้สตรอว์เบอร์รี + ข้าวสาลีปั่นในโรงสีได้เลย ลองทำแยมไปให้เสี่ยกำพลชิมดูนะคะ!”',
      },
      {
        npcId: 'kamphon',
        title: 'แยมรำลึกความหลัง',
        desc: 'นำแยมเบอร์รีสูตรคุณปู่ไปให้เสี่ยกำพลชิม',
        reqs: [{ cardId: 'berry_jam', qty: 1 }],
        hearts: { kamphon: 2, somsri: 1 },
        reward: {
          type: 'meta',
          id: 'artisan_seal',
          deck: 'miller',
          label: '🏅 ทักษะติดตัวถาวร: Artisan Seal (+1 มูลค่าแปรรูป) + ปลดล็อกเด็ค Miller',
        },
        doneText:
          '“รสชาตินี้... เหมือนที่ปู่เอ็งเคยตักแบ่งให้ข้ากินตอนหนุ่มๆ เป๊ะเลย! เอาตราช่างฝีมือของปู่ไปติดตัวไว้เถอะ เอ็งคู่ควรแล้ว!”',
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
        title: 'เสบียงสำหรับโรงตีเหล็ก',
        desc: 'ช่างต้อมกำลังซ่อมฟันเฟืองเครื่องจักร ขอข้าวสาลีทำเสบียงหน่อย',
        reqs: [{ cardId: 'wheat', qty: 2 }],
        hearts: { tom: 1 },
        reward: { type: 'tool', id: 'weaving', label: '🪡 ทักษะเย็บทอ (Weaving Skill)' },
        doneText:
          '“ขอบใจมาก! พี่สอนพื้นฐานการทอผ้าให้เลย เดี๋ยวลองไปคุยกับมิ้นท์เรื่องสีย้อมผ้าธรรมชาติดูนะ!”',
      },
      {
        npcId: 'mint',
        title: 'ทดลองเส้นใยฝ้ายกับสีย้อมหิมะ',
        desc: 'มิ้นท์อยากลองย้อมปุยฝ้ายด้วยสูตรสีทนหนาว ขอปุยฝ้ายสดมาทดลอง',
        reqs: [{ cardId: 'cotton', qty: 2 }],
        hearts: { mint: 1 },
        reward: { type: 'tool', id: 'frost_craft', label: '🧊 ทักษะงานหนาว (Frost Craft)' },
        doneText:
          '“สำเร็จค่ะ! มิ้นท์สอนทักษะงานหนาวให้แล้วนะ ต่อไปคุณทำแยมหิมะกับผ้าพันคอฤดูหนาวได้เลย เอาผ้าทอไปอวดช่างต้อมกัน!”',
      },
      {
        npcId: 'tom',
        title: 'ผ้าทอมือชั้นยอด',
        desc: 'นำผ้าทอมือที่ทอเองไปให้ช่างต้อมช่วยตรวจสอบคุณภาพ',
        reqs: [{ cardId: 'cloth', qty: 1 }],
        hearts: { tom: 2, mint: 1 },
        reward: {
          type: 'deck_and_legacy',
          deck: 'weaver',
          legacy: 8,
          label: '🧵 ปลดล็อกเด็ค Cozy Tailor + ✨ 8 Legacy',
        },
        doneText:
          '“ฝีเข็มเนี้ยบสุดยอด! พี่จัดชุดเด็คช่างทอผ้าไว้ให้รอบหน้าเรียบร้อย พร้อมเงินทุนติดตัวอีกนิดหน่อย ลุยเลย!”',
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
        title: 'เตรียมแป้งขนมปังงานเทศกาล',
        desc: 'ป้าสมศรีอยากอบขนมปังกินคู่ซุปฟักทอง ขอแป้งสาลีชั้นดีจากโรงสีหน่อยจ้ะ',
        reqs: [{ cardId: 'flour', qty: 1 }],
        hearts: { somsri: 1 },
        reward: {
          type: 'tool',
          id: 'soil_lore',
          label: '📘 ทักษะบำรุงดิน (Soil Mastery: เก็บเกี่ยว +1)',
        },
        doneText:
          '“แป้งเนื้อเนียนมาก! ป้ามอบตำราบำรุงดินของคุณปู่ให้เลย ต่อไปปลูกผักจะได้ผลผลิตเพิ่มทุกแปลง! ฝากทำซุปฟักทองไปให้เสี่ยกำพลด้วยนะ”',
      },
      {
        npcId: 'kamphon',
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
          '“ฮ่าๆ ชาวบ้านชมซุปฟักทองเอ็งกันไม่ขาดปากเลย! ข้าขอคืน ‘จอบทองคำ’ ของปู่เอ็งให้เอาไว้ใช้ติดตัวไปทุกปีเลยละกัน!”',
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
      reward: { type: 'legacy', legacy: 5, label: '✨ +5 Legacy' },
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
      reward: { type: 'legacy', legacy: 4, label: '✨ +4 Legacy' },
    },
    {
      id: 'sq_kamphon_2',
      npcId: 'kamphon',
      title: 'ของฝากเจ้าหนี้',
      reqs: [{ cardId: 'pumpkin', qty: 1 }],
      reward: { type: 'legacy', legacy: 6, label: '✨ +6 Legacy' },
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

export interface MetaUpgradeDefinition {
  id: string;
  name: string;
  th: string;
  icon: string;
  cost: number;
  desc: string;
}

export interface StartingDeckDefinition {
  id: string;
  name: string;
  th: string;
  icon: string;
  unlockedByDefault: boolean;
  unlockCost?: number;
  unlockHint: string;
  stations: string[];
  tools: string[];
  deck: string[];
}

export const META_UPGRADES: readonly MetaUpgradeDefinition[] = [
  {
    id: 'extra_plot',
    name: 'Heirloom Plot',
    th: 'แปลงมรดก (+1 แปลงปลูกเริ่มต้น)',
    icon: '🟫',
    cost: 8,
    desc: 'เริ่มทุกรอบด้วย Farm Plot เพิ่มอีก 1 แปลง (รวมเป็น 3)',
  },
  {
    id: 'extra_hand',
    name: 'Forager Basket',
    th: 'ตะกร้าเก็บของป่า (Forage +1)',
    icon: '🧺',
    cost: 10,
    desc: 'กดเก็บของป่า (🌿) ได้สมุนไพรป่าเพิ่มเป็น 2 ชิ้นต่อสัปดาห์',
  },
  {
    id: 'quick_hoe',
    name: 'Golden Hoe',
    th: 'จอบทองคำ (ปลูกพืชเร็วขึ้น)',
    icon: '✨',
    cost: 12,
    desc: 'พืชที่ปลูกในแปลงใช้เวลาโตน้อยลง 1 สัปดาห์ (ขั้นต่ำ 1)',
  },
  {
    id: 'artisan_seal',
    name: 'Artisan Seal',
    th: 'ตราช่างฝีมือ (+1 มูลค่าสินค้าแปรรูป)',
    icon: '🏅',
    cost: 14,
    desc: 'สินค้าแปรรูปทุกชนิดมี Sell Value เพิ่มขึ้น +1 ถาวร',
  },
  {
    id: 'winter_glass',
    name: 'Frost Shield',
    th: 'โดมกันหนาว (ปลูกในฤดูหนาวได้)',
    icon: '❄️',
    cost: 16,
    desc: 'แปลงปลูกธรรมดาสามารถปลูกพืชทุกชนิดในฤดูหนาวได้',
  },
];

export const STARTING_DECKS: readonly StartingDeckDefinition[] = [
  {
    id: 'classic',
    name: 'Grandpa’s Farm',
    th: 'เด็คไร่คุณปู่ (มาตรฐาน)',
    icon: '🌱',
    unlockedByDefault: true,
    unlockHint: 'ปลดล็อกตั้งแต่เริ่มต้น',
    stations: ['farm_plot', 'farm_plot'],
    tools: ['hoe'],
    deck: [],
  },
  {
    id: 'miller',
    name: 'Artisan Miller',
    th: 'เด็คโรงสีแปรรูป',
    icon: '⚙️',
    unlockedByDefault: false,
    unlockCost: 10,
    unlockHint: 'ปลดล็อกด้วย 10 Legacy หรือ ป้าสมศรี ♥3',
    stations: ['farm_plot', 'mill'],
    tools: ['hoe', 'milling'],
    deck: ['wheat_seed', 'wheat_seed', 'wheat_seed', 'strawberry_seed', 'wheat', 'wheat', 'strawberry'],
  },
  {
    id: 'weaver',
    name: 'Cozy Tailor',
    th: 'เด็คช่างทอผ้า',
    icon: '🧵',
    unlockedByDefault: false,
    unlockCost: 14,
    unlockHint: 'ปลดล็อกด้วย 14 Legacy หรือ ช่างต้อม ♥4',
    stations: ['farm_plot', 'loom'],
    tools: ['hoe', 'weaving'],
    deck: ['cotton_seed', 'cotton_seed', 'cotton_seed', 'turnip_seed', 'cotton', 'cotton'],
  },
];
