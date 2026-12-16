import { ChangeDetectionStrategy, Component, DestroyRef, afterNextRender, computed, inject, signal } from '@angular/core';
import type { AnswerResponse } from '@bla/game-models';
import { seededShuffle } from '@bla/game-rules';
import { type JohnExpression, johnFace } from '@bla/adventure-config';
import { CheckpointStore } from '../../../stores/checkpoint.store';
import { ChoicePadComponent } from '../../live/choice-pad.component';
import { MiniGameProgressComponent } from '../../live/mini-game-progress.component';
import { AudioStore } from '../../../stores/audio.store';
import { QuizStore } from '../../../stores/quiz.store';
import { MiniGameContext } from '../core/mini-game-engine';

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
const COLORS = ['opt--blue', 'opt--green', 'opt--gold', 'opt--purple'];

/**
 * Generic question runner: multiple choice, dialogue, listening, grammar correction,
 * memory match and timeline sorting. Also the fallback for mini-games not built yet.
 */
@Component({
  selector: 'bla-quiz-runner',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [QuizStore],
  imports: [ChoicePadComponent, MiniGameProgressComponent],
  template: `
    @if (quiz.current(); as q) {
      <div class="flex h-full flex-col gap-4">
        <div class="flex items-center justify-between gap-4">
          <span class="font-display text-lg text-wood-700">Question {{ quiz.index() + 1 }} / {{ quiz.questions().length }}</span>
          <div class="flex items-center gap-2" role="timer" [attr.aria-label]="remaining() + ' seconds left'">
            <img src="/assets/ui/indicators/timer.png" alt="" class="h-10 w-10" />
            <div class="h-3 w-40 overflow-hidden rounded-full bg-wood-900/30">
              <div class="h-full rounded-full transition-[width] duration-200" [class]="remaining() <= 5 ? 'bg-berry-500' : 'bg-leaf-500'" [style.width.%]="(remaining() / q.timeLimitSec) * 100"></div>
            </div>
            <span class="w-8 font-display text-xl">{{ remaining() }}</span>
          </div>
        </div>

        @if (themed()) {
          <div class="rounded-2xl bg-royal-900/90 px-4 py-2 text-white">
            <bla-mini-game-progress [type]="ctx.game.type" [done]="quiz.correctCount()" [steps]="quiz.questions().length" />
          </div>
        }
        <h3 class="text-center font-display text-2xl leading-snug text-ink sm:text-3xl" id="q-text" [class.sr-only]="padTheme() === 'dialogue' && !quiz.outcome()">{{ q.text }}</h3>

        @if (q.buckets?.length) {
          <!-- Memory match / timeline: assign every item to a bucket -->
          <ul class="flex flex-col gap-3" aria-labelledby="q-text">
            @for (item of q.tokens; track item) {
              <li class="rounded-2xl bg-parchment-50/80 p-3 shadow-inner">
                <p class="mb-2 font-bold">{{ item }}</p>
                <div class="flex flex-wrap gap-2" role="radiogroup" [attr.aria-label]="item">
                  @for (b of q.buckets; track b.id) {
                    <button type="button" role="radio" class="bucket" [attr.aria-checked]="buckets()[item] === b.id" [class.bucket--on]="buckets()[item] === b.id" [disabled]="!!quiz.outcome()" (click)="pickBucket(item, b.id)">
                      {{ b.label }}
                      @if (quiz.outcome() && correctBuckets()[item] === b.id) {
                        <span class="sr-only">(correct)</span><span aria-hidden="true"> ✓</span>
                      }
                    </button>
                  }
                </div>
              </li>
            }
          </ul>
          @if (!quiz.outcome()) {
            <button type="button" class="game-btn game-btn--green mx-auto" [disabled]="!bucketsComplete()" (click)="submit({ kind: 'buckets', map: buckets() })">Check</button>
          }
        } @else if (padTheme() && !quiz.outcome()) {
          <div class="mx-auto w-full max-w-xl">
            <bla-choice-pad [question]="q" [theme]="padTheme()!" (choose)="choose($event)" />
          </div>
        } @else {
          <div class="grid gap-3 sm:grid-cols-2" role="group" aria-labelledby="q-text">
            @for (o of options(); track o.id; let i = $index) {
              @let picked = chosen() === o.id;
              @let isKey = quiz.outcome() && correctOption() === o.id;
              <button
                type="button"
                class="opt {{ colors[i % 4] }}"
                [class.opt--dim]="quiz.outcome() && !isKey && !picked"
                [class.opt--key]="isKey"
                [disabled]="!!quiz.outcome()"
                (click)="choose(o.id)"
              >
                <span class="opt-letter" aria-hidden="true">{{ letters[i] }}</span>
                <span class="flex-1 text-left">{{ o.text }}</span>
                @if (isKey) {
                  <img src="/assets/ui/indicators/check.png" alt="Correct answer" class="h-8 w-8" />
                } @else if (quiz.outcome() && picked) {
                  <span class="font-display text-2xl" aria-label="Your answer, incorrect">✗</span>
                }
              </button>
            }
          </div>
        }

        @if (quiz.outcome(); as out) {
          <div class="mt-auto flex items-center gap-4 rounded-2xl bg-parchment-50/85 p-4" aria-live="polite">
            <img [src]="face(out.correct ? 'laugh' : 'surprised')" alt="" class="h-24 w-24 shrink-0 rounded-2xl shadow-md" [class.animate-float-soft]="out.correct" />
            <div class="flex-1">
              <p class="font-display text-2xl" [class]="out.correct ? 'text-leaf-500' : 'text-berry-500'">
                {{ !out.graded ? 'Thanks for your prediction!' : out.correct ? 'Correct! +' + out.score.total + ' points' : timedOut() ? 'Time is up!' : 'Not this time' }}
              </p>
              @if (out.correct && out.score.streakBonus) {
                <p class="text-sm font-bold text-gold-700">Streak bonus +{{ out.score.streakBonus }}</p>
              }
              <p class="text-base">{{ q.explanation }}</p>
            </div>
            <button type="button" class="game-btn game-btn--purple shrink-0" (click)="next()">{{ quiz.index() + 1 < quiz.questions().length ? 'Next' : 'Finish' }} ▶</button>
          </div>
        }
      </div>
    }
  `,
  styles: `
    .opt {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      min-height: 4rem;
      padding: 0.6rem 1rem;
      border-radius: 1.1rem;
      color: #fff;
      font-weight: 800;
      font-size: 1.15rem;
      text-shadow: 0 1px 0 rgb(0 0 0 / 0.35);
      box-shadow: inset 0 -5px 0 rgb(0 0 0 / 0.22), 0 3px 6px rgb(0 0 0 / 0.25);
      transition: transform 120ms, filter 160ms, opacity 160ms;
    }
    .opt:not(:disabled):hover {
      transform: translateY(-2px) scale(1.01);
    }
    .opt--blue {
      background: linear-gradient(#3d9cf0, #1f6fc4);
    }
    .opt--green {
      background: linear-gradient(#4cc23a, #2a8a1f);
    }
    .opt--gold {
      background: linear-gradient(#f7c33a, #d48a0e);
    }
    .opt--purple {
      background: linear-gradient(#8a55e0, #5a2aa8);
    }
    .opt--dim {
      opacity: 0.45;
      filter: grayscale(0.6);
    }
    .opt--key {
      outline: 4px solid #ffe27a;
      box-shadow: 0 0 22px rgb(255 226 122 / 0.9);
    }
    .opt-letter {
      display: grid;
      place-items: center;
      height: 2.2rem;
      width: 2.2rem;
      flex-shrink: 0;
      border-radius: 9999px;
      background: rgb(255 255 255 / 0.9);
      color: #3b1d6e;
      font-family: var(--font-display);
      text-shadow: none;
    }
    .bucket {
      padding: 0.45rem 0.9rem;
      border-radius: 9999px;
      font-weight: 800;
      background: #fff;
      box-shadow: inset 0 0 0 2px #9a5a26;
    }
    .bucket--on {
      background: #6d3bc4;
      color: #fff;
      box-shadow: inset 0 0 0 2px #3b1d6e;
    }
  `,
})
export class QuizRunnerComponent {
  protected readonly quiz = inject(QuizStore);
  protected readonly ctx = inject(MiniGameContext);
  protected readonly themed = computed(() => ['dialogue', 'grammar-golf', 'rhythm', 'house-builder', 'cattle-collector', 'passport-collector'].includes(this.ctx.game.type));
  /** Special answer pads for games whose interaction differs (chat, golf holes, drum pads). */
  protected readonly padTheme = computed(() => (['dialogue', 'grammar-golf', 'rhythm'].includes(this.ctx.game.type) ? this.ctx.game.type : null));
  private readonly audio = inject(AudioStore);
  private readonly checkpoint = inject(CheckpointStore, { optional: true });
  protected readonly letters = LETTERS;
  protected face(e: JohnExpression): string {
    return johnFace(e, this.checkpoint?.checkpoint()?.characterOutfit ?? 'formal');
  }
  protected readonly colors = COLORS;
  protected readonly chosen = signal<string | null>(null);
  protected readonly buckets = signal<Record<string, string>>({});
  protected readonly remaining = signal(0);
  protected readonly timedOut = signal(false);
  private timer: ReturnType<typeof setInterval> | null = null;

