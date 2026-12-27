import { FestivalDefinition, SeasonDefinition, SeasonId } from '../models/game-save.models';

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

export const SEASONAL_SEEDS_BY_SEASON: Record<SeasonId, string[]> = {
  spring: ['turnip_seed', 'wheat_seed', 'strawberry_seed'],
  summer: ['wheat_seed', 'strawberry_seed', 'cotton_seed'],
  autumn: ['wheat_seed', 'cotton_seed', 'pumpkin_seed'],
  winter: ['frostberry_seed', 'turnip_seed', 'wheat_seed'],
};
