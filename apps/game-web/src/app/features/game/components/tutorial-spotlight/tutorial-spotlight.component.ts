import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { GAME_ASSETS } from '../../../../core/constants/game-assets.constants';
import { NpcId } from '../../../../core/models/game-save.models';

export type SimStepId =
  | 'forage'
  | 'go_village'
  | 'open_shop'
  | 'offer_herb'
  | 'pick_wheat'
  | 'confirm_barter'
  | 'open_plot'
  | 'plant_wheat'
  | 'end_week'
  | 'harvest'
  | 'done';

interface SimStepConfig {
  id: SimStepId;
  stepNum: number;
  totalSteps: number;
  npcId: NpcId;
  npcName: string;
  hint: string;
  storyParts: Array<{ text: string; highlight?: boolean }>;
  /** Optional real DOM selector whose position the simulated button mirrors */
  anchorSelector?: string;
}

interface AnchorBox {
  top: number;
  left: number;
  width: number;
  height: number;
  pointerLeft: number;
  pointerTop: number;
  pointerEmoji: string;
  cardTop: string;
  cardBottom: string;
}

const SIM_STEPS: readonly SimStepConfig[] = [
  {
    id: 'forage',
    stepNum: 1,
    totalSteps: 6,
    npcId: 'grandpa',
    npcName: 'คุณปู่',
    hint: 'แตะปุ่มจำลอง 🌿 เก็บสมุนไพรป่า',
    storyParts: [
      { text: '“ยินดีต้อนรับกลับบ้านนะหลาน! ที่นาของเราเริ่มต้นด้วยกระเป๋าว่างเปล่า... ลองเก็บ ' },
      { text: '🌿 สมุนไพรป่า', highlight: true },
      { text: ' ริมรั้วก่อนสิ เก็บฟรีได้ทุกสัปดาห์ เอาไปแลกเมล็ดในหมู่บ้านได้นะ!”' },
    ],
    anchorSelector: '[data-action="forage"]',
  },
  {
    id: 'go_village',
    stepNum: 2,
    totalSteps: 6,
    npcId: 'grandpa',
    npcName: 'คุณปู่',
    hint: 'แตะปุ่มจำลอง หมู่บ้าน เพื่อเปลี่ยนฉาก',
    storyParts: [
      { text: '“เก่งมากหลาน ได้สมุนไพรป่า (ขายได้ 1G) มาแล้ว! ป้าสมศรีที่ร้านค้าในหมู่บ้านรับแลกของป่าเป็นเมล็ดพันธุ์อยู่นะ ลองเดินไป ' },
      { text: 'หมู่บ้าน', highlight: true },
      { text: ' กันเถอะ”' },
    ],
    anchorSelector: '[data-tab]',
  },
  {
    id: 'open_shop',
    stepNum: 3,
    totalSteps: 6,
    npcId: 'somsri',
    npcName: 'ป้าสมศรี',
    hint: 'แตะเปิดร้านแลกเปลี่ยน (Barter Shop)',
    storyParts: [
      { text: '“อ้าว หลานคุณปู่มาแล้วเหรอจ๊ะ! เข้ามาดูใน ' },
      { text: '🏪 ร้านค้าหมู่บ้าน', highlight: true },
      { text: ' ของป้าก่อนสิ ป้าเตรียมเมล็ดข้าวสาลีดีๆ ไว้ให้แลกเลยนะ”' },
    ],
  },
  {
    id: 'offer_herb',
    stepNum: 3,
    totalSteps: 6,
    npcId: 'somsri',
    npcName: 'ป้าสมศรี',
    hint: 'กด + เพื่อวางสมุนไพรป่าแลกเปลี่ยน (1G)',
    storyParts: [
      { text: '“ร้านป้าใช้ระบบแลกของกันจ้ะ ลองกดปุ่ม ' },
      { text: '+', highlight: true },
      { text: ' ที่ ' },
      { text: '🌿 สมุนไพรป่า', highlight: true },
      { text: ' เพื่อวางของที่จะนำมาแลกก่อนนะ (ได้ 1G)”' },
    ],
  },
  {
    id: 'pick_wheat',
    stepNum: 3,
    totalSteps: 6,
    npcId: 'somsri',
    npcName: 'ป้าสมศรี',
    hint: 'กด + เพื่อเลือกซื้อเมล็ดข้าวสาลี (1G)',
    storyParts: [
      { text: '“เยี่ยมเลยจ้ะ! ทีนี้กดปุ่ม ' },
      { text: '+', highlight: true },
      { text: ' ที่ ' },
      { text: '🌾 เมล็ดข้าวสาลี', highlight: true },
      { text: ' (ราคาซื้อ 1G) เพื่อหยิบใส่ตะกร้าได้เลย”' },
    ],
  },
  {
    id: 'confirm_barter',
    stepNum: 3,
    totalSteps: 6,
    npcId: 'somsri',
    npcName: 'ป้าสมศรี',
    hint: 'กด 🤝 แลกเปลี่ยน เพื่อยืนยัน',
    storyParts: [
      { text: '“แต้มแลกเปลี่ยนพอดีกันเป๊ะเลย (1G = 1G)! กดปุ่ม ' },
      { text: '🤝 แลกเปลี่ยน', highlight: true },
      { text: ' เพื่อรับเมล็ดข้าวสาลีกลับไปปลูกได้เลยจ้ะ”' },
    ],
  },
  {
    id: 'open_plot',
    stepNum: 4,
    totalSteps: 6,
    npcId: 'grandpa',
    npcName: 'คุณปู่',
    hint: 'แตะที่ แปลงปลูก ที่ว่าง',
    storyParts: [
      { text: '“ได้เมล็ดข้าวสาลีมาแล้ว! กลับมาที่แปลงปลูกกันเถอะ แตะที่ ' },
      { text: '🟫 แปลงปลูก', highlight: true },
      { text: ' ที่ว่างอยู่เพื่อลงเมล็ดได้เลย”' },
    ],
  },
  {
    id: 'plant_wheat',
    stepNum: 4,
    totalSteps: 6,
    npcId: 'grandpa',
    npcName: 'คุณปู่',
    hint: 'กดลงปลูก ข้าวสาลี',
    storyParts: [
      { text: '“เลือกปลูก ' },
      { text: '🌾 ข้าวสาลี', highlight: true },
      { text: ' เลยหลาน ข้าวสาลีโตง่าย ทนทุกฤดู ฤดูใบไม้ผลิแค่ 1 สัปดาห์ก็ได้เก็บเกี่ยวแล้ว!”' },
    ],
  },
  {
    id: 'end_week',
    stepNum: 5,
    totalSteps: 6,
    npcId: 'mint',
    npcName: 'มิ้นท์',
    hint: 'กดปุ่มจำลอง ⏭️ จบสัปดาห์ เพื่อผ่านเวลา',
    storyParts: [
      { text: '“ว้าว ลงเมล็ดข้าวสาลีแล้วเหรอ! พืชต้องใช้เวลาเติบโตนะ ลองกดปุ่ม ' },
      { text: '⏭️ จบสัปดาห์', highlight: true },
      { text: ' เพื่อให้เวลา ⏳ นับถอยหลังจนข้าวสาลีสุกเต็มแปลงเลย!”' },
    ],
    anchorSelector: '[data-action="end-turn"]',
  },
  {
    id: 'harvest',
    stepNum: 6,
    totalSteps: 6,
    npcId: 'grandpa',
    npcName: 'คุณปู่',
    hint: 'แตะปุ่ม 🧺 เก็บ! บนแปลงข้าวสาลี',
    storyParts: [
      { text: '“ดูสิหลาน ข้าวสาลีออกรวงเหลืองอร่ามพร้อมเก็บแล้ว! แตะปุ่ม ' },
      { text: '🧺 เก็บ!', highlight: true },
      { text: ' เพื่อเก็บเกี่ยวผลผลิตแรกของเรากันเลย!”' },
    ],
  },
  {
    id: 'done',
    stepNum: 6,
    totalSteps: 6,
    npcId: 'grandpa',
    npcName: 'คุณปู่',
    hint: 'ผ่านการฝึกสอนครบทุกขั้นตอนแล้ว!',
    storyParts: [
      { text: '“เยี่ยมมากหลาน! คุณเรียนรู้การ ' },
      { text: 'เก็บของป่า → แลกเปลี่ยน → ปลูกพืช → จบสัปดาห์ → เก็บเกี่ยว', highlight: true },
      { text: ' ครบแล้ว! พร้อมลุยฟาร์มของจริงกันเลย (สถานะเกมจริงของคุณยังอยู่ครบไม่ถูกแก้ไขนะ)”' },
    ],
  },
];

