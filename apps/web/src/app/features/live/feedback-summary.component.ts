import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { FeedbackSummary } from '@bla/contracts';

/** Big screen, end of the game: live audience rating and the most requested next games. */
@Component({
  selector: 'bla-feedback-summary',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="rounded-[1cqw] bg-royal-900/85 px-[1.4cqw] py-[1cqw] text-left text-white ring-2 ring-gold-500/70" aria-labelledby="fb-title">
      <h3 id="fb-title" class="font-display text-[1.5cqw] text-gold-300">Audience rating</h3>
      @if (f(); as fb) {
        @if (fb.count) {
          <p class="flex items-baseline gap-[0.6cqw]">
            <span class="font-display text-[2.6cqw] leading-none">{{ fb.average.toFixed(1) }}</span>
            <span class="text-[1.6cqw] text-gold-300" [attr.aria-label]="fb.average + ' out of 5 stars'">{{ stars(fb.average) }}</span>
            <span class="text-[1cqw] font-bold text-parchment-100">{{ fb.count }} vote{{ fb.count === 1 ? '' : 's' }}</span>
          </p>
          @if (topIdeas().length) {
            <h4 class="mt-[0.6cqw] text-[1cqw] font-extrabold uppercase tracking-wide text-parchment-100">Next games they want</h4>
            <ul class="mt-[0.2cqw] grid gap-[0.3cqw]">
              @for (i of topIdeas(); track i.name) {
                <li class="flex items-center gap-[0.6cqw] text-[1.05cqw] font-bold">
                  <span class="w-[11cqw] truncate">{{ i.name }}</span>
                  <span class="h-[0.8cqw] rounded-full bg-gold-500" [style.width.cqw]="i.share * 8 + 0.4"></span>
                  <span class="text-gold-300">{{ i.votes }}</span>
                </li>
              }
            </ul>
          }
          @if (fb.comments.length) {
            <ul class="mt-[0.6cqw] grid max-h-[9cqw] gap-[0.3cqw] overflow-y-auto pr-[0.4cqw]" aria-label="Comments">
              @for (c of fb.comments; track $index) {
                <li class="rounded-[0.6cqw] bg-white/10 px-[0.6cqw] py-[0.3cqw] text-[0.95cqw]"><b class="text-gold-300">{{ c.displayName }}:</b> {{ c.text }}</li>
              }
            </ul>
          }
        } @else {
          <p class="text-[1.1cqw] font-bold text-parchment-100">Players can rate the experience on their phones now ⭐</p>
        }
      } @else {
        <p class="text-[1.1cqw] font-bold text-parchment-100">Players can rate the experience on their phones now ⭐</p>
      }
    </section>
  `,
})
export class FeedbackSummaryComponent {
  readonly f = input<FeedbackSummary | null>(null);
  protected readonly topIdeas = computed(() => {
    const fb = this.f();
    if (!fb) return [];
    const max = Math.max(1, ...Object.values(fb.ideas));
    return Object.entries(fb.ideas)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([name, votes]) => ({ name, votes, share: votes / max }));
  });
  protected stars(avg: number): string {
    const full = Math.round(avg);
    return '★'.repeat(full) + '☆'.repeat(5 - full);
  }
}
