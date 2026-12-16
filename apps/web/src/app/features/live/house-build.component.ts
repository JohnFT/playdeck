import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * Original vector summer house for the Summer House checkpoint, built in five parts as answers come in:
 * 1 foundation · 2 walls · 3 roof · 4 door & windows · 5 pool & palm tree. `building` swings a hammer and
 * drops sparkles (shown while waiting and when a part is added).
 */
@Component({
  selector: 'bla-house-build',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block', role: 'img', '[attr.aria-label]': "'Summer house: ' + label()", '[class.building]': 'building()' },
  template: `
    <svg viewBox="0 0 260 170" class="h-full w-full overflow-visible" aria-hidden="true">
      <!-- ground + plot -->
      <ellipse cx="130" cy="156" rx="125" ry="12" fill="#7cc36b" />
      <rect x="40" y="140" width="180" height="14" rx="3" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="6 5" opacity="0.8" />
      @if (stage() >= 1) {
        <rect class="part" x="44" y="132" width="172" height="12" rx="2" fill="#a9a29a" />
      }
      @if (stage() >= 2) {
        <g class="part">
          <rect x="56" y="78" width="148" height="56" fill="#f6e3c4" />
          <path d="M56 92h148M56 106h148M56 120h148" stroke="#e2c79e" stroke-width="2" />
        </g>
      }
      @if (stage() >= 3) {
        <path class="part" d="M44 80 L130 30 L216 80 Z" fill="#d0583c" stroke="#9e3a24" stroke-width="3" stroke-linejoin="round" />
      }
      @if (stage() >= 4) {
        <g class="part">
          <rect x="118" y="100" width="24" height="34" rx="2" fill="#8a5a2b" />
          <circle cx="137" cy="118" r="2" fill="#f5c542" />
          <rect x="72" y="92" width="28" height="22" rx="2" fill="#8fd3ff" stroke="#fff" stroke-width="3" />
          <rect x="160" y="92" width="28" height="22" rx="2" fill="#8fd3ff" stroke="#fff" stroke-width="3" />
        </g>
      }
      @if (stage() >= 5) {
        <g class="part">
          <ellipse cx="236" cy="150" rx="20" ry="6" fill="#4ab4ff" stroke="#fff" stroke-width="2" />
          <path d="M20 150 C22 125 26 110 30 96" stroke="#8a5a2b" stroke-width="5" fill="none" />
          <path d="M30 96 c-14 -6 -22 2 -26 8 M30 96 c12 -8 22 -4 26 2 M30 96 c-4 -12 2 -20 8 -22 M30 96 c-10 -10 -20 -10 -24 -6" stroke="#3aa35b" stroke-width="5" fill="none" stroke-linecap="round" />
        </g>
      }
      <!-- hammer -->
      <g class="hammer">
        <rect x="210" y="16" width="6" height="34" rx="2" fill="#b07a3c" />
        <rect x="200" y="10" width="26" height="12" rx="3" fill="#8f97a8" />
      </g>
    </svg>
    @if (building()) {
      <span class="spark s1" aria-hidden="true">✦</span>
      <span class="spark s2" aria-hidden="true">✧</span>
      <span class="spark s3" aria-hidden="true">✦</span>
    }
  `,
  styles: `
    .part {
      transform-box: fill-box;
      transform-origin: 50% 100%;
      animation: drop 0.6s cubic-bezier(0.2, 1.5, 0.4, 1) both;
    }
    .hammer {
      transform-box: fill-box;
      transform-origin: 50% 100%;
      opacity: 0;
    }
    :host(.building) .hammer {
      opacity: 1;
      animation: hammer 0.5s ease-in-out infinite alternate;
    }
    @keyframes drop {
      from {
        transform: translateY(-40%) scale(0.9);
        opacity: 0;
      }
    }
    @keyframes hammer {
      from {
        transform: rotate(25deg);
      }
      to {
        transform: rotate(-35deg);
      }
    }
    .spark {
      position: absolute;
      font-size: 1.4em;
      color: #ffe27a;
      text-shadow: 0 0 6px rgb(255 226 122 / 0.9);
      animation: twinkle 1.2s ease-in-out infinite;
      pointer-events: none;
    }
    .s1 {
      left: 30%;
      top: 15%;
    }
    .s2 {
      left: 62%;
      top: 5%;
      animation-delay: 0.4s;
    }
    .s3 {
      left: 48%;
      top: 40%;
      animation-delay: 0.8s;
    }
    @keyframes twinkle {
      0%,
      100% {
        transform: scale(0.4);
        opacity: 0;
      }
      50% {
        transform: scale(1.2);
        opacity: 1;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .part,
      .hammer,
      .spark {
        animation: none !important;
      }
    }
  `,
})
export class HouseBuildComponent {
  /** Parts built (0–5). */
  readonly stage = input(0);
  readonly building = input(false);
  protected readonly label = computed(
    () => ['empty plot', 'foundation', 'walls', 'roof', 'door and windows', 'pool and palm tree'][Math.max(0, Math.min(5, this.stage()))],
  );
}
