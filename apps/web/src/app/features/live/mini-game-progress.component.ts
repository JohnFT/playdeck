import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { MiniGameType } from '@bla/game-models';

const HOUSE_STAGES = ['Foundations', 'Walls', 'Roof', 'Windows', 'Doors', 'Swimming pool', 'Garden'];
const COUNTRIES = [
  { name: 'France', color: '#1f6fc4' },
  { name: 'Italy', color: '#2a8a1f' },
  { name: 'Spain', color: '#d43c4a' },
  { name: 'United Kingdom', color: '#3b1d6e' },
];
const FARM_UPGRADES = [
  { src: '/assets/checkpoints/cattle-farm/props/fence.png', label: 'Fence' },
  { src: '/assets/checkpoints/cattle-farm/props/hay.png', label: 'Hay' },
  { src: '/assets/checkpoints/cattle-farm/props/barrel.png', label: 'Water' },
  { src: '/assets/checkpoints/cattle-farm/props/milk-can.png', label: 'Milk' },
  { src: '/assets/checkpoints/cattle-farm/props/saddle.png', label: 'Saddle' },
  { src: '/assets/checkpoints/cattle-farm/props/barn.png', label: 'Barn' },
];
const INSTRUMENTS = ['Kick', 'Snare', 'Hi-hat', 'Guitar', 'Bass'];

/**
 * Themed progress for each checkpoint's mini-game, drawn from approved art.
 * `done` of `steps` — on a phone it's the player's correct answers, on the big screen the group's.
 */
