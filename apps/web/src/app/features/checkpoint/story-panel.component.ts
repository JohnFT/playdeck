import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { johnFace } from '@bla/adventure-config';
import { CheckpointStore } from '../../stores/checkpoint.store';

const TOPIC_LABEL: Record<string, string> = {
  'present-perfect': 'Present Perfect',
  'present-perfect-continuous': 'Present Perfect Continuous',
  'past-participles': 'Past participles',
  'be-going-to': 'Be going to',
};
const label = (t: string) => TOPIC_LABEL[t] ?? t.charAt(0).toUpperCase() + t.slice(1);

/**
 * Speaking hints for the presenter: four stages (Dream, Motivation, Progress, Future).
 * Shows keywords progressively — never the full speech. Presenter notes are private to the host screen.
 */
@Component({
  selector: 'bla-story-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.stage(); as stage) {
      <section class="parchment flex flex-col px-[2.8cqw] pb-[2cqw] pt-[2cqw]" aria-label="Speaking hints">
        <div class="flex items-center gap-[0.4cqw]">
          <img [src]="presenterFace()" alt="John" class="h-[3.6cqw] w-[3.6cqw] shrink-0 rounded-[0.8cqw] shadow" />
        <div class="flex flex-1 items-center gap-[0.4cqw]" role="tablist" aria-label="Story stages">
          @for (s of store.stages(); track s.id; let i = $index) {
            <button
              type="button"
              role="tab"
              class="flex-1 rounded-full px-[0.5cqw] py-[0.25cqw] text-[0.95cqw] font-extrabold transition"
              [class]="i === store.stageIndex() ? 'bg-royal-500 text-white' : 'bg-wood-500/15 text-wood-700 hover:bg-wood-500/30'"
              [attr.aria-selected]="i === store.stageIndex()"
              (click)="store.goToStage(i)"
            >
              {{ s.title }}
            </button>
          }
        </div>
        </div>

        @if (stage.type === 'dream') {
          <p class="mt-[0.8cqw] font-display text-[1.45cqw] leading-tight text-royal-700">{{ store.checkpoint()?.dream }}</p>
        }

        <ul class="mt-[0.7cqw] flex min-h-[4cqw] flex-wrap content-start gap-[0.45cqw]" aria-live="polite">
          @for (h of keywords(); track h; let i = $index) {
            <li class="hint rounded-full bg-gold-300 px-[0.8cqw] py-[0.1cqw] text-[1.2cqw] font-extrabold text-wood-900 ring-2 ring-gold-700/40">{{ h }}</li>
          }
          @for (n of hiddenKeywords(); track $index) {
            <li class="rounded-full bg-wood-500/15 px-[1.6cqw] py-[0.1cqw] text-[1.2cqw] font-extrabold text-wood-500/60" aria-label="hidden hint">?</li>
          }
        </ul>

        @if (starterShown()) {
          <p class="hint mt-[0.6cqw] text-[1.2cqw] font-bold italic leading-snug">“{{ stage.speakingStarter }}”</p>
        }

        <div class="mt-[0.8cqw] flex flex-wrap items-center gap-[0.4cqw]">
          @for (t of stage.grammarTopics; track t) {
            <span class="rounded-full bg-royal-700 px-[0.7cqw] py-[0.1cqw] text-[0.9cqw] font-bold text-white">{{ topic(t) }}</span>
          }
          <span class="flex-1"></span>
          <button type="button" class="rounded-full bg-leaf-500 px-[1cqw] py-[0.25cqw] text-[1cqw] font-extrabold text-white disabled:opacity-40" [disabled]="allShown()" (click)="store.revealNextHint()">Reveal hint</button>
          <button type="button" class="rounded-full bg-wood-700 px-[1cqw] py-[0.25cqw] text-[1cqw] font-extrabold text-white" [attr.aria-pressed]="store.presenterNotes()" (click)="store.presenterNotes.set(!store.presenterNotes())">Notes</button>
        </div>

        @if (store.presenterNotes() && stage.presenterNotes) {
          <p class="mt-[0.6cqw] rounded-[0.8cqw] bg-wood-900/85 px-[1cqw] py-[0.6cqw] text-[1cqw] font-semibold text-parchment-100">
            <span class="font-extrabold text-gold-300">Presenter only:</span> {{ stage.presenterNotes }}
          </p>
        }
      </section>
    }
  `,
  styles: `
    .hint {
      animation: hint-in 0.35s cubic-bezier(0.2, 1.4, 0.4, 1);
    }
    @keyframes hint-in {
      from {
        transform: translateY(6px) scale(0.9);
        opacity: 0;
      }
    }
  `,
})
export class StoryPanelComponent {
  protected readonly store = inject(CheckpointStore);
  private readonly shown = computed(() => {
    const s = this.store.stage();
    return s ? this.store.shownFor(s) : 0;
  });
  protected readonly keywords = computed(() => this.store.stage()?.keywords.slice(0, this.shown()) ?? []);
  protected readonly hiddenKeywords = computed(() => Array(Math.max(0, (this.store.stage()?.keywords.length ?? 0) - this.shown())));
  protected readonly starterShown = computed(() => {
    const s = this.store.stage();
    return !!s?.speakingStarter && this.shown() > s.keywords.length;
  });
  protected readonly allShown = computed(() => {
    const s = this.store.stage();
    return !s || this.shown() >= this.store.hintsFor(s).length;
  });
  protected topic = label;
  /** John thinks while hints are hidden and smiles once they are all out. */
  protected readonly presenterFace = computed(() =>
    johnFace(this.allShown() ? 'happy' : this.shown() === 0 ? 'thinking' : 'smile', this.store.checkpoint()?.characterOutfit ?? 'formal'),
  );
}
