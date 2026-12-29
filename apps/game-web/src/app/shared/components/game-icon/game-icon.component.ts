import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { resolveGameIconSrc } from '../../../core/constants/game-assets.constants';

/**
 * Lightweight inline tiny-icon renderer that replaces system emojis with
 * Cropycle's hand-painted WebP icons, falling back cleanly to the emoji string
 * if no custom artwork is registered.
 */
@Component({
  selector: 'app-game-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (src(); as imgSrc) {
      <img
        [src]="imgSrc"
        [alt]="alt()"
        [style.width.px]="size()"
        [style.height.px]="size()"
        class="game-icon-img"
        loading="lazy"
        decoding="async"
        aria-hidden="true"
      />
    } @else {
      <span class="game-icon-fallback" [style.font-size.px]="size()" aria-hidden="true">
        {{ fallback() || icon() }}
      </span>
    }
  `,
  styles: [
    `
      :host {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        vertical-align: middle;
        flex-shrink: 0;
        line-height: 1;
      }

      .game-icon-img {
        display: block;
        object-fit: contain;
        pointer-events: none;
        user-select: none;
        filter: drop-shadow(0 1px 1.5px rgba(24, 12, 4, 0.32));
      }

      .game-icon-fallback {
        display: inline-block;
        line-height: 1;
      }
    `,
  ],
})
export class GameIconComponent {
  /** Semantic icon key (e.g. 'gold_coin', 'pumpkin', 'bag') or emoji (e.g. '🪙', '🎃') */
  readonly icon = input<string | null | undefined>('');
  /** Optional secondary key or emoji fallback when primary icon key has no direct match */
  readonly fallback = input<string | null | undefined>('');
  /** Square icon size in CSS pixels */
  readonly size = input<number>(18);
  readonly alt = input<string>('');

  readonly src = computed(
    () => resolveGameIconSrc(this.icon()) ?? resolveGameIconSrc(this.fallback()),
  );
}
