import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BUCKET_LIST_WORLD } from '@bla/adventure-config';

@Component({
  selector: 'bla-home-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <main class="relative min-h-dvh overflow-hidden">
      <img src="/assets/worlds/bucket-list/maps/overview.webp" alt="" class="absolute inset-0 h-full w-full object-cover" fetchpriority="high" />
      <div class="absolute inset-0 bg-gradient-to-b from-royal-900/20 via-transparent to-royal-900/70"></div>

      <div class="relative mx-auto flex min-h-dvh max-w-5xl flex-col items-center justify-center gap-8 px-4 py-10 text-center">
        <img src="/assets/characters/john/portraits/duo.png" alt="John, in his formal and cowboy outfits" class="-mb-16 h-56 drop-shadow-2xl sm:h-72" />
        <div class="wood-panel relative px-10 pb-8 pt-6 sm:px-16">
          <img src="/assets/clues/compass.png" alt="" class="mx-auto -mt-14 h-20 animate-float-soft drop-shadow-lg" />
          <h1 class="font-display text-outline text-5xl leading-none text-gold-300 sm:text-7xl">My Bucket List<br />Adventure</h1>
          <p class="mx-auto mt-3 max-w-md text-lg font-bold text-parchment-100">{{ world.description }}</p>
        </div>

        <nav class="flex flex-wrap items-center justify-center gap-4" aria-label="Start">
          <a routerLink="/practice" class="game-btn game-btn--yellow min-w-64 !text-2xl">Start adventure ▶</a>
          <a routerLink="/host" class="game-btn game-btn--purple min-w-52">Host a session</a>
          <a routerLink="/join" class="game-btn game-btn--green min-w-52">Join with a PIN</a>
        </nav>

        <ol class="parchment grid w-full max-w-3xl grid-cols-2 gap-x-6 gap-y-1.5 px-10 py-7 text-left sm:grid-cols-4" aria-label="The seven dreams">
          @for (cp of world.checkpoints; track cp.id) {
            <li class="flex items-center gap-2 font-bold">
              <span class="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-royal-500 font-display text-sm text-white">{{ cp.isFinal ? '★' : cp.order }}</span>
              <span class="leading-tight">{{ cp.title }}</span>
            </li>
          }
        </ol>
      </div>
    </main>
  `,
})
export class HomePage {
  protected readonly world = BUCKET_LIST_WORLD;
}
