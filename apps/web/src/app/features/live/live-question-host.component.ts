import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { avatarUrl } from '@bla/contracts';
import type { MiniGameConfig } from '@bla/game-models';
import { HostSessionStore } from './host-session.store';
import { MiniGameProgressComponent } from './mini-game-progress.component';
import { DrumKitComponent } from './drum-kit.component';
import { HouseBuildComponent } from './house-build.component';
import { DreamSceneComponent, type DreamSceneType } from './dream-scene.component';
import { AudioStore } from '../../stores/audio.store';
import type { MiniGameResult } from '../mini-games/core/mini-game-engine';

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
const COLORS = ['bg-sky-500', 'bg-leaf-500', 'bg-gold-500', 'bg-royal-500'];

/**
 * Big-screen side of a live mini-game: sends each question to the phones, shows the timer and
 * how many answered, then the server's reveal (correct answer, distribution, live ranking).
 */
@Component({
  selector: 'bla-live-question-host',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MiniGameProgressComponent, DrumKitComponent, HouseBuildComponent, DreamSceneComponent],
  styles: `
    .fade-bottom {
      mask-image: linear-gradient(to bottom, #000 calc(100% - 1.5rem), transparent);
    }
  `,
  template: `
    <section class="parchment-framed mx-auto flex h-full w-full max-w-6xl flex-col px-[5%] pb-[3%] pt-[4%]" [attr.aria-label]="config().title">
      <header class="flex items-start justify-between gap-4">
        <div>
          <h2 class="font-display text-3xl text-royal-700">{{ config().title }}</h2>
          <p class="font-bold text-wood-700">Players answer on their phones · question {{ index() + 1 }} / {{ config().questionIds.length }}</p>
        </div>
        <!-- Controls live up here (where the timer is) so the whole card below stays free for the question -->
        @if (q()) {
          <div class="flex shrink-0 items-center gap-3">
            @if (!reveal()) {
              <div class="flex items-center gap-3" role="timer">
                <img src="/assets/ui/indicators/timer.png" alt="" class="h-12" />
                <span class="font-display text-4xl" [class.text-berry-500]="remaining() <= 5">{{ remaining() }}</span>
                <span class="rounded-full bg-royal-700 px-4 py-1 font-display text-xl text-white">{{ host.answered() }}/{{ host.connectedCount() }} answered</span>
              </div>
              <button type="button" class="game-btn game-btn--purple" (click)="host.revealNow()">Reveal answer</button>
            } @else {
              <button type="button" class="game-btn game-btn--green min-w-56" (click)="next()">{{ index() + 1 < config().questionIds.length ? 'Next question ▶' : 'Finish ▶' }}</button>
            }
          </div>
        }
      </header>

      @if (themed()) {
        <div class="mt-3 rounded-2xl bg-royal-900/90 px-4 py-2 text-white" aria-label="Group progress">
          <bla-mini-game-progress [type]="config().type" [done]="groupDone()" [steps]="config().questionIds.length" />
        </div>
      }
      <!-- Scrolls when needed; the soft fade at the bottom says "there is more" instead of a hard cut -->
      <div class="fade-bottom mt-4 min-h-0 flex-1 overflow-y-auto pb-6">
        @if (!q()) {
          <div class="grid h-full place-items-center text-center">
            <div>
              <img src="/assets/characters/john/formal/expressions/wink.png" alt="" class="mx-auto h-28 rounded-3xl shadow-lg" />
              <p class="mt-3 text-lg font-bold">{{ host.connectedCount() }} players ready</p>
              <button type="button" class="game-btn game-btn--green mt-3 min-w-72 !text-2xl" [disabled]="sending()" (click)="send()">Send question {{ index() + 1 }} to phones ▶</button>
              @if (sendError(); as e) {
                <p class="mt-2 font-bold text-berry-500" role="alert">{{ e }}</p>
              }
            </div>
          </div>
        } @else {
          @let question = q()!;
          <!-- Dream scene (drums, house, pasture, passport, keys) beside the question, so the answers stay in view -->
          <div class="flex items-center justify-center gap-6">
            @if (config().type === 'rhythm') {
              <!-- Music Studio: the band waits for the answers, then plays at the reveal -->
              <bla-drum-kit class="h-24 w-36 shrink-0" [playing]="!!reveal()" />
            }
            @if (config().type === 'house-builder') {
              <!-- Summer House: the group builds the house part by part -->
              <bla-house-build class="h-24 w-40 shrink-0" [stage]="houseStage()" [building]="!reveal()" />
            }
            @if (sceneType(); as st) {
              <!-- Dream scene: cows in the pasture, passport stamps, golden keys -->
              <bla-dream-scene class="h-24 w-44 shrink-0" [type]="st" [count]="houseStage()" [active]="!!reveal() && lastCorrect() > 0" />
            }
            <h3 class="min-w-0 flex-1 text-center font-display text-3xl leading-snug text-ink">{{ question.text }}</h3>
          </div>

          @if (question.options.length) {
            <ul class="mt-5 grid gap-3 sm:grid-cols-2">
              @for (o of question.options; track o.id; let i = $index) {
                @let isKey = reveal()?.answer?.kind === 'choice' && $any(reveal()!.answer).optionId === o.id;
                <li class="relative flex items-center gap-3 overflow-hidden rounded-2xl px-4 py-3 font-extrabold text-white shadow-md {{ colors[i % 4] }}" [class.opacity-40]="reveal() && !isKey" [class.ring-4]="isKey" [class.ring-gold-300]="isKey">
                  <span class="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white font-display text-royal-700">{{ letters[i] }}</span>
                  <span class="relative z-10 flex-1 text-lg">{{ o.text }}</span>
                  @if (reveal()) {
                    <span class="relative z-10 font-display text-2xl">{{ reveal()!.distribution[o.id] ?? 0 }}</span>
                    <span class="absolute inset-y-0 left-0 bg-white/20" [style.width.%]="pct(reveal()!.distribution[o.id] ?? 0)"></span>
                  }
                  @if (isKey) {
                    <img src="/assets/ui/indicators/check.png" alt="Correct answer" class="relative z-10 h-9" />
                  }
                </li>
              }
            </ul>
          } @else if (question.buckets?.length) {
            <ul class="mt-5 flex flex-wrap justify-center gap-2">
              @for (t of question.tokens; track t) {
                <li class="rounded-xl bg-parchment-50 px-4 py-2 font-bold shadow">{{ t }}
                  @if (reveal()?.answer?.kind === 'buckets') {
                    → <span class="text-leaf-500">{{ bucketLabel(question, $any(reveal()!.answer).map[t]) }}</span>
                  }
                </li>
              }
            </ul>
          } @else if (question.tokens?.length) {
            <ul class="mt-5 flex flex-wrap justify-center gap-2" aria-label="Scrambled words">
              @for (t of question.tokens; track $index) {
                <li class="wood-plank px-5 pb-2 pt-1 font-display text-2xl">{{ t }}</li>
              }
            </ul>
            @if (reveal()?.answer?.kind === 'order') {
              <p class="mt-4 text-center font-display text-3xl text-leaf-500">
                <img src="/assets/ui/indicators/check.png" alt="" class="inline h-9" /> {{ $any(reveal()!.answer).accepted[0].join(' ') }}.
              </p>
              <p class="text-center font-bold">{{ reveal()!.distribution['correct'] ?? 0 }} correct · {{ reveal()!.distribution['incorrect'] ?? 0 }} incorrect</p>
            }
          }

          @if (reveal(); as r) {
            @if (config().type === 'cattle-collector') {
              <p class="mt-3 text-center font-display text-3xl text-leaf-500">🐄 {{ lastCorrect() }} new head of cattle in the pasture!</p>
            }
            @if (config().type === 'passport-collector') {
              <p class="mt-3 text-center font-display text-3xl text-royal-700">✈️ {{ lastCorrect() ? 'New stamp in the passport!' : 'No stamp this time…' }}</p>
            }
            @if (config().type === 'house-builder') {
              <p class="mt-3 text-center font-display text-3xl text-leaf-500">🏠 {{ lastCorrect() ? lastCorrect() + ' builder' + (lastCorrect() === 1 ? '' : 's') + ' added a new part!' : 'No new part this time…' }}</p>
            }
            @if (config().type === 'rhythm') {
              <p class="mt-3 text-center font-display text-3xl text-berry-500">🥁 {{ lastCorrect() }} drummer{{ lastCorrect() === 1 ? '' : 's' }} kept the beat!</p>
            }
            @if (config().type === 'grammar-golf') {
              <p class="mt-3 text-center font-display text-3xl text-leaf-500"><img src="/assets/clues/flag.png" alt="" class="inline h-10" /> {{ lastCorrect() }} hole{{ lastCorrect() === 1 ? '' : 's' }} in one!</p>
            }
            <div class="mt-5 grid gap-4 lg:grid-cols-[1fr_22rem]">
              <p class="rounded-2xl bg-parchment-50/90 p-4 text-lg font-bold">{{ r.explanation }}</p>
              <ol class="rounded-2xl bg-royal-900/90 p-3 text-white" aria-label="Live ranking">
                @for (e of top(); track e.participantId) {
                  <li class="flex items-center gap-2 py-1">
                    <span class="w-6 text-center font-display text-gold-300">{{ e.rank }}</span>
                    <img [src]="avatar(e.avatarId)" alt="" class="h-8 w-8" />
                    <span class="flex-1 truncate font-bold">{{ e.displayName }}</span>
                    @if (e.delta > 0) {
                      <span class="text-xs font-bold text-leaf-500" [attr.aria-label]="'up ' + e.delta">▲{{ e.delta }}</span>
                    }
                    <span class="font-display">{{ e.score }}</span>
                  </li>
                }
              </ol>
            </div>
          }
        }
      </div>

    </section>
  `,
})
export class LiveQuestionHostComponent {
  readonly config = input.required<MiniGameConfig>();
  readonly finished = output<MiniGameResult>();
  protected readonly host = inject(HostSessionStore);
  protected readonly letters = LETTERS;
  protected readonly colors = COLORS;
  protected readonly avatar = avatarUrl;
  protected readonly index = signal(0);
  protected readonly sending = signal(false);
  protected readonly sendError = signal<string | null>(null);
  protected readonly remaining = signal(0);

