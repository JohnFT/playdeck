import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { avatarUrl } from '@bla/contracts';
import { LiveSocket } from '../../core/websocket/live-socket.service';
import { HostSessionStore } from '../live/host-session.store';

/** Host-only page: every rating, game idea and comment from the audience (stays available after the game). */
@Component({
  selector: 'bla-host-feedback-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  providers: [LiveSocket, HostSessionStore],
  template: `
    <main class="relative min-h-dvh bg-royal-900 px-4 py-8 text-white">
      <img src="/assets/worlds/bucket-list/maps/panorama-path.webp" alt="" class="pointer-events-none fixed inset-0 h-full w-full object-cover opacity-25" />
      <div class="relative mx-auto max-w-4xl">
        <header class="flex flex-wrap items-center justify-between gap-3">
          <h1 class="font-display text-outline text-4xl text-gold-300">Audience feedback</h1>
          <div class="flex gap-2">
            <button type="button" class="game-btn game-btn--purple" (click)="host.openFeedback()">⭐ Ask phones again</button>
            <a class="game-btn game-btn--yellow" [routerLink]="['/host', sessionId(), 'adventure']">Back to the game</a>
          </div>
        </header>
        @if (host.error(); as e) {
          <p class="mt-4 rounded-2xl bg-berry-500 px-4 py-2 font-bold" role="alert">{{ e }}</p>
        }
        @if (host.feedback(); as fb) {
          <section class="mt-5 grid gap-4 rounded-3xl bg-royal-900/85 p-5 ring-2 ring-gold-500/70 sm:grid-cols-[auto_1fr]" aria-label="Summary">
            <div class="text-center sm:pr-6">
              <p class="font-display text-6xl leading-none">{{ fb.count ? fb.average.toFixed(1) : '–' }}</p>
              <p class="text-2xl text-gold-300" aria-hidden="true">{{ stars(round(fb.average)) }}</p>
              <p class="font-bold text-parchment-100">{{ fb.count }} vote{{ fb.count === 1 ? '' : 's' }}</p>
            </div>
            <div>
              <h2 class="font-display text-xl text-gold-300">Next games they want</h2>
              <ul class="mt-2 grid gap-2">
                @for (i of ideas(); track i.name) {
                  <li class="flex items-center gap-3 font-bold">
                    <span class="w-52 truncate">{{ i.name }}</span>
                    <span class="h-3 rounded-full bg-gold-500" [style.width.%]="i.share * 50 + 2"></span>
                    <span class="text-gold-300">{{ i.votes }}</span>
                  </li>
                } @empty {
                  <li class="font-bold text-parchment-100">No game ideas yet.</li>
                }
              </ul>
            </div>
          </section>
        }
        <h2 class="mt-6 font-display text-2xl text-gold-300">Every answer ({{ entries().length }})</h2>
        <ul class="mt-2 grid gap-3 sm:grid-cols-2">
          @for (e of entries(); track $index) {
            <li class="parchment-framed flex gap-3 px-5 py-4 text-ink">
              <img [src]="avatar(e.avatarId)" alt="" class="h-12 w-12 shrink-0" />
              <div class="min-w-0">
                <p class="font-display text-lg text-royal-700">{{ e.displayName }} <span class="text-gold-700" [attr.aria-label]="e.rating + ' stars'">{{ stars(e.rating) }}</span></p>
                @if (e.ideas.length) {
                  <p class="text-sm font-bold text-wood-700">Wants: {{ e.ideas.join(' · ') }}</p>
                }
                @if (e.comment) {
                  <p class="mt-1 font-bold">“{{ e.comment }}”</p>
                }
              </div>
            </li>
          } @empty {
            <li class="rounded-2xl bg-white/10 px-4 py-3 font-bold">No answers yet. Press “Ask phones again” and players will see the rating form.</li>
          }
        </ul>
      </div>
    </main>
  `,
})
export class HostFeedbackPage {
  readonly sessionId = input.required<string>();
  protected readonly host = inject(HostSessionStore);
  protected readonly avatar = avatarUrl;
  protected readonly entries = computed(() => this.host.feedback()?.entries ?? []);

  constructor() {
    effect(() => this.host.attach(this.sessionId()));
  }

  protected readonly ideas = computed(() => {
    const fb = this.host.feedback();
    if (!fb) return [];
    const max = Math.max(1, ...Object.values(fb.ideas));
    return Object.entries(fb.ideas)
      .sort((a, b) => b[1] - a[1])
      .map(([name, votes]) => ({ name, votes, share: votes / max }));
  });
  protected readonly round = Math.round;

  protected stars(n: number): string {
    return '★'.repeat(n) + '☆'.repeat(5 - n);
  }
}
