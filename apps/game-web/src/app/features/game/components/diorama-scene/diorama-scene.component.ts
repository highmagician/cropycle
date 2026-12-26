import { NgClass } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  NgZone,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { GAME_ASSETS, getSceneBackground } from '../../../../core/constants/game-assets.constants';
import { GameContentStore } from '../../../../core/content/game-content.store';
import {
  FestivalDefinition,
  NpcId,
  SceneId,
  SeasonId,
} from '../../../../core/models/game-save.models';

interface WalkRipple {
  id: number;
  left: number;
  top: number;
}

interface DepthEntry {
  fig: HTMLElement;
  anchor: HTMLElement;
}

@Component({
  selector: 'app-diorama-scene',
  standalone: true,
  imports: [NgClass],
  templateUrl: './diorama-scene.component.html',
  styleUrl: './diorama-scene.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DioramaSceneComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly ngZone = inject(NgZone);
  private readonly content = inject(GameContentStore);

  readonly scene = input.required<SceneId>();
  readonly season = input.required<SeasonId>();
  readonly visitors = input<Array<Exclude<NpcId, 'grandpa'>>>([]);
  readonly activeFestival = input<FestivalDefinition | null>(null);

  readonly npcSelect = output<NpcId>();
  readonly shopSelect = output<void>();
  readonly sceneSwipe = output<SceneId>();

  readonly stageRef = viewChild<ElementRef<HTMLElement>>('miniStage');
  readonly playerRef = viewChild<ElementRef<HTMLElement>>('playerAvatar');

  readonly sceneBgUrl = computed(() => getSceneBackground(this.scene(), this.season()));
  readonly playerChibi = GAME_ASSETS.SPRITES.characters.player;
  readonly grandpaChibi = GAME_ASSETS.SPRITES.characters.grandpa;
  readonly somsriChibi = GAME_ASSETS.SPRITES.characters.somsri;

  readonly grandpaPlacement = computed(() => this.content.npcs().grandpa?.placement);
  readonly somsriPlacement = computed(() => this.content.npcs().somsri?.placement);

  readonly isWalking = signal<boolean>(false);
  readonly playerBadge = signal<string | null>(null);
  readonly ripples = signal<WalkRipple[]>([]);

  private walkTimer: ReturnType<typeof setTimeout> | null = null;
  private depthRafId: number | null = null;
  private cachedFigurines: DepthEntry[] = [];
  private figurinesDirty = true;
  private lastDepthSortAt = 0;
  private pausedTargetEl: HTMLElement | null = null;
  private rippleSeq = 0;

  // Horizontal swipe gesture tracking on the avatar walking area
  private swipePointerId: number | null = null;
  private swipeStartX = 0;
  private swipeStartY = 0;
  private swipeStartAt = 0;
  private suppressNextClick = false;
  private suppressClickTimer: ReturnType<typeof setTimeout> | null = null;

  /** Unified walkable ground ratio across BOTH Farm and Village scenes (bottom ~38% of stage) */
  private readonly WALKABLE_GROUND_TOP_RATIO = 0.62;

  constructor() {
    this.startDepthSortLoop();

    // Mark figurine cache dirty whenever scene or visitors change
    effect(() => {
      this.scene();
      this.visitors();
      this.figurinesDirty = true;
    });

    // Reset player walk animation cleanly when switching between farm and village
    effect(() => {
      this.scene();
      this.cancelActiveWalk();
      requestAnimationFrame(() => this.resetPlayerToDefaultGround());
    });
  }

  /**
   * Bird's-eye view depth sorting: avatars further down the stage (larger foot Y)
   * are closer to the camera and always render in front of avatars higher up.
   * Optimized to avoid layout thrashing (batched DOM reads before writes),
   * cache figurine references, throttle when idle, and pause when tab is hidden.
   */
  private startDepthSortLoop(): void {
    this.ngZone.runOutsideAngular(() => {
      const syncDepth = (now: number) => {
        this.depthRafId = null;
        if (document.hidden) return;

        const minInterval = this.isWalking() ? 32 : 66;
        if (now - this.lastDepthSortAt >= minInterval) {
          this.lastDepthSortAt = now;
          const stage = this.stageRef()?.nativeElement;
          if (stage) {
            if (this.figurinesDirty) {
              const nodes = stage.querySelectorAll<HTMLElement>('.mini-figurine');
              const entries: DepthEntry[] = [];
              for (let i = 0; i < nodes.length; i++) {
                const fig = nodes[i];
                entries.push({
                  fig,
                  anchor: fig.querySelector<HTMLElement>('.mini-doll') ?? fig,
                });
              }
              this.cachedFigurines = entries;
              this.figurinesDirty = false;
            }

            if (this.cachedFigurines.length > 0) {
              // Phase 1: Batch all layout reads to avoid forced synchronous reflow per item
              const stageTop = stage.getBoundingClientRect().top;
              const nextZList = new Array<string>(this.cachedFigurines.length);
              for (let i = 0; i < this.cachedFigurines.length; i++) {
                const footY =
                  this.cachedFigurines[i].anchor.getBoundingClientRect().bottom - stageTop;
                nextZList[i] = String(Math.max(20, 100 + Math.round(footY)));
              }

              // Phase 2: Batch all style writes
              for (let i = 0; i < this.cachedFigurines.length; i++) {
                const fig = this.cachedFigurines[i].fig;
                const nextZ = nextZList[i];
                if (fig.style.zIndex !== nextZ) {
                  fig.style.zIndex = nextZ;
                }
              }
            }
          }
        }

        this.depthRafId = requestAnimationFrame(syncDepth);
      };

      const schedule = () => {
        if (!document.hidden && this.depthRafId === null) {
          this.depthRafId = requestAnimationFrame(syncDepth);
        }
      };

      const onVisibilityChange = () => {
        if (document.hidden) {
          if (this.depthRafId !== null) {
            cancelAnimationFrame(this.depthRafId);
            this.depthRafId = null;
          }
        } else {
          schedule();
        }
      };

      document.addEventListener('visibilitychange', onVisibilityChange);
      schedule();

      this.destroyRef.onDestroy(() => {
        document.removeEventListener('visibilitychange', onVisibilityChange);
        this.cancelActiveWalk();
        if (this.depthRafId !== null) {
          cancelAnimationFrame(this.depthRafId);
          this.depthRafId = null;
        }
      });
    });
  }

  getNpcChibi(npcId: NpcId): string {
    return GAME_ASSETS.SPRITES.characters[npcId] ?? GAME_ASSETS.SPRITES.characters.player;
  }

  getNpcName(npcId: NpcId): string {
    return this.content.npcs()[npcId]?.name ?? npcId;
  }

  getNpcStrollClass(npcId: NpcId, idx: number): string {
    return this.content.npcs()[npcId]?.placement.strollClass ?? `stroll-${idx % 3}`;
  }

  /** Horizontal swipe on the walking area: swipe left -> village, swipe right -> farm */
  onStagePointerDown(event: PointerEvent): void {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    this.swipePointerId = event.pointerId;
    this.swipeStartX = event.clientX;
    this.swipeStartY = event.clientY;
    this.swipeStartAt = Date.now();
  }

  onStagePointerUp(event: PointerEvent): void {
    if (this.swipePointerId === null || event.pointerId !== this.swipePointerId) {
      return;
    }
    const dx = event.clientX - this.swipeStartX;
    const dy = event.clientY - this.swipeStartY;
    const dt = Date.now() - this.swipeStartAt;
    this.swipePointerId = null;

    if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.35 && dt <= 750) {
      this.suppressNextClick = true;
      if (this.suppressClickTimer) {
        clearTimeout(this.suppressClickTimer);
      }
      this.suppressClickTimer = setTimeout(() => {
        this.suppressNextClick = false;
        this.suppressClickTimer = null;
      }, 120);

      if (dx < 0 && this.scene() !== 'village') {
        this.sceneSwipe.emit('village');
      } else if (dx > 0 && this.scene() !== 'farm') {
        this.sceneSwipe.emit('farm');
      }
    }
  }

  onStagePointerCancel(): void {
    this.swipePointerId = null;
  }

  /** Tap anywhere on the diorama stage to walk the player avatar within the unified ground area */
  onStageClick(event: MouseEvent): void {
    if (this.suppressNextClick) {
      this.suppressNextClick = false;
      return;
    }

    const target = event.target as HTMLElement | null;
    if (target?.closest('[data-npc-figurine]')) {
      return;
    }

    const stage = this.stageRef()?.nativeElement;
    const avatar = this.playerRef()?.nativeElement;
    if (!stage || !avatar) return;

    const stageRect = stage.getBoundingClientRect();
    const avRect = avatar.getBoundingClientRect();
    const avW = avRect.width || 44;
    const avH = avRect.height || 66;

    // Aim avatar feet at the tapped point
    const rawLeft = event.clientX - stageRect.left - avW / 2;
    const rawTop = event.clientY - stageRect.top - avH + 10;

    this.walkPlayerTo(rawLeft, rawTop, { showRipple: true });
  }

  /** Clicking an NPC figurine directly walks the player over, then emits npcSelect */
  onNpcFigurineClick(event: MouseEvent, npcId: NpcId): void {
    event.stopPropagation();
    if (this.suppressNextClick) {
      this.suppressNextClick = false;
      return;
    }
    this.walkToNpc(npcId, () => this.npcSelect.emit(npcId));
  }

  /** Clicking Auntie Somsri figurine walks the player over, then opens the shop/NPC action */
  onShopFigurineClick(event: MouseEvent): void {
    event.stopPropagation();
    if (this.suppressNextClick) {
      this.suppressNextClick = false;
      return;
    }
    this.walkToNpc('somsri', () => this.shopSelect.emit());
  }

  /**
   * Public method callable from GameShellComponent (e.g. when selecting an NPC from the menu cards).
   * Walks the player avatar to the NPC's figurine in the scene, then invokes onArrive.
   */
  walkToNpc(npcId: NpcId, onArrive: () => void): void {
    const stage = this.stageRef()?.nativeElement;
    const avatar = this.playerRef()?.nativeElement;
    const npcEl = stage?.querySelector<HTMLElement>(`[data-npc-figurine="${npcId}"]`) ?? null;

    if (!stage || !avatar || !npcEl) {
      onArrive();
      return;
    }

    const stageRect = stage.getBoundingClientRect();
    const tgtRect = npcEl.getBoundingClientRect();
    const tgtLeft = tgtRect.left - stageRect.left;
    const tgtTop = tgtRect.top - stageRect.top;

    // For Auntie Somsri at the left stall, stand slightly in front & to the right of her stall
    const preferLeft =
      npcId === 'somsri' || tgtLeft < stageRect.width * 0.28 ? tgtLeft + 44 : tgtLeft - 42;
    const preferTop = npcId === 'somsri' ? tgtTop + 26 : tgtTop + 4;

    this.walkPlayerTo(preferLeft, preferTop, {
      badge: '💬',
      pauseTargetEl: npcEl,
      onArrive,
    });
  }

  // =========================================================================
  // Unified Walkable Bounds & Smooth Walking Engine
  // =========================================================================

  private getUnifiedGroundBounds(stage: HTMLElement, avW: number, avH: number) {
    const stageRect = stage.getBoundingClientRect();
    const minLeft = 8;
    const maxLeft = Math.max(minLeft, stageRect.width - avW - 8);
    const maxTop = Math.max(4, stageRect.height - avH - 4);
    // Identical walkable ground horizon across BOTH Farm and Village scenes
    const groundTopY = stageRect.height * this.WALKABLE_GROUND_TOP_RATIO;
    const rawMinTop = groundTopY - avH + 14;
    const minTop = Math.max(4, Math.min(maxTop, rawMinTop));
    return { stageRect, minLeft, maxLeft, minTop, maxTop };
  }

  private resetPlayerToDefaultGround(): void {
    const avatar = this.playerRef()?.nativeElement;
    if (!avatar) return;
    avatar.style.transition = 'none';
    avatar.style.top = '';
    avatar.style.right = '';
    avatar.style.left = this.scene() === 'farm' ? '70%' : '44%';
    avatar.style.bottom = '4%';
  }

  private walkPlayerTo(
    rawDestLeft: number,
    rawDestTop: number,
    opts: {
      showRipple?: boolean;
      badge?: string;
      pauseTargetEl?: HTMLElement | null;
      onArrive?: () => void;
    } = {},
  ): void {
    this.cancelActiveWalk();

    const stage = this.stageRef()?.nativeElement;
    const avatar = this.playerRef()?.nativeElement;
    if (!stage || !avatar) {
      opts.onArrive?.();
      return;
    }

    const avRect = avatar.getBoundingClientRect();
    const avW = avRect.width || 44;
    const avH = avRect.height || 66;
    const bounds = this.getUnifiedGroundBounds(stage, avW, avH);

    // Freeze avatar at its exact current visual coordinates (works smoothly even mid-walk)
    const curLeft = avRect.left - bounds.stageRect.left;
    const curTop = avRect.top - bounds.stageRect.top;
    avatar.style.transition = 'none';
    avatar.style.bottom = 'auto';
    avatar.style.right = 'auto';
    avatar.style.left = `${curLeft}px`;
    avatar.style.top = `${curTop}px`;
    void avatar.offsetWidth;

    const destLeft = Math.max(bounds.minLeft, Math.min(bounds.maxLeft, rawDestLeft));
    const destTop = Math.max(bounds.minTop, Math.min(bounds.maxTop, rawDestTop));

    const dist = Math.hypot(destLeft - curLeft, destTop - curTop);
    const durationMs =
      dist < 16 ? 200 : Math.round(Math.max(420, Math.min(1300, (dist / 115) * 1000)));

    if (opts.showRipple) {
      this.spawnRipple(destLeft + avW / 2, destTop + avH - 8);
    }

    if (opts.pauseTargetEl) {
      this.pausedTargetEl = opts.pauseTargetEl;
      this.pausedTargetEl.style.animationPlayState = 'paused';
    }

    this.isWalking.set(true);
    this.playerBadge.set(opts.badge ?? null);

    avatar.style.transition = `left ${durationMs}ms linear, top ${durationMs}ms linear`;
    avatar.style.left = `${destLeft}px`;
    avatar.style.top = `${destTop}px`;

    this.walkTimer = setTimeout(() => {
      this.walkTimer = null;
      this.isWalking.set(false);
      this.playerBadge.set(null);
      if (this.pausedTargetEl) {
        this.pausedTargetEl.style.animationPlayState = '';
        this.pausedTargetEl = null;
      }
      opts.onArrive?.();
    }, durationMs + 25);
  }

  private spawnRipple(centerX: number, footY: number): void {
    const id = ++this.rippleSeq;
    this.ripples.update((list) => [...list, { id, left: centerX, top: footY }]);
    setTimeout(() => {
      this.ripples.update((list) => list.filter((r) => r.id !== id));
    }, 680);
  }

  private cancelActiveWalk(): void {
    if (this.walkTimer) {
      clearTimeout(this.walkTimer);
      this.walkTimer = null;
    }
    if (this.pausedTargetEl) {
      this.pausedTargetEl.style.animationPlayState = '';
      this.pausedTargetEl = null;
    }
    this.isWalking.set(false);
    this.playerBadge.set(null);
  }
}
