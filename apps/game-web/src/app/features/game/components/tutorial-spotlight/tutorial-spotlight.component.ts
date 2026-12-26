import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  NgZone,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { GAME_ASSETS } from '../../../../core/constants/game-assets.constants';
import { NpcId, SceneId } from '../../../../core/models/game-save.models';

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

type LayoutMode = 'anchored' | 'drawer' | 'done';

interface SimStepConfig {
  id: SimStepId;
  mode: LayoutMode;
  requiredScene: SceneId;
  stepNum: number;
  totalSteps: number;
  npcId: NpcId;
  npcName: string;
  hint: string;
  storyParts: Array<{ text: string; highlight?: boolean }>;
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
  cardLeft: string;
  cardRight: string;
  cardTransform: string;
  cardMaxWidth: string;
}

const SIM_STEPS: readonly SimStepConfig[] = [
  {
    id: 'forage',
    mode: 'anchored',
    requiredScene: 'farm',
    stepNum: 1,
    totalSteps: 6,
    npcId: 'grandpa',
    npcName: 'คุณปู่',
    hint: 'แตะ 🌿 เก็บสมุนไพรป่า',
    storyParts: [
      { text: '“ยินดีต้อนรับกลับบ้านนะหลาน! ที่นาของเราเริ่มต้นด้วยกระเป๋าว่างเปล่า... ลองเก็บ ' },
      { text: '🌿 สมุนไพรป่า', highlight: true },
      { text: ' ริมรั้วก่อนสิ เก็บฟรีได้ทุกสัปดาห์ เอาไปแลกเมล็ดในหมู่บ้านได้นะ!”' },
    ],
  },
  {
    id: 'go_village',
    mode: 'anchored',
    requiredScene: 'farm',
    stepNum: 2,
    totalSteps: 6,
    npcId: 'grandpa',
    npcName: 'คุณปู่',
    hint: 'แตะปุ่ม หมู่บ้าน เพื่อเปลี่ยนฉาก',
    storyParts: [
      { text: '“เก่งมากหลาน ได้สมุนไพรป่า (ขายได้ 1G) มาแล้ว! ป้าสมศรีที่ร้านค้าในหมู่บ้านรับแลกของป่าเป็นเมล็ดพันธุ์อยู่นะ ลองเดินไป ' },
      { text: 'หมู่บ้าน', highlight: true },
      { text: ' กันเถอะ”' },
    ],
  },
  {
    id: 'open_shop',
    mode: 'anchored',
    requiredScene: 'village',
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
    mode: 'drawer',
    requiredScene: 'village',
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
    mode: 'drawer',
    requiredScene: 'village',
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
    mode: 'drawer',
    requiredScene: 'village',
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
    mode: 'anchored',
    requiredScene: 'farm',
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
    mode: 'drawer',
    requiredScene: 'farm',
    stepNum: 4,
    totalSteps: 6,
    npcId: 'grandpa',
    npcName: 'คุณปู่',
    hint: 'กดลงปลูก ข้าวสาลี',
    storyParts: [
      { text: '“เลือกปลูก ' },
      { text: '🌾 ข้าวสาลี', highlight: true },
      { text: ' เลยหลาน ข้าวสาลีโตง่าย ทนทุกฤดู ฤดูร้อนแค่ 1 สัปดาห์ก็ได้เก็บเกี่ยวแล้ว!”' },
    ],
  },
  {
    id: 'end_week',
    mode: 'anchored',
    requiredScene: 'farm',
    stepNum: 5,
    totalSteps: 6,
    npcId: 'mint',
    npcName: 'มิ้นท์',
    hint: 'กดปุ่ม ⏭️ จบสัปดาห์ เพื่อผ่านเวลา',
    storyParts: [
      { text: '“ว้าว ลงเมล็ดข้าวสาลีแล้วเหรอ! พืชต้องใช้เวลาเติบโตนะ ลองกดปุ่ม ' },
      { text: '⏭️ จบสัปดาห์', highlight: true },
      { text: ' เพื่อให้เวลา ⏳ นับถอยหลังจนข้าวสาลีสุกเต็มแปลงเลย!”' },
    ],
  },
  {
    id: 'harvest',
    mode: 'anchored',
    requiredScene: 'farm',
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
    mode: 'done',
    requiredScene: 'farm',
    stepNum: 6,
    totalSteps: 6,
    npcId: 'grandpa',
    npcName: 'คุณปู่',
    hint: 'ผ่านการฝึกสอนครบทุกขั้นตอนแล้ว!',
    storyParts: [],
  },
];