@Component({
  selector: 'app-tutorial-spotlight',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './tutorial-spotlight.component.html',
  styleUrl: './tutorial-spotlight.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TutorialSpotlightComponent {
  private readonly destroyRef = inject(DestroyRef);

  /** Active whenever tutorialStep !== null (managed by engine without altering real farm state) */
  readonly active = input<boolean>(false);
  /** True when replaying tutorial without resetting progress (no week change / no extra reward) */
  readonly isReplay = input<boolean>(false);

  readonly skipClick = output<void>();
  readonly completeClick = output<void>();

  readonly simIndex = signal<number>(0);
  readonly anchorBox = signal<AnchorBox | null>(null);

  readonly currentStep = computed<SimStepConfig>(() => {
    const step = SIM_STEPS[this.simIndex()] ?? SIM_STEPS[0];
    if (step.id !== 'done') return step;

    if (this.isReplay()) {
      return {
        ...step,
        hint: 'ทบทวนครบทุกขั้นตอนแล้ว (โหมดเล่นซ้ำ)',
        storyParts: [
          { text: '“ทบทวน Tutorial ครบแล้วนะหลาน! เนื่องจากเป็นการเล่นซ้ำโดยไม่ได้รีเซ็ต ' },
          { text: 'สัปดาห์และของในกระเป๋าจริงของคุณจะยังคงเดิม', highlight: true },
          { text: ' ไม่มีการเปลี่ยนแปลงครับ”' },
        ],
      };
    }

    return {
      ...step,
      hint: 'เข้าสู่สัปดาห์ที่ 2 + รับ 🌾 ข้าวสาลี ×2!',
      storyParts: [
        { text: '“เยี่ยมมากหลาน! คุณผ่านการฝึกสอนครบแล้ว — เริ่มลุยต่อที่ ' },
        { text: 'สัปดาห์ที่ 2', highlight: true },
        { text: ' พร้อมรับรางวัล ' },
        { text: '🌾 ข้าวสาลี ×2', highlight: true },
        { text: ' เข้ากระเป๋าได้เลย!”' },
      ],
    };
  });

  readonly plotSprite = GAME_ASSETS.SPRITES.stations['farm_plot'];
  readonly cropPreviewSlots = [0, 1, 2, 3, 4, 5];

  private rafId: number | null = null;

  constructor() {
    const onResize = () => this.scheduleAnchorMeasure();
    window.addEventListener('resize', onResize, { passive: true });

    this.destroyRef.onDestroy(() => {
      window.removeEventListener('resize', onResize);
      if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    });

    effect(() => {
      if (this.active()) {
        this.simIndex.set(0);
        this.scheduleAnchorMeasure();
      } else {
        this.anchorBox.set(null);
      }
    });

    effect(() => {
      const step = this.currentStep();
      if (!this.active()) return;
      if (step.anchorSelector) {
        this.scheduleAnchorMeasure();
      } else {
        this.anchorBox.set(null);
      }
    });
  }

  getPortrait(npcId: NpcId): string {
    return GAME_ASSETS.SPRITES.portraits[npcId] ?? GAME_ASSETS.SPRITES.portraits.grandpa;
  }

  onSimulatedAction(): void {
    const nextIdx = this.simIndex() + 1;
    if (nextIdx < SIM_STEPS.length) {
      this.simIndex.set(nextIdx);
    } else {
      this.completeClick.emit();
    }
  }

  onFinishTutorial(): void {
    this.completeClick.emit();
  }

  private scheduleAnchorMeasure(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.rafId = requestAnimationFrame(() => {
      this.rafId = null;
      this.measureAnchor();
    });
  }

  private measureAnchor(): void {
    const selector = this.currentStep().anchorSelector;
    if (!selector) {
      this.anchorBox.set(null);
      return;
    }

    const el = document.querySelector<HTMLElement>(selector);
    if (!el) {
      this.anchorBox.set(null);
      return;
    }

    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      this.anchorBox.set(null);
      return;
    }

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const spaceAbove = rect.top;
    const spaceBelow = vh - rect.bottom;
    const placeCardAbove = spaceAbove >= spaceBelow;

    const pointerLeft = Math.max(24, Math.min(vw - 24, rect.left + rect.width / 2));
    const pointerAbove = placeCardAbove && rect.top >= 38;
    const pointerEmoji = pointerAbove ? '👇' : '👆';
    const pointerTop = pointerAbove ? rect.top - 32 : Math.min(vh - 30, rect.bottom + 8);

    const estimatedCardH = 175;
    const margin = 12;
    let cardTop = 'auto';
    let cardBottom = 'auto';

    if (placeCardAbove) {
      const desiredBottom = vh - rect.top + 42;
      const maxBottom = Math.max(margin, vh - margin - estimatedCardH);
      cardBottom = `${Math.max(margin, Math.min(maxBottom, desiredBottom))}px`;
    } else {
      const desiredTop = rect.bottom + 42;
      const maxTop = Math.max(margin, vh - margin - estimatedCardH);
      cardTop = `${Math.max(margin, Math.min(maxTop, desiredTop))}px`;
    }

    this.anchorBox.set({
      top: rect.top,
      left: rect.left,
      width: rect.width,
      height: rect.height,
      pointerLeft,
      pointerTop,
      pointerEmoji,
      cardTop,
      cardBottom,
    });
  }
}
