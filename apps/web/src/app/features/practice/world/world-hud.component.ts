import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { assetById } from '@bla/adventure-config';
import { AdventureStore } from '../../../stores/adventure.store';
import { RewardStore } from '../../../stores/reward.store';
import { AudioStore } from '../../../stores/audio.store';
import { MotionPreference } from '../../../core/services/motion-preference';

@Component({
  selector: 'bla-world-hud',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, DecimalPipe],
  host: { class: 'pointer-events-none absolute inset-0 block' },
  template: `
    <!-- Top left: title plaque + progress -->
    <header class="pointer-events-auto absolute left-3 top-3 flex items-start gap-3 sm:left-5 sm:top-4">
      <a routerLink="/" class="shrink-0" aria-label="Back to home">
        <img src="/assets/ui/icons/home.png" alt="" class="h-11 w-11 drop-shadow" />
      </a>
      <div class="wood-plank px-6 pb-3 pt-2">
        <h1 class="font-display text-outline text-xl leading-none text-parchment-50 sm:text-2xl">My Bucket List Adventure</h1>
        <div class="mt-1.5 flex items-center gap-2">
          <div class="h-2.5 w-36 overflow-hidden rounded-full bg-wood-900/70 ring-1 ring-gold-300/40" role="progressbar" aria-label="Dreams completed" [attr.aria-valuenow]="store.completedDreams()" aria-valuemin="0" [attr.aria-valuemax]="store.dreams.length">
            <div class="h-full rounded-full bg-gradient-to-r from-leaf-500 to-gold-300 transition-[width] duration-700" [style.width.%]="(store.completedDreams() / store.dreams.length) * 100"></div>
          </div>
          <span class="font-display text-sm text-gold-300">{{ store.completedDreams() }}/{{ store.dreams.length }} dreams</span>
        </div>
      </div>
    </header>

    <!-- Top right: counters + settings -->
    <div class="pointer-events-auto absolute right-3 top-3 flex items-center gap-2 sm:right-5 sm:top-4">
      @if (!live()) {
      <span class="counter"><img src="/assets/rewards/star.png" alt="" /> <span class="sr-only">Experience points</span>{{ rewards.xp() | number }} XP</span>
      <span class="counter"><img src="/assets/rewards/coin.png" alt="" /> <span class="sr-only">Coins</span>{{ rewards.coins() }}</span>
      <button type="button" class="counter" (click)="inventoryOpen.set(!inventoryOpen())" [attr.aria-expanded]="inventoryOpen()" aria-controls="inventory">
        <img src="/assets/rewards/collectibles/treasure-chest.png?v=3" alt="" /> {{ rewards.inventory().length }}<span class="sr-only"> collectibles — open inventory</span>
      </button>
      }
      <button type="button" class="round-btn" (click)="audio.toggleMute()" [attr.aria-pressed]="audio.muted()" [attr.aria-label]="audio.muted() ? 'Unmute sound' : 'Mute sound'">
        <svg viewBox="0 0 24 24" class="h-5 w-5" fill="currentColor" aria-hidden="true">
          <path d="M3 10v4h4l5 4V6L7 10H3z" />
          @if (audio.muted()) {
            <path d="M16 9l5 6m0-6l-5 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
          } @else {
            <path d="M16 8.5a5 5 0 010 7M18.5 6a8.5 8.5 0 010 12" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" />
          }
        </svg>
      </button>
      <button type="button" class="relative" (click)="settingsOpen.set(!settingsOpen())" [attr.aria-expanded]="settingsOpen()" aria-label="Settings">
        <img src="/assets/ui/icons/settings.png" alt="" class="h-10 w-10 drop-shadow" />
      </button>
      @if (settingsOpen()) {
        <div class="parchment absolute right-0 top-14 w-64 p-5 text-sm">
          <label class="flex items-center justify-between gap-3 font-bold">
            Reduce motion
            <input type="checkbox" class="h-5 w-5 accent-royal-500" [checked]="motion.reduced()" (change)="motion.toggle()" />
          </label>
          <button type="button" class="game-btn game-btn--gray mt-4 w-full !text-base" (click)="resetProgress()">Restart adventure</button>
        </div>
      }
    </div>

    <!-- Inventory drawer -->
    @if (inventoryOpen()) {
      <section id="inventory" class="parchment-framed pointer-events-auto absolute right-3 top-20 w-[min(92vw,26rem)] p-9" aria-label="Inventory">
        <h2 class="font-display text-2xl text-wood-700">Inventory</h2>
        <ul class="mt-3 grid grid-cols-4 gap-3">
          @for (c of collectibles(); track c.id) {
            <li class="flex flex-col items-center text-center">
              <img [src]="c.src" alt="" class="h-12 w-12 object-contain" [class.grayscale]="!c.owned" [class.opacity-40]="!c.owned" />
              <span class="mt-1 text-[11px] font-bold leading-tight">{{ c.owned ? c.title : '???' }}</span>
              <span class="sr-only">{{ c.owned ? 'collected' : 'not collected yet' }}</span>
            </li>
          }
        </ul>
      </section>
    }

    <!-- Bottom: checkpoint navigation (accessible alternative to the canvas) -->
    <nav class="pointer-events-auto absolute bottom-3 left-1/2 flex w-[min(96vw,64rem)] -translate-x-1/2 flex-col items-center gap-3 sm:bottom-5" aria-label="Adventure navigation">
      @if (store.notice(); as n) {
        <p class="parchment px-6 py-2 text-center text-sm font-bold" role="alert">{{ n }}</p>
      }

      @if (canEnter(); as cp) {
        <button type="button" class="game-btn game-btn--green min-w-72 animate-float-soft !text-2xl" (click)="enter.emit(cp.id)">
          Enter {{ cp.title }} <span aria-hidden="true">▶</span>
        </button>
      } @else if (store.next(); as n) {
        <button type="button" class="game-btn game-btn--yellow min-w-72 !text-2xl" [disabled]="store.traveling()" (click)="next.emit()">
          {{ store.traveling() ? 'Traveling…' : 'Next: ' + n.title }} <span aria-hidden="true">▶</span>
        </button>
      }

      <ol class="flex flex-wrap items-center justify-center gap-1.5 rounded-full bg-wood-900/55 px-3 py-2 backdrop-blur-sm">
        @for (cp of store.checkpoints; track cp.id) {
          @let st = store.statusOf(cp.id);
          <li>
            <button
              type="button"
              class="relative grid h-10 w-10 place-items-center rounded-full font-display text-lg text-white ring-2 transition hover:scale-110 disabled:cursor-not-allowed"
              [class]="st === 'completed' ? 'bg-leaf-500 ring-gold-300' : st === 'active' ? 'bg-royal-500 ring-gold-300 animate-glow-pulse' : 'bg-wood-700/80 ring-wood-900'"
              [disabled]="st === 'locked' || store.traveling()"
              [attr.aria-label]="cp.order + '. ' + cp.title + ' — ' + st"
              [attr.aria-current]="store.standingAt() === cp.id ? 'location' : null"
              (click)="goTo.emit(cp.id)"
            >
              {{ cp.isFinal ? '★' : cp.order }}
              @if (st === 'locked') {
                <img src="/assets/ui/indicators/lock.png" alt="" class="absolute -right-1 -top-1 h-4 w-4" />
              } @else if (st === 'completed') {
                <img src="/assets/ui/indicators/check.png" alt="" class="absolute -right-1 -top-1 h-4 w-4" />
              }
            </button>
          </li>
        }
      </ol>
      <p class="hidden rounded-full bg-wood-900/55 px-4 py-1 text-xs font-bold text-parchment-100 md:block">
        ← → walk · click the golden path · click a station · Enter to go in · N next checkpoint
      </p>
    </nav>
  `,
  styles: `
    .counter {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      padding: 0.3rem 0.8rem 0.3rem 0.35rem;
      border-radius: 9999px;
      background: rgb(36 16 71 / 0.78);
      color: #fff;
      font-family: var(--font-display);
      font-size: 1.05rem;
      box-shadow: inset 0 0 0 2px rgb(255 226 122 / 0.35);
    }
    .counter img {
      height: 1.6rem;
      width: 1.6rem;
      object-fit: contain;
    }
    .round-btn {
      display: grid;
      place-items: center;
      height: 2.5rem;
      width: 2.5rem;
      border-radius: 9999px;
      color: #fff;
      background: linear-gradient(#8a55e0, #5a2aa8);
      box-shadow: inset 0 -3px 0 rgb(0 0 0 / 0.25), 0 2px 4px rgb(0 0 0 / 0.3);
    }
  `,
})
export class WorldHudComponent {
  protected readonly store = inject(AdventureStore);
  protected readonly rewards = inject(RewardStore);
  protected readonly audio = inject(AudioStore);
  protected readonly motion = inject(MotionPreference);

  readonly live = input(false);
  readonly enter = output<string>();
  readonly next = output<void>();
  readonly goTo = output<string>();
  readonly restart = output<void>();

  protected readonly inventoryOpen = signal(false);
  protected readonly settingsOpen = signal(false);

  protected readonly canEnter = computed(() => {
    const cp = this.store.standing();
    return cp && !this.store.traveling() && this.store.statusOf(cp.id) !== 'locked' ? cp : null;
  });

  protected readonly collectibles = computed(() =>
    this.store.dreams.map((cp) => {
      const r = cp.rewards.find((x) => x.kind === 'collectible')!;
      return { id: r.id, title: r.title, src: assetById(r.assetId).path, owned: this.rewards.inventory().includes(r.id) };
    }),
  );

  protected resetProgress(): void {
    this.settingsOpen.set(false);
    this.restart.emit();
  }
}
