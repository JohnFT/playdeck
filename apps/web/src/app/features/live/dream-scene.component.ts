import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type DreamSceneType = 'cattle-collector' | 'passport-collector' | 'sentence-builder';

const STAMPS = [
  { city: 'ROMA', color: '#c2185b', x: 18, y: 22, r: -12 },
  { city: 'PARIS', color: '#1c7ed6', x: 58, y: 18, r: 9 },
  { city: 'BARCELONA', color: '#e08a00', x: 30, y: 58, r: 6 },
  { city: 'LONDON', color: '#2f9e44', x: 68, y: 56, r: -8 },
  { city: 'BERLIN', color: '#7048e8', x: 48, y: 38, r: 14 },
];
const COWS = [
  { x: 14, y: 48 },
  { x: 40, y: 56 },
  { x: 64, y: 46 },
  { x: 26, y: 70 },
  { x: 54, y: 72 },
];

/**
 * Dream-themed answer scenes (like the golf course / drums / house): the scene fills up with each right answer.
 *  - cattle-collector: cows walk into the pasture (Cattle Farm)
 *  - passport-collector: city stamps land on the passport (European Adventure)
 *  - sentence-builder: golden keys gather around the lock (English Academy)
 * `active` animates the newest item (waiting for answers / just answered right).
 */
@Component({
  selector: 'bla-dream-scene',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block', role: 'img', '[attr.aria-label]': 'label()', '[class.active]': 'active()' },
  template: `
    @switch (type()) {
      @case ('cattle-collector') {
        <div class="pasture absolute inset-0 overflow-hidden rounded-[12%/18%]">
          <img src="/assets/checkpoints/cattle-farm/props/fence.png" alt="" class="absolute bottom-[4%] left-0 h-[34%] w-1/2 object-cover object-left" />
          <img src="/assets/checkpoints/cattle-farm/props/fence.png" alt="" class="absolute bottom-[4%] right-0 h-[34%] w-1/2 object-cover object-right" />
          <img src="/assets/checkpoints/cattle-farm/props/barn.png" alt="" class="absolute right-[3%] top-[4%] h-[42%]" />
          @for (c of cows(); track $index; let last = $last) {
            <img src="/assets/checkpoints/cattle-farm/props/cow.png" alt="" class="cow absolute h-[34%]" [class.cow--new]="last && active()" [style.left.%]="c.x" [style.top.%]="c.y - 32" />
          }
        </div>
      }
      @case ('passport-collector') {
        <div class="absolute inset-0">
          <img src="/assets/checkpoints/european-adventure/props/passport-book.png" alt="" class="absolute inset-0 h-full w-full object-contain opacity-95" />
          @for (st of stamps(); track st.city; let last = $last) {
            <span class="stamp absolute" [class.stamp--new]="last && active()" [style.left.%]="st.x" [style.top.%]="st.y" [style.--c]="st.color" [style.--r]="st.r + 'deg'">{{ st.city }}</span>
          }
          @if (active()) {
            <span class="plane absolute" aria-hidden="true">✈️</span>
          }
        </div>
      }
      @default {
        <div class="absolute inset-0 grid place-items-center">
          <img src="/assets/ui/indicators/lock.png" alt="" class="lock h-[62%]" [class.lock--open]="count() >= 5" />
          @for (k of keys(); track $index; let i = $index; let last = $last) {
            <img src="/assets/rewards/collectibles/golden-key.png" alt="" class="key absolute h-[34%]" [class.key--new]="last && active()"
              [style.left.%]="50 + 38 * cos(i)" [style.top.%]="46 + 34 * sin(i)" />
          }
        </div>
      }
    }
  `,
  styles: `
    .pasture {
      background: linear-gradient(#bfe6ff 0 34%, #8fd26b 34%);
    }
    .cow {
      translate: -50% 0;
    }
    .cow--new {
      animation: walk-in 1.1s ease-out both;
    }
    @keyframes walk-in {
      from {
        transform: translateX(160%);
        opacity: 0;
      }
      60% {
        transform: translateX(-8%) rotate(-3deg);
        opacity: 1;
      }
      80% {
        transform: rotate(3deg);
      }
    }
    .stamp {
      translate: -50% -50%;
      rotate: var(--r);
      padding: 0.15em 0.5em;
      border: 0.18em solid var(--c);
      border-radius: 0.5em;
      color: var(--c);
      font-weight: 900;
      font-size: 0.8em;
      letter-spacing: 0.06em;
      background: rgb(255 255 255 / 0.65);
      mix-blend-mode: multiply;
    }
    .stamp--new {
      animation: thump 0.55s cubic-bezier(0.2, 1.6, 0.4, 1) both;
    }
    @keyframes thump {
      from {
        transform: scale(2.4);
        opacity: 0;
      }
    }
    .plane {
      top: 4%;
      font-size: 1.6em;
      animation: fly 2.2s linear infinite;
    }
    @keyframes fly {
      from {
        left: -10%;
      }
      to {
        left: 100%;
      }
    }
    .key {
      translate: -50% -50%;
    }
    .key--new {
      animation: key-in 0.8s cubic-bezier(0.2, 1.4, 0.4, 1) both;
    }
    @keyframes key-in {
      from {
        transform: scale(0.2) rotate(-180deg);
        opacity: 0;
      }
    }
    .lock--open {
      animation: unlock 0.8s ease-out both;
      filter: drop-shadow(0 0 0.6em #ffe27a);
    }
    @keyframes unlock {
      50% {
        transform: scale(1.15) rotate(-8deg);
      }
    }
    :host(.active) .lock:not(.lock--open) {
      animation: wiggle 1.2s ease-in-out infinite;
    }
    @keyframes wiggle {
      25% {
        transform: rotate(-5deg);
      }
      75% {
        transform: rotate(5deg);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .cow--new,
      .stamp--new,
      .plane,
      .key--new,
      .lock {
        animation: none !important;
      }
    }
  `,
})
export class DreamSceneComponent {
  readonly type = input.required<DreamSceneType>();
  /** Items earned so far (0–5). */
  readonly count = input(0);
  readonly active = input(false);
  private readonly n = computed(() => Math.max(0, Math.min(5, this.count())));
  protected readonly cows = computed(() => COWS.slice(0, this.n()));
  protected readonly stamps = computed(() => STAMPS.slice(0, this.n()));
  protected readonly keys = computed(() => Array.from({ length: this.n() }));
  protected readonly label = computed(() => {
    const n = this.n();
    if (this.type() === 'cattle-collector') return `Pasture with ${n} cow${n === 1 ? '' : 's'}`;
    if (this.type() === 'passport-collector') return `Passport with ${n} stamp${n === 1 ? '' : 's'}`;
    return `${n} golden key${n === 1 ? '' : 's'} around the lock`;
  });
  protected cos(i: number): number {
    return Math.cos((i / 5) * 2 * Math.PI - Math.PI / 2);
  }
  protected sin(i: number): number {
    return Math.sin((i / 5) * 2 * Math.PI - Math.PI / 2);
  }
}
