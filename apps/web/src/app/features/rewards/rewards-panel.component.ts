import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, output } from '@angular/core';
import { assetById, johnFace } from '@bla/adventure-config';
import type { CheckpointConfig } from '@bla/game-models';
import { type LeaderboardEntry, avatarUrl } from '@bla/contracts';
import { normalizeCheckpointScore } from '@bla/game-rules';
import { RewardStore } from '../../stores/reward.store';
import type { MiniGameResult } from '../mini-games/core/mini-game-engine';

/** Treasure chest opening + collectible, badge, stars and points for one checkpoint. */
@Component({
  selector: 'bla-rewards-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let lb = leaderboard();
    <section class="parchment-framed relative px-[6cqw] pb-[3cqw] pt-[2.6cqw] text-center" [class]="lb ? 'w-[min(94cqw,80rem)]' : 'w-[min(92cqw,60rem)]'" aria-labelledby="rw-title">
      <div class="relative mx-auto grid place-items-center" [class]="lb ? 'h-[9cqw] w-[9cqw]' : 'h-[13cqw] w-[13cqw]'">
        <!-- CSS light rays + glow + confetti: crisp at any size (the bitmap effects were ~70px) -->
        <span class="rays" aria-hidden="true"></span>
        <span class="glow" aria-hidden="true"></span>
        @for (c of confetti; track $index) {
          <span class="bit" aria-hidden="true" [style.left.%]="c.x" [style.background]="c.color" [style.animation-delay.ms]="c.delay" [style.--r]="c.r + 'deg'"></span>
        }
        <img src="/assets/rewards/collectibles/treasure-chest.png?v=3" alt="" class="chest relative h-full object-contain" />
      </div>
      <img [src]="johnLaugh()" alt="John celebrating" class="absolute left-[6%] top-[14%] h-[9cqw] w-[9cqw] -rotate-6 rounded-[1.4cqw] shadow-lg" />
      <!-- The ribbon covers the chest's base, which the art hides behind a ribbon too -->
      <h2 id="rw-title" class="ribbon font-display text-outline -mt-[1.6cqw] text-[3cqw] leading-none text-gold-300">Dream unlocked!</h2>
      <p class="mt-[0.4cqw] text-[1.4cqw] font-bold">{{ checkpoint().dream }}</p>

      <!-- Live: rewards on the left, ranking on the right, so everything fits the big screen. -->
      <div class="mt-[1cqw] grid items-center gap-[2cqw]" [class.grid-cols-2]="!!lb">
      <div>
      <div class="flex items-center justify-center gap-[0.5cqw]" [attr.aria-label]="stars() + ' of 3 stars'">
        @for (s of [1, 2, 3]; track s) {
          <img src="/assets/rewards/star.png" alt="" class="star h-[4cqw]" [class.star--off]="s > stars()" [style.animation-delay.ms]="300 + s * 180" />
        }
      </div>

      <ul class="mt-[1.2cqw] flex flex-wrap justify-center gap-[1.4cqw]">
        @for (r of items(); track r.id; let i = $index) {
          <li class="card flex w-[13cqw] flex-col items-center rounded-[1.2cqw] bg-parchment-50/90 p-[0.8cqw] shadow-md" [style.animation-delay.ms]="700 + i * 220">
            <img [src]="r.src" alt="" class="h-[6cqw] object-contain" />
            <span class="mt-[0.3cqw] font-display text-[1.3cqw] leading-tight text-royal-700">{{ r.title }}</span>
            <span class="text-[0.9cqw] font-bold uppercase tracking-wide text-wood-500">{{ r.kind === 'badge' ? 'Badge' : 'Collectible' }}</span>
          </li>
        }
      </ul>
      </div>

      @if (lb) {
        <div class="pr-[2cqw]">
        <ol class="grid gap-[0.4cqw] text-left" aria-label="Ranking">
          @for (e of lb.slice(0, 5); track e.participantId) {
            <li class="flex items-center gap-[0.8cqw] rounded-[0.8cqw] bg-royal-900/85 px-[1cqw] py-[0.3cqw] text-white">
              <span class="w-[2cqw] font-display text-[1.5cqw] text-gold-300">{{ e.rank }}</span>
              <img [src]="avatar(e.avatarId)" alt="" class="h-[2.6cqw]" />
              <span class="flex-1 truncate text-[1.3cqw] font-bold">{{ e.displayName }}</span>
              <span class="font-display text-[1.4cqw]">{{ e.score }}</span>
            </li>
          } @empty {
            <li class="text-center font-bold">No answers yet.</li>
          }
        </ol>
        <p class="mt-[0.6cqw] text-[1.1cqw] font-bold">Every player who took part receives these rewards on their phone.</p>
        </div>
      }
      </div>
      @if (!lb) {
      <p class="mt-[1.2cqw] text-[1.4cqw] font-extrabold">
        {{ correct() }}/{{ total() }} correct · <span class="text-gold-700">+{{ points() }} XP</span> · <img src="/assets/rewards/coin.png" alt="" class="inline h-[1.6cqw]" /> +{{ coins() }}
      </p>
      }
      <button type="button" class="game-btn game-btn--purple mt-[1.4cqw] !text-[1.7cqw]" (click)="continue.emit()">Continue adventure ▶</button>
    </section>
  `,
  styles: `
    .chest {
      animation: chest 0.9s cubic-bezier(0.2, 1.5, 0.4, 1) both;
    }
    @keyframes chest {
      0% {
        transform: scale(0.3) rotate(-8deg);
        opacity: 0;
      }
      60% {
        transform: scale(1.1) rotate(4deg);
      }
    }
    .rays {
      position: absolute;
      width: 230%;
      height: 230%;
      border-radius: 50%;
      background: repeating-conic-gradient(from 0deg, rgb(255 214 90 / 0.55) 0deg 9deg, transparent 9deg 24deg);
      mask: radial-gradient(circle, #000 18%, transparent 68%);
      animation: spin 14s linear infinite, fade 0.6s 0.3s both;
    }
    .glow {
      position: absolute;
      width: 150%;
      height: 150%;
      border-radius: 50%;
      background: radial-gradient(circle, rgb(255 236 150 / 0.95) 0%, rgb(255 200 60 / 0.45) 35%, transparent 68%);
      animation: fade 0.6s 0.2s both;
    }
    .bit {
      position: absolute;
      top: -10%;
      width: 0.7cqw;
      height: 1.2cqw;
      border-radius: 0.15cqw;
      opacity: 0;
      animation: confetti 1.8s ease-in both;
    }
    @keyframes confetti {
      0% {
        transform: translateY(0) rotate(0);
        opacity: 1;
      }
      100% {
        transform: translateY(14cqw) rotate(var(--r));
        opacity: 0;
      }
    }
    @keyframes spin {
      to {
        transform: rotate(360deg);
      }
    }
    @keyframes fade {
      from {
        opacity: 0;
      }
    }
    @keyframes fall {
      from {
        transform: translateY(-30%);
        opacity: 0;
      }
    }
    .star {
      animation: star-in 0.45s cubic-bezier(0.2, 1.6, 0.4, 1) both;
    }
    .star--off {
      filter: grayscale(1) brightness(0.7);
      opacity: 0.45;
    }
    @keyframes star-in {
      from {
        transform: scale(0);
      }
    }
    .card {
      animation: card-in 0.5s cubic-bezier(0.2, 1.3, 0.4, 1) both;
    }
    @keyframes card-in {
      from {
        transform: translateY(20px) scale(0.8);
        opacity: 0;
      }
    }
  `,
})
export class RewardsPanelComponent implements OnInit {
  readonly checkpoint = input.required<CheckpointConfig>();
  readonly results = input.required<MiniGameResult[]>();
  /** Live mode: show the server ranking instead of local XP. */
  readonly leaderboard = input<LeaderboardEntry[] | null>(null);
  readonly continue = output<void>();
  protected readonly avatar = avatarUrl;
  private readonly rewards = inject(RewardStore);
  protected readonly confetti = Array.from({ length: 14 }, (_, i) => ({
    x: 5 + ((i * 37) % 90),
    color: ['#ff5d8f', '#ffcf2e', '#4ab4ff', '#7fdc4a', '#a77cf0'][i % 5],
    delay: 350 + ((i * 131) % 700),
    r: ((i * 97) % 540) - 270,
  }));

  protected readonly correct = computed(() => this.results().reduce((a, r) => a + r.correct, 0));
  protected readonly total = computed(() => this.results().reduce((a, r) => a + r.total, 0));
  /** Normalized so every checkpoint is worth the same budget regardless of its question count. */
  protected readonly points = computed(() => normalizeCheckpointScore(this.results().reduce((a, r) => a + r.points, 0), this.total()));
  protected readonly coins = computed(() => Math.round(this.points() / 100));
  protected readonly stars = computed(() => {
    const ratio = this.total() ? this.correct() / this.total() : 0;
    return ratio >= 0.9 ? 3 : ratio >= 0.6 ? 2 : 1;
  });
  protected readonly johnLaugh = computed(() => johnFace('laugh', this.checkpoint().characterOutfit));
  protected readonly items = computed(() => this.checkpoint().rewards.map((r) => ({ ...r, src: assetById(r.assetId).path })));

  ngOnInit(): void {
    if (this.leaderboard()) return; // live: the server awards points and rewards
    this.rewards.addPoints(this.points());
    this.rewards.grant(this.checkpoint().rewards, this.stars());
  }
}