  /** Only the question this panel sent (ignores stale ones from earlier games). */
  protected readonly q = computed(() => {
    const q = this.host.question();
    return q && q.id === this.config().questionIds[this.index()] && this.sentId() === q.id ? q : null;
  });
  protected readonly reveal = computed(() => {
    const r = this.host.reveal();
    return r && r.questionId === this.q()?.id ? r : null;
  });
  protected readonly top = computed(() => this.host.leaderboard().slice(0, 6));
  private readonly audio = inject(AudioStore);
  /** Group results per revealed question: share of correct answers. */
  private readonly shares = signal<Record<string, number>>({});
  protected readonly sceneType = computed<DreamSceneType | null>(() => {
    const t = this.config().type;
    return t === 'cattle-collector' || t === 'passport-collector' || t === 'sentence-builder' ? t : null;
  });
  /** House parts built so far (0–5), from the group's correct answers in this game. */
  protected readonly houseStage = computed(() => Math.round((this.groupDone() / Math.max(1, this.config().questionIds.length)) * 5));
  protected readonly themed = computed(() => !['multiple-choice', 'true-or-false', 'memory-match', 'timeline'].includes(this.config().type));
  protected readonly groupDone = computed(() => Math.round(Object.values(this.shares()).reduce((a, b) => a + b, 0)));
  protected readonly lastCorrect = computed(() => {
    const r = this.reveal();
    if (!r) return 0;
    return r.answer.kind === 'choice' ? (r.distribution[r.answer.optionId] ?? 0) : (r.distribution['correct'] ?? 0);
  });
  private readonly sentId = signal<string | null>(null);