@Component({
  selector: 'bla-mini-game-progress',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @switch (type()) {
      @case ('sentence-builder') {
        <div class="flex flex-wrap items-center justify-center gap-1.5" [attr.aria-label]="done() + ' of ' + steps() + ' golden keys unlocked'">
          @for (i of slots(); track i) {
            <img [src]="i < done() ? '/assets/ui/indicators/check.png' : '/assets/ui/indicators/lock.png'" alt="" class="h-9 w-9" [class.pop]="i === done() - 1" />
          }
        </div>
      }
      @case ('dialogue') {
        <div class="flex items-center gap-3" [attr.aria-label]="'Interview success ' + pct() + '%'">
          <img src="/assets/characters/recruiter.png" alt="" class="h-12 w-12 rounded-full object-cover object-top ring-2 ring-white" />
          <div class="flex-1">
            <p class="text-xs font-extrabold uppercase tracking-wide">Interview success</p>
            <div class="mt-1 h-4 overflow-hidden rounded-full bg-black/25 ring-2 ring-white/40">
              <div class="h-full rounded-full bg-gradient-to-r from-berry-500 via-gold-500 to-leaf-500 transition-[width] duration-700" [style.width.%]="pct()"></div>
            </div>
          </div>
          <span class="font-display text-2xl">{{ pct() }}%</span>
        </div>
      }
      @case ('grammar-golf') {
        <div class="flex items-center gap-3" [attr.aria-label]="done() + ' holes in one'">
          <img src="/assets/checkpoints/golf-club/props/golf-ball.png" alt="" class="h-12" />
          <div class="flex flex-1 flex-wrap gap-1">
            @for (i of slots(); track i) {
              <img src="/assets/clues/flag.png" alt="" class="h-8 transition" [class.grayscale]="i >= done()" [class.opacity-35]="i >= done()" [class.pop]="i === done() - 1" />
            }
          </div>
          <span class="font-display text-xl">{{ done() }} hole{{ done() === 1 ? '' : 's' }} in one</span>
        </div>
      }
      @case ('rhythm') {
        <div class="flex items-center gap-3" [attr.aria-label]="done() + ' instruments playing'">
          <img src="/assets/checkpoints/music-studio/station.png" alt="" class="h-12" />
          <div class="flex flex-1 items-end gap-1.5">
            @for (i of slots(); track i) {
              <div class="flex flex-col items-center gap-0.5">
                <span class="eq w-5 rounded-t" [class.eq--on]="i < done()" [style.animation-delay.ms]="i * 110"></span>
                <span class="text-[9px] font-bold">{{ instruments[i % instruments.length] }}</span>
              </div>
            }
          </div>
        </div>
      }
      @case ('house-builder') {
        <div class="flex items-center gap-3" [attr.aria-label]="'House: ' + houseStage()">
          <div class="relative h-16 w-24 shrink-0">
            <img src="/assets/checkpoints/summer-house/station.png" alt="" class="absolute inset-0 h-full w-full object-contain opacity-20 grayscale" />
            <img src="/assets/checkpoints/summer-house/station.png" alt="" class="house absolute inset-0 h-full w-full object-contain" [style.clip-path]="'inset(' + (100 - pct()) + '% 0 0 0)'" />
          </div>
          <div>
            <p class="text-xs font-extrabold uppercase tracking-wide">Your dream house</p>
            <p class="font-display text-xl">{{ houseStage() }}</p>
          </div>
        </div>
      }
      @case ('cattle-collector') {
        <div class="flex items-center gap-3" [attr.aria-label]="herd() + ' of 200 head of cattle'">
          @for (k of [herd()]; track k) {
            <img src="/assets/checkpoints/cattle-farm/props/cow.png" alt="" class="h-14" [class.walk-in]="k > 0" />
          }
          <div class="flex-1">
            <p class="font-display text-2xl leading-none">{{ herd() }}<span class="text-base"> / 200 head</span></p>
            <div class="mt-1 flex gap-1">
              @for (u of upgrades; track u.label; let i = $index) {
                <img [src]="u.src" [alt]="u.label" class="h-7 transition" [class.grayscale]="!upgradeOn(i)" [class.opacity-30]="!upgradeOn(i)" />
              }
            </div>
          </div>
        </div>
      }
      @case ('passport-collector') {
        <div class="flex items-center gap-3" [attr.aria-label]="done() + ' passport stamps'">
          <img src="/assets/checkpoints/european-adventure/props/passport-book.png" alt="" class="h-14" />
          <div class="flex flex-1 flex-wrap gap-1.5">
            @for (c of countries; track c.name; let i = $index) {
              <span class="stamp" [class.stamp--on]="stampOn(i)" [style.--c]="c.color">{{ c.name }}</span>
            }
          </div>
        </div>
      }
    }
  `,
  styles: `
    .pop {
      animation: pop 0.5s cubic-bezier(0.2, 1.6, 0.4, 1);
    }
    /* A new cow trots in each time the herd grows. */
    .walk-in {
      animation: walk-in 0.7s cubic-bezier(0.2, 1.2, 0.4, 1);
    }
    @keyframes walk-in {
      from {
        transform: translateX(-40%) rotate(-4deg);
        opacity: 0.3;
      }
    }
    @keyframes pop {
      from {
        transform: scale(0.2);
      }
    }
    .eq {
      height: 0.5rem;
      background: rgb(255 255 255 / 0.25);
      transition: height 0.4s;
    }
    .eq--on {
      height: 2.2rem;
      background: linear-gradient(#ffe27a, #d43c4a);
      animation: bounce 0.6s ease-in-out infinite alternate;
    }
    @keyframes bounce {
      to {
        height: 1rem;
      }
    }
    .house {
      transition: clip-path 0.8s cubic-bezier(0.2, 0.8, 0.2, 1);
    }
    .stamp {
      padding: 0.15rem 0.55rem;
      border: 2px dashed rgb(255 255 255 / 0.35);
      border-radius: 0.6rem;
      font-family: var(--font-display);
      font-size: 0.8rem;
      color: rgb(255 255 255 / 0.4);
    }
    .stamp--on {
      border: 3px double var(--c);
      background: #fff8e6;
      color: var(--c);
      transform: rotate(-6deg);
      animation: stamp 0.35s cubic-bezier(0.2, 1.6, 0.4, 1);
    }
    @keyframes stamp {
      from {
        transform: scale(2) rotate(-20deg);
        opacity: 0;
      }
    }
  `,
})
export class MiniGameProgressComponent {
  readonly type = input.required<MiniGameType>();
  readonly done = input.required<number>();
  readonly steps = input.required<number>();

  protected readonly instruments = INSTRUMENTS;
  protected readonly countries = COUNTRIES;
  protected readonly upgrades = FARM_UPGRADES;
  protected readonly slots = computed(() => Array.from({ length: Math.max(1, this.steps()) }, (_, i) => i));
  protected readonly ratio = computed(() => Math.min(1, this.done() / Math.max(1, this.steps())));
  protected readonly pct = computed(() => Math.round(this.ratio() * 100));
  protected readonly herd = computed(() => Math.round(this.ratio() * 200));
  protected readonly houseStage = computed(() => {
    const n = Math.round(this.ratio() * HOUSE_STAGES.length);
    return n === 0 ? 'Empty plot in Melgar' : n >= HOUSE_STAGES.length ? 'Finished!' : `${HOUSE_STAGES[n - 1]} done`;
  });

  protected upgradeOn(i: number): boolean {
    return this.ratio() >= (i + 1) / this.upgrades.length - 0.001;
  }
  protected stampOn(i: number): boolean {
    return this.ratio() >= (i + 1) / this.countries.length - 0.001;
  }
}
