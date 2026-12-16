import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { GAME_IDEAS, type FeedbackInput } from '@bla/contracts';

const IDEA_ICONS: Record<string, string> = {
  'Travel quiz': '✈️',
  'Job interview practice': '💼',
  'Movie & series trivia': '🎬',
  'Sports challenge': '⚽',
  'Escape room': '🔐',
  'Music & lyrics': '🎤',
  'Food & cooking': '🍳',
  'Science lab': '🔬',
};
const STAR_LABELS = ['', 'Not for me', 'It was OK', 'Good', 'Great!', 'Loved it!'];

/** Phone, end of the game: rate the experience (1–5 stars) and recommend more games. */
@Component({
  selector: 'bla-rating-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (sent()) {
      <section class="parchment-framed px-6 py-6 text-center text-ink" role="status">
        <p class="text-4xl" aria-hidden="true">🙌</p>
        <p class="mt-2 font-display text-2xl text-royal-700">Thanks for your feedback!</p>
        <p class="text-sm font-bold text-wood-700">It helps create the next games.</p>
      </section>
    } @else {
      <form class="parchment-framed px-5 py-5 text-left text-ink" (submit)="$event.preventDefault(); send()" aria-labelledby="rate-title">
        <h2 id="rate-title" class="text-center font-display text-2xl text-royal-700">How was the experience?</h2>
        <div class="mt-2 flex justify-center gap-1" role="radiogroup" aria-label="Rating">
          @for (n of [1, 2, 3, 4, 5]; track n) {
            <button type="button" role="radio" class="star" [class.star--on]="n <= rating()" [attr.aria-checked]="rating() === n" [attr.aria-label]="n + ' star' + (n === 1 ? '' : 's')" (click)="rating.set(n)">★</button>
          }
        </div>
        <p class="h-5 text-center text-sm font-extrabold text-wood-700" aria-live="polite">{{ starLabel() }}</p>

        <h3 class="mt-3 font-display text-lg text-royal-700">What games would you like next?</h3>
        <div class="mt-1 flex flex-wrap gap-2" role="group" aria-label="Game ideas">
          @for (idea of ideas; track idea) {
            <button type="button" class="idea" [class.idea--on]="picked().includes(idea)" [attr.aria-pressed]="picked().includes(idea)" (click)="toggle(idea)">
              <span aria-hidden="true">{{ icons[idea] }}</span> {{ idea }}
            </button>
          }
        </div>

        <label class="mt-3 block font-display text-lg text-royal-700" for="rate-comment">Any other idea or comment?</label>
        <textarea id="rate-comment" rows="2" maxlength="280" class="mt-1 w-full rounded-2xl border-2 border-wood-700/30 bg-white/80 px-3 py-2 font-bold" placeholder="Optional" [value]="comment()" (input)="comment.set($any($event.target).value)"></textarea>

        <button type="submit" class="game-btn game-btn--green mt-3 w-full" [disabled]="!rating() || sending()">Send feedback</button>
        @if (failed()) {
          <p class="mt-2 text-center text-sm font-bold text-berry-500" role="alert">Couldn't send it. Please try again.</p>
        }
      </form>
    }
  `,
  styles: `
    .star {
      font-size: 2.6rem;
      line-height: 1;
      color: #d8c9a8;
      text-shadow: 0 2px 0 rgb(0 0 0 / 0.15);
      transition: transform 0.12s;
    }
    .star--on {
      color: #f7b928;
    }
    .star:active {
      transform: scale(1.2);
    }
    .idea {
      padding: 0.35rem 0.8rem;
      border-radius: 9999px;
      font-weight: 800;
      font-size: 0.85rem;
      background: #fff;
      box-shadow: inset 0 0 0 2px #c9a46a;
    }
    .idea--on {
      color: #fff;
      background: #6d3bc4;
      box-shadow: inset 0 0 0 2px #4d2392;
    }
  `,
})
export class RatingFormComponent {
  /** Already rated (e.g. after a reload). */
  readonly done = input(false);
  readonly submitted = output<FeedbackInput>();
  /** Parent reports the result of sending. */
  readonly sending = signal(false);
  readonly failed = signal(false);
  protected readonly ideas = GAME_IDEAS;
  protected readonly icons = IDEA_ICONS;
  protected readonly rating = signal(0);
  protected readonly picked = signal<string[]>([]);
  protected readonly comment = signal('');
  private readonly justSent = signal(false);
  protected readonly sent = computed(() => this.done() || this.justSent());
  protected readonly starLabel = computed(() => STAR_LABELS[this.rating()]);

  protected toggle(idea: string): void {
    this.picked.update((p) => (p.includes(idea) ? p.filter((i) => i !== idea) : [...p, idea]));
  }

  protected send(): void {
    if (!this.rating()) return;
    this.submitted.emit({ rating: this.rating(), ideas: this.picked(), comment: this.comment().trim() || undefined });
  }

  /** Called by the parent once the server accepted it. */
  markSent(ok: boolean): void {
    this.sending.set(false);
    this.failed.set(!ok);
    if (ok) this.justSent.set(true);
  }
}
