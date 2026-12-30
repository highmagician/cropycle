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
import { SceneId } from '../../../../core/models/game-save.models';

export interface LiveTutorialStep {
  key: string;
  stepNum: number;
  weekLabel: string;
  selector: string;
  hint: string;
  text: string;
}

export interface CutoutLayout {
  left: number;
  top: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
  cardTop: string;
  cardBottom: string;
  cardLeft: string;
  cardTransform: string;
  cardMaxWidth: string;
}

@Component({
  selector: 'app-tutorial-spotlight',
  standalone: true,
  imports: [],
  templateUrl: './tutorial-spotlight.component.html',
  styleUrl: './tutorial-spotlight.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TutorialSpotlightComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly ngZone = inject(NgZone);

  readonly active = input<boolean>(false);
  readonly step = input<number | null>(null);
  readonly activeScene = input<SceneId>('farm');
  readonly isShopOpen = input<boolean>(false);
  readonly isGrandpaDialogOpen = input<boolean>(false);
  readonly npcDialogMode = input<string>('choices');
  readonly isPlotDrawerOpen = input<boolean>(false);
  readonly isRecipeDetailOpen = input<boolean>(false);
  readonly offerSum = input<number>(0);
  readonly cartCount = input<number>(0);
  readonly canConfirmTrade = input<boolean>(false);

  readonly skipClick = output<void>();

  readonly grandpaAvatar = GAME_ASSETS.SPRITES.characters.grandpa;
  readonly cutout = signal<CutoutLayout | null>(null);

  readonly currentStep = computed<LiveTutorialStep | null>(() => {
    const s = this.step();
    if (!this.active() || s === null) return null;

    switch (s) {
      case 1:
        return {
          key: 's1-dig',
          stepNum: 1,
          weekLabel: 'สัปดาห์ 1 · ขั้น 1/11',
          selector: '[data-action="dig-plot"]',
          hint: 'แตะปุ่ม "+ ขุดแปลงปลูกใหม่"',
          text: '“ยินดีต้อนรับสู่ฟาร์มของปู่นะหลาน! ตอนนี้ที่นายังว่างเปล่าอยู่ ลองแตะปุ่ม + ขุดแปลงปลูกใหม่ เพื่อขุดแปลงแรกกันเลย (ใช้เวลา 1 สัปดาห์ · 1 MD)”',
        };
      case 2:
        return {
          key: 's2-end-w1',
          stepNum: 2,
          weekLabel: 'สัปดาห์ 1 · ขั้น 2/11',
          selector: '[data-action="end-turn"]',
          hint: 'แตะปุ่ม "จบสัปดาห์"',
          text: '“เยี่ยมมาก! แปลงปลูกต้องใช้เวลาขุด 1 สัปดาห์ แตะปุ่ม จบสัปดาห์ เพื่อเข้าสู่สัปดาห์ที่ 2 แล้วแปลงใหม่จะพร้อมใช้งานเลย!”',
        };
      case 3:
        if (!this.isGrandpaDialogOpen()) {
          return {
            key: 's3a-talk-grandpa',
            stepNum: 3,
            weekLabel: 'สัปดาห์ 2 · ขั้น 3/11',
            selector: '[data-npc-figurine="grandpa"]',
            hint: 'แตะที่ "คุณปู่" บนที่นาเพื่อส่งเควสต์เตรียมดิน',
            text: '“แปลงแรกขุดเสร็จพร้อมใช้งานแล้วหลาน! ลองแตะคุยกับ ปู่ เพื่อส่งเควสต์ ‘เตรียมดิน’ แล้วรับทักษะปลูกพืชกันก่อนนะ”',
          };
        }
        if (this.npcDialogMode() !== 'chain-quest') {
          return {
            key: 's3b-choose-quest',
            stepNum: 3,
            weekLabel: 'สัปดาห์ 2 · ขั้น 3/11',
            selector: '[data-dialog-choice="chain-grandpa_farming"]',
            hint: 'แตะเลือกคุยเรื่องเควสต์ "เตรียมดิน"',
            text: '“แตะเลือกหัวข้อเควสต์เพื่อส่งงาน ‘เตรียมดิน’ ให้ปู่ได้เลยหลาน!”',
          };
        }
        return {
          key: 's3c-submit-quest',
          stepNum: 3,
          weekLabel: 'สัปดาห์ 2 · ขั้น 3/11',
          selector: '[data-action="submit-quest"]',
          hint: 'แตะปุ่ม "ยืนยันส่งเควสต์" เพื่อรับทักษะปลูกพืช',
          text: '“เรามีแปลงปลูกพร้อมใช้ครบ 1 แปลงแล้ว! กดปุ่มส่งเควสต์เพื่อรับทักษะ ‘ปลูกพืช’ จากปู่ได้เลย”',
        };
      case 4:
        return {
          key: 's4-forage',
          stepNum: 4,
          weekLabel: 'สัปดาห์ 2 · ขั้น 4/11',
          selector: '[data-action="forage"]',
          hint: 'แตะปุ่ม "เก็บสมุนไพรป่า"',
          text: '“ได้ทักษะปลูกพืชมาแล้ว! แต่กระเป๋าเรายังว่างอยู่ ลองกด เก็บสมุนไพรป่า เพื่อเก็บของป่าฟรีไปแลกเมล็ดพันธุ์กันก่อนนะหลาน”',
        };
      case 5:
        return {
          key: 's5-village',
          stepNum: 5,
          weekLabel: 'สัปดาห์ 2 · ขั้น 5/11',
          selector: '[data-tab="village"]',
          hint: 'แตะไปที่ "หมู่บ้าน"',
          text: '“ได้สมุนไพรป่ามาแล้ว (มูลค่า 1G)! ทีนี้แตะไปที่ หมู่บ้าน เพื่อเอาไปแลกเมล็ดไชเท้าที่ร้านป้าสมศรีกันเถอะ”',
        };
      case 6:
        if (!this.isShopOpen()) {
          return {
            key: 's6-open-shop',
            stepNum: 6,
            weekLabel: 'สัปดาห์ 2 · ขั้น 6/11',
            selector: '[data-action="open-market"]',
            hint: 'แตะเปิด "ร้านแลกเปลี่ยนป้าสมศรี"',
            text: '“ถึงหมู่บ้านแล้วหลาน! แตะที่ ร้านแลกเปลี่ยนป้าสมศรี เพื่อเข้าไปแลกเมล็ดไชเท้ากันเลย”',
          };
        }
        if (this.canConfirmTrade()) {
          return {
            key: 's7c-confirm-trade',
            stepNum: 7,
            weekLabel: 'สัปดาห์ 2 · ขั้น 7/11',
            selector: '#modal-confirm-trade',
            hint: 'แตะปุ่ม "ยืนยันแลกเปลี่ยน"',
            text: '“มูลค่าพอดีกันเป๊ะเลย (1G → 1G)! แตะปุ่ม ยืนยันแลกเปลี่ยน เพื่อรับเมล็ดไชเท้ากลับไปปลูกได้เลยหลาน!”',
          };
        }
        if (this.offerSum() < 1) {
          return {
            key: 's7a-offer-herb',
            stepNum: 7,
            weekLabel: 'สัปดาห์ 2 · ขั้น 7/11',
            selector: '[data-item-tile^="wild_herb::"], [data-item-tile="wild_herb"]',
            hint: 'แตะเลือก "สมุนไพรป่า" เพื่อวางแลก (1G)',
            text: '“ร้านป้าสมศรีใช้ระบบแลกเปลี่ยนให้มูลค่าเท่ากันนะ แตะที่ สมุนไพรป่า ในกระเป๋าเพื่อวางแลก (1G) ก่อนเลย!”',
          };
        }
        return {
          key: 's7b-buy-radish',
          stepNum: 7,
          weekLabel: 'สัปดาห์ 2 · ขั้น 7/11',
          selector: '[data-item-tile="turnip_seed"], [data-item-tile^="turnip_seed::"]',
          hint: 'แตะเลือกซื้อ "เมล็ดไชเท้า" (1G)',
          text: '“วางสมุนไพรป่า 1G แล้ว! ทีนี้แตะที่ เมล็ดไชเท้า (ราคาซื้อ 1G มีขายทุกฤดู) เพื่อหยิบใส่ตะกร้าเลยหลาน”',
        };
      case 8:
        return {
          key: 's8-farm',
          stepNum: 8,
          weekLabel: 'สัปดาห์ 2 · ขั้น 8/11',
          selector: '[data-tab="farm"]',
          hint: 'แตะปุ่ม "ที่นา / กลับที่นา"',
          text: '“ได้เมล็ดไชเท้ามาแล้ว! แตะปุ่ม กลับที่นา เพื่อเอาเมล็ดไปลงแปลงที่เราขุดเตรียมไว้กันเถอะ”',
        };
      case 9:
        if (!this.isPlotDrawerOpen()) {
          return {
            key: 's9a-open-plot',
            stepNum: 9,
            weekLabel: 'สัปดาห์ 2 · ขั้น 9/11',
            selector: '[data-station-empty="1"]',
            hint: 'แตะที่ "แปลงปลูก" ที่ว่างอยู่',
            text: '“กลับมาที่นาแล้ว! แตะที่ แปลงปลูก ที่ว่างอยู่เพื่อเปิดหน้าต่างเลือกเมล็ดพันธุ์ได้เลยหลาน”',
          };
        }
        if (this.isRecipeDetailOpen()) {
          return {
            key: 's8c-confirm-plant',
            stepNum: 8,
            weekLabel: 'สัปดาห์ 2 · ขั้น 8/10',
            selector: '[data-recipe-action="start"]',
            hint: 'แตะปุ่ม "สั่งปลูก (1 MD)"',
            text: '“ดูรายละเอียดเวลาปลูกและผลผลิตแล้ว แตะปุ่ม สั่งปลูก เพื่อลงเมล็ดไชเท้าได้เลยหลาน!”',
          };
        }
        return {
          key: 's9b-plant-radish',
          stepNum: 9,
          weekLabel: 'สัปดาห์ 2 · ขั้น 9/11',
          selector: '[data-item-tile="turnip_seed"], [data-item-tile^="turnip_seed::"]',
          hint: 'แตะ "เมล็ดไชเท้า" เพื่อดูรายละเอียดและสั่งปลูก',
          text: '“แตะที่ เมล็ดไชเท้า เพื่อดูรายละเอียดและลงปลูกได้เลย! ไชเท้าปลูกง่ายโตไว ฤดูร้อนใช้เวลาแค่ 1 สัปดาห์ (1 MD) ก็เก็บเกี่ยวได้แล้ว”',
        };
      case 10:
        return {
          key: 's10-end-w2',
          stepNum: 10,
          weekLabel: 'สัปดาห์ 2 · ขั้น 10/11',
          selector: '[data-action="end-turn"]',
          hint: 'แตะปุ่ม "จบสัปดาห์" เพื่อให้ไชเท้าโต',
          text: '“ลงเมล็ดไชเท้าเรียบร้อยแล้ว! กดปุ่ม จบสัปดาห์ เพื่อเข้าสู่สัปดาห์ที่ 3 แล้วไชเท้าจะโตพร้อมเก็บเกี่ยวเลยหลาน!”',
        };
      case 11:
        return {
          key: 's11-harvest',
          stepNum: 11,
          weekLabel: 'สัปดาห์ 3 · ขั้น 11/11',
          selector: '[data-collect]',
          hint: 'แตะปุ่ม "เก็บ!" บนแปลงไชเท้า',
          text: '“ดูสิหลาน ไชเท้าหัวอวบสุกพร้อมเก็บแล้ว! แตะปุ่ม เก็บ! เพื่อเก็บผลผลิตชุดแรกเข้ากระเป๋าได้เลย (ขายได้หัวละ 2G!)”',
        };
      default:
        return null;
    }
  });

  private rafId: number | null = null;
  private pollTimerId: ReturnType<typeof setInterval> | null = null;
  private lastScrolledKey = '';
  private listenersAttached = false;
  private readonly onViewportChange = () => this.scheduleMeasure();

  constructor() {
    this.destroyRef.onDestroy(() => this.teardown());

    effect(() => {
      const activeStep = this.currentStep();
      // Read activeScene to re-measure whenever scene switches
      this.activeScene();

      if (!activeStep) {
        this.cutout.set(null);
        this.lastScrolledKey = '';
        this.teardown();
        return;
      }

      this.attachListeners();
      this.scheduleMeasure(activeStep.key !== this.lastScrolledKey);
    });
  }

  private attachListeners(): void {
    if (this.listenersAttached || typeof window === 'undefined') return;
    this.listenersAttached = true;
    this.ngZone.runOutsideAngular(() => {
      window.addEventListener('resize', this.onViewportChange, { passive: true });
      window.addEventListener('scroll', this.onViewportChange, { capture: true, passive: true });
      window.addEventListener('orientationchange', this.onViewportChange, { passive: true });
      // Light polling while active so opening drawers/modals/animations never leave a stale hole
      this.pollTimerId = setInterval(() => this.scheduleMeasure(false), 180);
    });
  }

  private teardown(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.pollTimerId !== null) {
      clearInterval(this.pollTimerId);
      this.pollTimerId = null;
    }
    if (this.listenersAttached && typeof window !== 'undefined') {
      window.removeEventListener('resize', this.onViewportChange);
      window.removeEventListener('scroll', this.onViewportChange, true);
      window.removeEventListener('orientationchange', this.onViewportChange);
      this.listenersAttached = false;
    }
  }

  private scheduleMeasure(allowScrollIntoView = false): void {
    if (typeof window === 'undefined') return;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.rafId = requestAnimationFrame(() => {
      this.rafId = null;
      this.measureNow(allowScrollIntoView);
    });
  }

  private findVisibleTarget(selector: string): HTMLElement | null {
    const nodes = Array.from(document.querySelectorAll<HTMLElement>(selector));
    for (const el of nodes) {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        return el;
      }
    }
    return null;
  }

  private measureNow(allowScrollIntoView: boolean): void {
    const step = this.currentStep();
    if (!step || typeof window === 'undefined') return;

    const target = this.findVisibleTarget(step.selector);
    if (!target) {
      if (this.cutout() !== null) {
        this.ngZone.run(() => this.cutout.set(null));
      }
      return;
    }

    if (allowScrollIntoView && this.lastScrolledKey !== step.key) {
      this.lastScrolledKey = step.key;
      try {
        target.scrollIntoView({ behavior: 'instant', block: 'nearest', inline: 'nearest' });
      } catch {
        // Ignore browsers without 'instant'
      }
    }

    const r = target.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const pad = 6;

    const left = Math.max(2, Math.round(r.left - pad));
    const top = Math.max(2, Math.round(r.top - pad));
    const right = Math.min(vw - 2, Math.round(r.right + pad));
    const bottom = Math.min(vh - 2, Math.round(r.bottom + pad));
    const width = Math.max(0, right - left);
    const height = Math.max(0, bottom - top);

    const spaceAbove = top;
    const spaceBelow = vh - bottom;
    const cardMaxWidth = `${Math.min(400, vw - 24)}px`;

    let cardTop = 'auto';
    let cardBottom = 'auto';
    let cardLeft = '50%';
    let cardTransform = 'translateX(-50%)';

    const gap = 12;
    if (spaceAbove >= spaceBelow && spaceAbove >= 145) {
      cardBottom = `${Math.min(vh - 12, vh - top + gap)}px`;
    } else if (spaceBelow >= 145) {
      cardTop = `${Math.min(vh - 12, bottom + gap)}px`;
    } else if (vw >= 640 && left >= 280) {
      // Landscape fallback: dock card to the left of the cutout hole
      cardTop = '50%';
      cardLeft = `${Math.max(12, left - gap - Math.min(340, left - 24))}px`;
      cardTransform = 'translateY(-50%)';
    } else if (vw >= 640 && vw - right >= 280) {
      // Landscape fallback: dock card to the right of the cutout hole
      cardTop = '50%';
      cardLeft = `${right + gap}px`;
      cardTransform = 'translateY(-50%)';
    } else if (spaceAbove >= spaceBelow) {
      cardTop = '12px';
    } else {
      cardBottom = '12px';
    }

    const next: CutoutLayout = {
      left,
      top,
      width,
      height,
      right,
      bottom,
      cardTop,
      cardBottom,
      cardLeft,
      cardTransform,
      cardMaxWidth,
    };

    const prev = this.cutout();
    if (
      !prev ||
      prev.left !== next.left ||
      prev.top !== next.top ||
      prev.width !== next.width ||
      prev.height !== next.height ||
      prev.cardTop !== next.cardTop ||
      prev.cardBottom !== next.cardBottom ||
      prev.cardLeft !== next.cardLeft
    ) {
      this.ngZone.run(() => this.cutout.set(next));
    }
  }
}