  /** Options in a stable per-question order, so the correct answer isn't always in the same slot. */
  protected readonly options = computed(() => {
    const q = this.quiz.current();
    if (!q) return [];
    const seed = [...q.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
    return seededShuffle(q.options, seed);
  });
  protected readonly correctOption = computed(() => {
    const q = this.quiz.current();
    return q?.answer.kind === 'choice' ? q.answer.optionId : null;
  });
  protected readonly correctBuckets = computed<Record<string, string>>(() => {
    const q = this.quiz.current();
    return q?.answer.kind === 'buckets' ? q.answer.map : {};
  });
  protected readonly bucketsComplete = computed(() => (this.quiz.current()?.tokens ?? []).every((t) => this.buckets()[t]));

  constructor() {
    this.quiz.start(this.ctx.questions, performance.now());
    afterNextRender(() => this.startTimer());
    inject(DestroyRef).onDestroy(() => this.stopTimer());
  }

  protected choose(optionId: string): void {
    this.chosen.set(optionId);
    this.submit({ kind: 'choice', optionId });
  }

  protected pickBucket(item: string, bucket: string): void {
    this.audio.play('tap');
    this.buckets.update((b) => ({ ...b, [item]: bucket }));
  }

  protected submit(response: AnswerResponse | null): void {
    const out = this.quiz.submit(response, performance.now());
    if (!out) return;
    this.stopTimer();
    this.audio.play(out.correct ? 'correct' : 'wrong');
  }

  protected next(): void {
    this.quiz.next(performance.now());
    this.chosen.set(null);
    this.buckets.set({});
    this.timedOut.set(false);
    if (this.quiz.done()) {
      this.ctx.finish({ correct: this.quiz.correctCount(), total: this.quiz.questions().length, points: this.quiz.points() });
      return;
    }
    this.startTimer();
  }

  private startTimer(): void {
    this.stopTimer();
    const q = this.quiz.current();
    if (!q) return;
    const deadline = performance.now() + q.timeLimitSec * 1000;
    this.remaining.set(q.timeLimitSec);
    this.timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((deadline - performance.now()) / 1000));
      this.remaining.set(left);
      if (left === 0) {
        this.timedOut.set(true);
        this.submit(null);
      }
    }, 250);
  }

  private stopTimer(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
