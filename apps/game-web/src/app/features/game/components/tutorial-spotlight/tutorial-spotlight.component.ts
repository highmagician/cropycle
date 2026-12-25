import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { GAME_ASSETS } from '../../../../core/constants/game-assets.constants';
import { NpcId, SceneId } from '../../../../core/models/game-save.models';

export interface TutorialStepSpec {
  stepNum: number;
  totalSteps: number;
  npcId: NpcId;
  npcName: string;
  storyParts: Array<{ text: string; highlight?: boolean }>;
  hint: string;
  selector: string;
}

interface SpotlightRect {
  vw: number;
  vh: number;
  top: number;
  left: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
  placeCardAbove: boolean;
  pointerLeft: number;
  pointerTop: number;
  pointerEmoji: string;
  cardTop: string;
  cardBottom: string;
}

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

  readonly tutorialStep = input<number | null>(null);
  readonly activeScene = input.required<SceneId>();
  readonly activeDrawer = input.required<'none' | 'bag' | 'plot' | 'quests' | 'market'>();
  readonly offerSum = input<number>(0);
  readonly wheatSeedCost = input<number>(1);
  readonly hasWheatInCart = input<boolean>(false);

  readonly skipClick = output<void>();

  readonly activeSpec = signal<TutorialStepSpec | null>(null);
  readonly spotlightRect = signal<SpotlightRect | null>(null);

  private activeTargetEl: HTMLElement | null = null;
  private rafId: number | null = null;

  constructor() {
    const onViewportChange = () => this.scheduleMeasure();
    window.addEventListener('resize', onViewportChange, { passive: true });
    window.addEventListener('scroll', onViewportChange, { passive: true, capture: true });

    this.destroyRef.onDestroy(() => {
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
      }
    });

    effect(() => {
      // Track all reactive inputs that determine which element is spotlighted
      const step = this.tutorialStep();
      const scene = this.activeScene();
      const drawer = this.activeDrawer();
      const offer = this.offerSum();
      const wheatCost = this.wheatSeedCost();
      const hasWheat = this.hasWheatInCart();

      const spec = this.resolveStepSpec(step, scene, drawer, offer, wheatCost, hasWheat);
      this.activeSpec.set(spec);

      if (!spec) {
        this.activeTargetEl = null;
        this.spotlightRect.set(null);
        return;
      }

      // Defer DOM query & geometry measurement to after Angular commits the current view
      this.scheduleMeasure(true);
    });
  }

  getPortrait(npcId: NpcId): string {
    return GAME_ASSETS.SPRITES.portraits[npcId] ?? GAME_ASSETS.SPRITES.portraits.grandpa;
  }

  private scheduleMeasure(shouldScrollIntoView = false): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
    }
    this.rafId = requestAnimationFrame(() => {
      this.rafId = null;
      this.measureTarget(shouldScrollIntoView);
    });
  }

  private measureTarget(shouldScrollIntoView: boolean): void {
    const spec = this.activeSpec();
    if (!spec) {
      this.spotlightRect.set(null);
      return;
    }

    const target = this.findVisibleElement(spec.selector);
    if (!target) {
      this.activeTargetEl = null;
      this.spotlightRect.set(null);
      return;
    }

    if (shouldScrollIntoView && target !== this.activeTargetEl) {
      try {
        target.scrollIntoView({ behavior: 'instant' as ScrollBehavior, block: 'center', inline: 'nearest' });
      } catch {
        // Ignore scrollIntoView errors in unsupported contexts
      }
    }

    this.activeTargetEl = target;
    const rect = target.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      this.spotlightRect.set(null);
      return;
    }

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const pad = 6;
    const top = Math.max(0, rect.top - pad);
    const left = Math.max(0, rect.left - pad);
    const right = Math.min(vw, rect.right + pad);
    const bottom = Math.min(vh, rect.bottom + pad);
    const width = Math.max(0, right - left);
    const height = Math.max(0, bottom - top);

    const spaceAbove = top;
    const spaceBelow = vh - bottom;
    const placeCardAbove = spaceAbove >= spaceBelow;

    const pointerLeft = Math.max(24, Math.min(vw - 24, left + width / 2));
    const pointerAbove = placeCardAbove && top >= 36;
    const pointerEmoji = pointerAbove ? '👇' : '👆';
    const pointerTop = pointerAbove ? top - 30 : Math.min(vh - 30, bottom + 6);

    const estimatedCardH = 165;
    const margin = 12;
    let cardTop = 'auto';
    let cardBottom = 'auto';

    if (placeCardAbove) {
      const desiredBottom = vh - top + 36;
      const maxBottom = Math.max(margin, vh - margin - estimatedCardH);
      cardBottom = `${Math.max(margin, Math.min(maxBottom, desiredBottom))}px`;
    } else {
      const desiredTop = bottom + 36;
      const maxTop = Math.max(margin, vh - margin - estimatedCardH);
      cardTop = `${Math.max(margin, Math.min(maxTop, desiredTop))}px`;
    }

    this.spotlightRect.set({
      vw,
      vh,
      top,
      left,
      right,
      bottom,
      width,
      height,
      placeCardAbove,
      pointerLeft,
      pointerTop,
      pointerEmoji,
      cardTop,
      cardBottom,
    });
  }

  private findVisibleElement(selector: string): HTMLElement | null {
    const selectors = selector.split(',').map((s) => s.trim());
    for (const sel of selectors) {
      const list = document.querySelectorAll<HTMLElement>(sel);
      for (const el of Array.from(list)) {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          return el;
        }
      }
    }
    return null;
  }

  private resolveStepSpec(
    step: number | null,
    scene: SceneId,
    drawer: 'none' | 'bag' | 'plot' | 'quests' | 'market',
    offerSum: number,
    wheatSeedCost: number,
    hasWheatInCart: boolean,
  ): TutorialStepSpec | null {
    if (step === null || step < 0 || step > 5) return null;

    // Pause spotlight while unrelated drawers (bag, quests/settings) are open
    if (drawer === 'bag' || drawer === 'quests') return null;

    if (step === 0) {
      if (scene !== 'farm') {
        return {
          stepNum: 1,
          totalSteps: 6,
          npcId: 'grandpa',
          npcName: 'คุณปู่',
          storyParts: [
            { text: '“มากับปู่ก่อนนะหลาน กลับไปเริ่มต้นกันที่ ' },
            { text: 'ที่นา', highlight: true },
            { text: ' ของเรากันเถอะ!”' },
          ],
          hint: 'แตะเพื่อกลับไปที่นา',
          selector: '[data-tab="farm"]',
        };
      }
      return {
        stepNum: 1,
        totalSteps: 6,
        npcId: 'grandpa',
        npcName: 'คุณปู่',
        storyParts: [
          { text: '“ยินดีต้อนรับกลับบ้านนะหลาน! ที่นาของเราเพิ่งเริ่มต้น ยังไม่มีเมล็ดพันธุ์เลย... ลองเก็บ ' },
          { text: '🌿 สมุนไพรป่า', highlight: true },
          { text: ' ริมรั้วก่อนสิ เก็บฟรีได้ทุกสัปดาห์ เอาไปแลกเมล็ดในหมู่บ้านได้นะ!”' },
        ],
        hint: 'แตะ 🌿 เก็บสมุนไพรป่า',
        selector: '[data-action="forage"]',
      };
    }

    if (step === 1) {
      return {
        stepNum: 2,
        totalSteps: 6,
        npcId: 'grandpa',
        npcName: 'คุณปู่',
        storyParts: [
          { text: '“เก่งมากหลาน ได้สมุนไพรป่ามาแล้ว! ป้าสมศรีที่ร้านค้าในหมู่บ้านรับแลกของป่าเป็นเมล็ดพันธุ์อยู่นะ ลองเดินไป ' },
          { text: 'หมู่บ้าน', highlight: true },
          { text: ' กันเถอะ”' },
        ],
        hint: 'แตะปุ่ม หมู่บ้าน เพื่อเปลี่ยนฉาก',
        selector: '[data-tab="village"]',
      };
    }

    if (step === 2) {
      if (drawer === 'market') {
        if (offerSum < wheatSeedCost) {
          return {
            stepNum: 3,
            totalSteps: 6,
            npcId: 'somsri',
            npcName: 'ป้าสมศรี',
            storyParts: [
              { text: '“ร้านป้าใช้ระบบแลกของกันจ้ะ ลองกดปุ่ม ' },
              { text: '+', highlight: true },
              { text: ' ที่ ' },
              { text: '🌿 สมุนไพรป่า', highlight: true },
              { text: ' เพื่อวางของที่จะนำมาแลกก่อนนะ (ได้ 1G)”' },
            ],
            hint: 'กด + เพื่อวางสมุนไพรป่าแลกเปลี่ยน',
            selector: '[data-offer-card="wild_herb"]:not([disabled]), [data-offer-inc]:not([disabled])',
          };
        }
        if (!hasWheatInCart) {
          return {
            stepNum: 3,
            totalSteps: 6,
            npcId: 'somsri',
            npcName: 'ป้าสมศรี',
            storyParts: [
              { text: '“เยี่ยมเลยจ้ะ! ทีนี้กดปุ่ม ' },
              { text: '+', highlight: true },
              { text: ' ที่ ' },
              { text: '🌾 เมล็ดข้าวสาลี', highlight: true },
              { text: ' เพื่อหยิบใส่ตะกร้าแลกเปลี่ยนได้เลย”' },
            ],
            hint: 'กด + เพื่อเลือกซื้อเมล็ดข้าวสาลี',
            selector: '[data-cart-card="wheat_seed"]:not([disabled])',
          };
        }
        return {
          stepNum: 3,
          totalSteps: 6,
          npcId: 'somsri',
          npcName: 'ป้าสมศรี',
          storyParts: [
            { text: '“แต้มแลกเปลี่ยนพอดีกันเป๊ะเลย! กดปุ่ม ' },
            { text: '🤝 แลกเปลี่ยน', highlight: true },
            { text: ' เพื่อรับเมล็ดข้าวสาลีกลับไปปลูกได้เลยจ้ะ”' },
          ],
          hint: 'กด 🤝 แลกเปลี่ยน เพื่อยืนยัน',
          selector: '#modal-confirm-trade',
        };
      }

      if (scene !== 'village') {
        return {
          stepNum: 3,
          totalSteps: 6,
          npcId: 'grandpa',
          npcName: 'คุณปู่',
          storyParts: [
            { text: '“ไปที่ ' },
            { text: 'หมู่บ้าน', highlight: true },
            { text: ' ก่อนนะหลาน ป้าสมศรีรออยู่ที่ร้านค้าแล้ว”' },
          ],
          hint: 'แตะปุ่ม หมู่บ้าน',
          selector: '[data-tab="village"]',
        };
      }

      return {
        stepNum: 3,
        totalSteps: 6,
        npcId: 'somsri',
        npcName: 'ป้าสมศรี',
        storyParts: [
          { text: '“อ้าว หลานคุณปู่มาแล้วเหรอจ๊ะ! เข้ามาดูใน ' },
          { text: '🏪 ร้านค้าหมู่บ้าน', highlight: true },
          { text: ' ของป้าก่อนสิ ป้าเตรียมเมล็ดข้าวสาลีดีๆ ไว้ให้แลกเลยนะ”' },
        ],
        hint: 'แตะเปิดร้านแลกเปลี่ยน (Barter Shop)',
        selector: '[data-action="open-market"]',
      };
    }

    if (step === 3) {
      if (drawer === 'plot') {
        return {
          stepNum: 4,
          totalSteps: 6,
          npcId: 'grandpa',
          npcName: 'คุณปู่',
          storyParts: [
            { text: '“เลือกปลูก ' },
            { text: '🌾 ข้าวสาลี', highlight: true },
            { text: ' เลยหลาน ข้าวสาลีโตง่าย ทนทุกฤดู แป๊บเดียวก็ได้เก็บเกี่ยวแล้ว!”' },
          ],
          hint: 'กดลงปลูก ข้าวสาลี',
          selector: '[data-modal-recipe="grow_wheat"]',
        };
      }

      if (scene !== 'farm') {
        return {
          stepNum: 4,
          totalSteps: 6,
          npcId: 'grandpa',
          npcName: 'คุณปู่',
          storyParts: [
            { text: '“ได้เมล็ดข้าวสาลีจากป้าสมศรีแล้ว! กลับไปที่ ' },
            { text: '🏡 ที่นา', highlight: true },
            { text: ' ของเรากันเถอะ จะได้รีบลงดินปลูกกัน”' },
          ],
          hint: 'แตะปุ่ม กลับที่นา',
          selector: '[data-tab="farm"]',
        };
      }

      return {
        stepNum: 4,
        totalSteps: 6,
        npcId: 'grandpa',
        npcName: 'คุณปู่',
        storyParts: [
          { text: '“เห็นกระบะ ' },
          { text: 'แปลงปลูก', highlight: true },
          { text: ' ที่ว่างอยู่ไหมหลาน? แตะที่แปลงว่างเพื่อลงเมล็ดข้าวสาลีได้เลย”' },
        ],
        hint: 'แตะที่ แปลงปลูก ที่ว่าง',
        selector: '[data-station-empty="1"], [data-action="end-turn"]',
      };
    }

    if (step === 4) {
      return {
        stepNum: 5,
        totalSteps: 6,
        npcId: 'mint',
        npcName: 'มิ้นท์',
        storyParts: [
          { text: '“ว้าว ลงเมล็ดข้าวสาลีแล้วเหรอ! พืชต้องใช้เวลาเติบโตนะ ลองกดปุ่ม ' },
          { text: '⏭️ จบสัปดาห์', highlight: true },
          { text: ' เพื่อให้เวลา ⏳ นับถอยหลังจนข้าวสาลีออกรวงสุกเต็มแปลงเลย!”' },
        ],
        hint: 'กดปุ่ม ⏭️ จบสัปดาห์ เพื่อผ่านเวลา',
        selector: '[data-action="end-turn"]',
      };
    }

    if (step === 5) {
      if (scene !== 'farm') {
        return {
          stepNum: 6,
          totalSteps: 6,
          npcId: 'grandpa',
          npcName: 'คุณปู่',
          storyParts: [
            { text: '“ข้าวสาลีที่นาสุกแล้วนะหลาน! รีบกลับไปที่ ' },
            { text: '🏡 ที่นา', highlight: true },
            { text: ' เพื่อเก็บเกี่ยวกันเถอะ”' },
          ],
          hint: 'แตะปุ่ม กลับที่นา',
          selector: '[data-tab="farm"]',
        };
      }
      return {
        stepNum: 6,
        totalSteps: 6,
        npcId: 'grandpa',
        npcName: 'คุณปู่',
        storyParts: [
          { text: '“ดูสิหลาน ข้าวสาลีออกรวงเหลืองอร่ามพร้อมเก็บแล้ว! แตะปุ่ม ' },
          { text: '🧺 เก็บ!', highlight: true },
          { text: ' เพื่อเก็บเกี่ยวผลผลิตแรกของเรากันเลย!”' },
        ],
        hint: 'แตะปุ่ม 🧺 เก็บ! บนแปลงข้าวสาลี',
        selector: '[data-collect]',
      };
    }

    return null;
  }
}