@Component({
  selector: 'app-tutorial-spotlight',
  standalone: true,
  imports: [NgTemplateOutlet],
  templateUrl: './tutorial-spotlight.component.html',
  styleUrl: './tutorial-spotlight.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TutorialSpotlightComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly ngZone = inject(NgZone);

  /** Active whenever tutorialStep !== null (managed by engine without altering real farm state) */
  readonly active = input<boolean>(false);
  /** True when replaying tutorial without resetting progress (no week change / no extra reward) */
  readonly isReplay = input<boolean>(false);
  /** Current active scene in GameShell so tutorial can auto-switch between farm and village */
  readonly activeScene = input<SceneId>('farm');

  readonly skipClick = output<void>();
  readonly completeClick = output<void>();
  readonly sceneRequest = output<SceneId>();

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
  private settleTimerId: ReturnType<typeof setTimeout> | null = null;
  private readonly onViewportChange = () => this.scheduleAnchorMeasure();
  private viewportListenersAttached = false;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.detachViewportListeners();
      if (this.rafId !== null) cancelAnimationFrame(this.rafId);
      if (this.settleTimerId !== null) clearTimeout(this.settleTimerId);
    });

    effect(() => {
      if (this.active()) {
        this.attachViewportListeners();
        this.simIndex.set(0);
        this.scheduleAnchorMeasure(true);
      } else {
        this.detachViewportListeners();
        this.anchorBox.set(null);
      }
    });

    effect(() => {
      const step = this.currentStep();
      const scene = this.activeScene();
      if (!this.active()) return;

      if (step.requiredScene !== scene) {
        this.sceneRequest.emit(step.requiredScene);
      }

      if (step.mode === 'anchored') {
        this.scheduleAnchorMeasure(true);
      } else {
        this.anchorBox.set(null);
      }
    });
  }

  private attachViewportListeners(): void {
    if (this.viewportListenersAttached) return;
    this.viewportListenersAttached = true;
    this.ngZone.runOutsideAngular(() => {
      window.addEventListener('resize', this.onViewportChange, { passive: true });
      window.addEventListener('scroll', this.onViewportChange, { passive: true, capture: true });
    });
  }

  private detachViewportListeners(): void {
    if (!this.viewportListenersAttached) return;
    this.viewportListenersAttached = false;
    window.removeEventListener('resize', this.onViewportChange);
    window.removeEventListener('scroll', this.onViewportChange, true);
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

  private scheduleAnchorMeasure(withSettlePass = false): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.rafId = requestAnimationFrame(() => {
      this.rafId = null;
      this.measureAnchor();
    });
    if (withSettlePass) {
      if (this.settleTimerId !== null) clearTimeout(this.settleTimerId);
      this.settleTimerId = setTimeout(() => {
        this.settleTimerId = null;
        this.measureAnchor();
      }, 90);
    }
  }

  private readVisibleRect(el: HTMLElement | null): { top: number; left: number; width: number; height: number } | null {
    if (!el) return null;
    let r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return null;
    const vh = window.innerHeight;
    if (r.top < 4 || r.bottom > vh - 4) {
      el.scrollIntoView({ block: 'center', inline: 'nearest' });
      r = el.getBoundingClientRect();
    }
    return { top: r.top, left: r.left, width: r.width, height: r.height };
  }

  /**
   * Computes the exact screen bounding box of the real UI element for each anchored step,
   * including exact slot fallbacks if the real button is temporarily hidden.
   */
  private resolveRawRect(stepId: SimStepId): { top: number; left: number; width: number; height: number } | null {
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    if (stepId === 'forage') {
      const realForage = this.readVisibleRect(document.querySelector<HTMLElement>('[data-action="forage"]'));
      if (realForage) return realForage;
      // If real forage button is hidden (replay with items in bag), sit in its exact dock slot right after Quests
      const questBtn = this.readVisibleRect(document.querySelector<HTMLElement>('[data-action="open-quests"]'));
      if (questBtn) {
        return { top: questBtn.top, left: questBtn.left + questBtn.width + 6, width: 38, height: questBtn.height };
      }
    }

    if (stepId === 'go_village') {
      // Prefer the square wooden HUD scene switcher (matches simulated button 1:1 on all viewports)
      const hudSwitch = this.readVisibleRect(
        document.querySelector<HTMLElement>('app-hud-overlay [data-tab="village"], app-hud-overlay [data-tab]'),
      );
      if (hudSwitch) return hudSwitch;

      const candidates = Array.from(
        document.querySelectorAll<HTMLElement>('[data-tab="village"], [data-tab]'),
      );
      for (const el of candidates) {
        const rect = this.readVisibleRect(el);
        if (rect) return rect;
      }
    }

    if (stepId === 'open_shop') {
      const realMarket = this.readVisibleRect(document.querySelector<HTMLElement>('[data-action="open-market"]'));
      if (realMarket) return realMarket;
      // Fallback: exact top slot of workbench scroll container
      const wb = document.querySelector<HTMLElement>('main.workbench-scroll, .wood-workbench');
      if (wb) {
        const wr = wb.getBoundingClientRect();
        return {
          top: Math.max(12, Math.min(vh - 96, wr.top + 12)),
          left: wr.left + 12,
          width: Math.max(220, wr.width - 24),
          height: 70,
        };
      }
    }

    if (stepId === 'open_plot' || stepId === 'harvest') {
      const realPlot = this.readVisibleRect(document.querySelector<HTMLElement>('app-farming-grid .ground-station'));
      if (realPlot) return realPlot;
      // Fallback: exact top-left 2-column grid cell of FarmingGrid inside workbench
      const wb = document.querySelector<HTMLElement>('main.workbench-scroll, .wood-workbench');
      if (wb) {
        const wr = wb.getBoundingClientRect();
        const colW = Math.floor((wr.width - 36) / 2);
        return {
          top: Math.max(12, Math.min(vh - 180, wr.top + 12)),
          left: wr.left + 12,
          width: Math.max(140, colW),
          height: 152,
        };
      }
    }

    if (stepId === 'end_week') {
      const endBtn = this.readVisibleRect(document.querySelector<HTMLElement>('[data-action="end-turn"]'));
      if (endBtn) return endBtn;
    }

    // Safe centered fallback
    return { top: vh / 2 - 36, left: vw / 2 - 140, width: 280, height: 72 };
  }

  private measureAnchor(): void {
    const step = this.currentStep();
    if (step.mode !== 'anchored') {
      this.anchorBox.set(null);
      return;
    }

    const rect = this.resolveRawRect(step.id);
    if (!rect) {
      this.anchorBox.set(null);
      return;
    }

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const bottom = rect.top + rect.height;
    const spaceAbove = rect.top;
    const spaceBelow = vh - bottom;
    const margin = 12;
    const estimatedCardH = 180;

    // On mobile landscape or short wide screens, place the story card on the opposite horizontal side
    // of the spotlighted target so it NEVER overlaps the target button.
    const targetCenterX = rect.left + rect.width / 2;
    const useSideLayout =
      vw >= 580 &&
      (vh <= 580 || (spaceAbove < estimatedCardH + 44 && spaceBelow < estimatedCardH + 44));

    const pointerLeft = Math.max(24, Math.min(vw - 24, targetCenterX));
    let pointerAbove: boolean;
    let pointerTop: number;
    let cardTop = 'auto';
    let cardBottom = 'auto';
    let cardLeft = '50%';
    let cardRight = 'auto';
    let cardTransform = 'translateX(-50%)';
    let cardMaxWidth = 'min(410px, calc(100vw - 24px))';

    if (useSideLayout) {
      pointerAbove = spaceAbove >= spaceBelow && rect.top >= 36;
      pointerTop = pointerAbove ? Math.max(6, rect.top - 32) : Math.min(vh - 30, bottom + 8);
      cardTop = '50%';
      cardBottom = 'auto';
      cardTransform = 'translateY(-50%)';

      const targetOnRight = targetCenterX >= vw * 0.44;
      if (targetOnRight) {
        const availW = Math.floor(rect.left - 24);
        cardLeft = `${margin}px`;
        cardRight = 'auto';
        cardMaxWidth = `${Math.max(220, Math.min(370, availW))}px`;
      } else {
        const availW = Math.floor(vw - (rect.left + rect.width) - 24);
        cardLeft = 'auto';
        cardRight = `${margin}px`;
        cardMaxWidth = `${Math.max(220, Math.min(370, availW))}px`;
      }
    } else {
      const placeCardAbove = spaceAbove >= spaceBelow;
      pointerAbove = placeCardAbove && rect.top >= 38;
      pointerTop = pointerAbove ? rect.top - 32 : Math.min(vh - 30, bottom + 8);

      if (placeCardAbove) {
        const desiredBottom = vh - rect.top + 42;
        const maxBottom = Math.max(margin, vh - margin - estimatedCardH);
        cardBottom = `${Math.max(margin, Math.min(maxBottom, desiredBottom))}px`;
      } else {
        const desiredTop = bottom + 42;
        const maxTop = Math.max(margin, vh - margin - estimatedCardH);
        cardTop = `${Math.max(margin, Math.min(maxTop, desiredTop))}px`;
      }
    }

    this.anchorBox.set({
      top: rect.top,
      left: rect.left,
      width: rect.width,
      height: rect.height,
      pointerLeft,
      pointerTop,
      pointerEmoji: pointerAbove ? '👇' : '👆',
      cardTop,
      cardBottom,
      cardLeft,
      cardRight,
      cardTransform,
      cardMaxWidth,
    });
  }
}