  constructor() {
    const t = setInterval(() => {
      const q = this.q();
      if (q) this.remaining.set(Math.max(0, Math.ceil((q.deadline - this.host.socket.serverNow()) / 1000)));
    }, 250);
    inject(DestroyRef).onDestroy(() => clearInterval(t));
    // Record the group's result once per revealed question; play the rhythm layer in the music studio.
    effect(() => {
      const r = this.reveal();
      if (!r) return;
      untracked(() => {
        if (r.questionId in this.shares()) return;
        const share = r.answeredCount ? this.lastCorrect() / Math.max(1, this.host.connectedCount()) : 0;
        this.shares.update((s) => ({ ...s, [r.questionId]: share }));
        if (this.config().type === 'rhythm') for (let i = 0; i <= Object.keys(this.shares()).length; i++) setTimeout(() => this.audio.play('drum'), i * 260);
      });
    });
    // Host reloaded mid-question: adopt the server's active question.
    effect(() => {
      const q = this.host.question();
      const i = q ? this.config().questionIds.indexOf(q.id) : -1;
      const revealed = untracked(() => this.host.reveal()?.questionId === q?.id);
      if (q && i >= 0 && !untracked(() => this.sentId()) && !revealed && q.id !== untracked(() => this.lastDone)) {
        this.index.set(i);
        this.sentId.set(q.id);
      }
    });
  }

  protected pct(n: number): number {
    const total = Math.max(1, this.host.reveal()?.answeredCount ?? 1);
    return (n / total) * 100;
  }

  protected bucketLabel(q: { buckets?: { id: string; label: string }[] }, id: string): string {
    return q.buckets?.find((b) => b.id === id)?.label ?? id;
  }

  protected async send(): Promise<void> {
    const id = this.config().questionIds[this.index()];
    this.sending.set(true);
    this.sendError.set(null);
    this.sentId.set(id);
    const r = await this.host.ask(id, this.index(), this.config().questionIds.length, this.config().type);
    this.sending.set(false);
    if (!r.ok) {
      this.sentId.set(null);
      this.sendError.set(`The server refused the question (${r.error}).`);
    }
  }

  private lastDone: string | null = null;

  protected next(): void {
    this.lastDone = this.q()?.id ?? null;
    if (this.index() + 1 >= this.config().questionIds.length) {
      // Group accuracy (sum of each question's share of correct players) drives the rewards' stars.
      const groupCorrect = Object.values(this.shares()).reduce((a, b) => a + b, 0);
      this.finished.emit({ correct: Math.round(groupCorrect * 10) / 10, total: this.config().questionIds.length, points: 0 });
      return;
    }
    this.index.update((i) => i + 1);
    this.sentId.set(null);
  }
}
