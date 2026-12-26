import {
  NpcId,
  QuestChainDefinition,
  QuestPerkDefinition,
  ShortQuestPool,
  ShortQuestState,
} from '../models/game-save.models';

export const QUEST_PERKS: readonly QuestPerkDefinition[] = [
  { id: 'frostberry_stock', icon: '❄️', label: 'ปลดล็อกเมล็ด Frostberry ในร้านทุกฤดู' },
  { id: 'somsri_seed_discount', icon: '🏷️', label: 'ส่วนลดเมล็ดพันธุ์ในร้าน -1G' },
  { id: 'tom_station_discount', icon: '🔨', label: 'ส่วนลดเครื่องจักรในตลาด -2G' },
  { id: 'mint_seasonal_seed', icon: '🌱', label: 'รับเมล็ดฟรี 1 ซองทุกต้นฤดูใหม่' },
  { id: 'mint_processed_bonus', icon: '✨', label: 'สินค้าแปรรูปมูลค่าขาย +1G' },
  { id: 'debt_discount_10', icon: '⚖️', label: 'ลดหนี้เป้าหมายประจำปี -10G (120 → 110)' },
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
          deck: 'miller',
          perk: 'debt_discount_10',
          label: '🏅 Artisan Seal (+1 มูลค่าแปรรูป) + ⚖️ ลดหนี้ -10G + เด็ค Miller',
        },
        doneText:
          '“รสชาตินี้... เหมือนที่ปู่เอ็งเคยตักแบ่งให้ข้ากินตอนหนุ่มๆ เป๊ะเลย! ข้าลดหนี้ให้ 10 แต้ม พร้อมมอบตราช่างฝีมือของปู่ให้เอ็งเลย!”',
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
          '“ฮ่าๆ ชาวบ้านชมซุปฟักทองเอ็งกันไม่ขาดปากเลย! ข้าขอคืน ‘จอบทองคำ’ ของปู่เอ็งให้เอาไว้ใช้ติดตัวไปทุกปีเลยละกัน!”',
      },
    ],
  },
];

export const SHORT_QUEST_POOL: ShortQuestPool = {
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
  pool: ShortQuestPool = SHORT_QUEST_POOL,
): Partial<Record<Exclude<NpcId, 'grandpa'>, ShortQuestState>> {
  const out: Partial<Record<Exclude<NpcId, 'grandpa'>, ShortQuestState>> = {};
  (Object.keys(pool) as Array<Exclude<NpcId, 'grandpa'>>).forEach((npcId) => {
    const list = pool[npcId];
    const pick = list[Math.abs(seasonIdx) % list.length];
    out[npcId] = { ...pick, completed: false };
  });
  return out;
}
