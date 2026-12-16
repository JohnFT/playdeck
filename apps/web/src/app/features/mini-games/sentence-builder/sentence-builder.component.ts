import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { CdkDrag, CdkDragDrop, CdkDropList, CdkDropListGroup } from '@angular/cdk/drag-drop';
import { AudioStore } from '../../../stores/audio.store';
import { MiniGameContext } from '../core/mini-game-engine';
import { SentenceBuilderEngine, type SentenceBuilderAction, type SentenceBuilderState, type Tile } from './sentence-builder.engine';

/**
 * "Unlock the Words" — drag tiles (or tap them) to build the sentence.
 * Each correct sentence turns a lock into an unlocked golden check.
 */
@Component({
  selector: 'bla-sentence-builder',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CdkDropListGroup, CdkDropList, CdkDrag],
  template: `
    @if (state(); as s) {
      <div class="flex h-full flex-col items-center gap-4">
        <!-- Progress: one lock per sentence -->
        <ol class="flex items-center gap-2" aria-label="Sentences unlocked">
          @for (u of s.unlocked; track $index) {
            <li class="relative">
              <img [src]="u ? '/assets/ui/indicators/check.png' : '/assets/ui/indicators/lock.png'" alt="" class="h-10 w-10 transition" [class.animate-glow-pulse]="$index === s.index && s.status === 'playing'" />
              <span class="sr-only">Sentence {{ $index + 1 }}: {{ u ? 'unlocked' : 'locked' }}</span>
            </li>
          }
        </ol>

        @if (s.status !== 'done') {
          <p class="font-display text-xl text-wood-700">Sentence {{ s.index + 1 }} of {{ s.total }} — put the words in order</p>

          <div cdkDropListGroup class="flex w-full flex-col items-center gap-5">
            <!-- Answer line -->
            <div
              cdkDropList
              cdkDropListOrientation="mixed"
              [cdkDropListData]="'placed'"
              (cdkDropListDropped)="drop($event)"
              class="answer-line flex min-h-20 w-full flex-wrap items-center justify-center gap-2 rounded-2xl px-4 py-3"
              [class.answer-line--correct]="s.status === 'correct'"
              [class.answer-line--wrong]="s.status === 'wrong'"
              aria-label="Your sentence"
            >
              @for (t of s.placed; track t.id) {
                <button cdkDrag [cdkDragData]="t" [cdkDragDisabled]="s.status !== 'playing'" type="button" class="tile tile--placed" (click)="act({ type: 'remove', tileId: t.id })" [attr.aria-label]="t.text + ', remove from sentence'">
                  {{ t.text }}
                </button>
              } @empty {
                <span class="text-sm font-bold text-wood-500/80">Drag or tap the words below</span>
              }
            </div>

            <!-- Word pool -->
            <div cdkDropList cdkDropListOrientation="mixed" [cdkDropListData]="'pool'" (cdkDropListDropped)="drop($event)" class="flex min-h-16 w-full flex-wrap items-center justify-center gap-2" aria-label="Available words">
              @for (t of s.pool; track t.id) {
                <button cdkDrag [cdkDragData]="t" [cdkDragDisabled]="s.status !== 'playing'" type="button" class="tile" (click)="act({ type: 'place', tileId: t.id })" [attr.aria-label]="t.text + ', add to sentence'">
                  {{ t.text }}
                </button>
              }
            </div>
          </div>

          <div class="min-h-24 text-center" aria-live="polite">
            @if (s.status === 'correct') {
              <p class="flex items-center justify-center gap-2 font-display text-2xl text-leaf-500">
                <img src="/assets/ui/indicators/check.png" alt="" class="h-8 w-8" /> Unlocked! +{{ s.lastGained }} points
              </p>
              <p class="text-sm font-bold">{{ explanation() }}</p>
            } @else if (s.status === 'wrong') {
              <p class="font-display text-2xl text-berry-500"><span aria-hidden="true">✗</span> Not quite — the lock stays shut</p>
              <p class="text-base font-bold">Correct sentence: <span class="text-royal-700">{{ solution() }}</span></p>
              <p class="text-sm">{{ explanation() }}</p>
            }
          </div>

          <div class="flex gap-3">
            @if (s.status === 'playing') {
              <button type="button" class="game-btn game-btn--gray" (click)="act({ type: 'clear' })" [disabled]="!s.placed.length">Clear</button>
              <button type="button" class="game-btn game-btn--green min-w-44" (click)="check()" [disabled]="s.pool.length > 0">Check</button>
            } @else {
              <button type="button" class="game-btn game-btn--purple min-w-52" (click)="next()">{{ s.index + 1 < s.total ? 'Next sentence' : 'Finish' }} ▶</button>
            }
          </div>
        }
      </div>
    }
  `,
  styles: `
    .answer-line {
      background: rgb(255 248 230 / 0.7);
      box-shadow: inset 0 0 0 3px rgb(199 124 14 / 0.55);
      border: 2px dashed rgb(154 90 38 / 0.6);
    }
    .answer-line--correct {
      box-shadow: inset 0 0 0 4px #3fae2a, 0 0 24px rgb(255 226 122 / 0.9);
    }
    .answer-line--wrong {
      box-shadow: inset 0 0 0 4px #d43c4a;
      animation: shake 0.4s;
    }
    .tile {
      min-height: 3rem;
      padding: 0.35rem 1.1rem 0.5rem;
      font-family: var(--font-display);
      font-size: 1.35rem;
      color: #fff8e6;
      /* CSS wood (crisp on phones' high-DPI screens) */
      background: linear-gradient(180deg, #b06a2f, #8a4b1f 55%, #6e3a17);
      border-radius: 0.7rem;
      box-shadow: inset 0 2px 0 rgb(255 210 150 / 0.45), inset 0 -3px 0 rgb(0 0 0 / 0.25), 0 0 0 2px #3d1f0b, 0 3px 6px rgb(0 0 0 / 0.3);
      text-shadow: 0 2px 0 rgb(0 0 0 / 0.4);
      cursor: grab;
      touch-action: none;
      transition: transform 120ms;
    }
    .tile:hover {
      transform: translateY(-2px);
    }
    .tile--placed {
      filter: brightness(1.12) saturate(1.1);
    }
    .cdk-drag-preview {
      transform: rotate(-3deg);
    }
    .cdk-drag-placeholder {
      opacity: 0.35;
    }
    @keyframes shake {
      25% {
        transform: translateX(-6px);
      }
      75% {
        transform: translateX(6px);
      }
    }
  `,
})
export class SentenceBuilderComponent implements OnInit {
  private readonly ctx = inject(MiniGameContext);
  private readonly audio = inject(AudioStore);
  private readonly engine = new SentenceBuilderEngine();
  protected readonly state = signal<SentenceBuilderState | null>(null);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.engine.destroy());
  }

  async ngOnInit(): Promise<void> {
    await this.engine.initialize({ questions: this.ctx.questions, seed: 20261215, now: performance.now() });
    this.engine.start();
    this.sync();
  }

  protected act(a: SentenceBuilderAction): void {
    if (a.type === 'place' || a.type === 'remove') this.audio.play('tap');
    this.engine.handleAction(a);
    this.sync();
  }

  protected check(): void {
    this.act({ type: 'check', now: performance.now() });
    this.audio.play(this.state()?.status === 'correct' ? 'unlock' : 'wrong');
  }

  protected next(): void {
    this.act({ type: 'next', now: performance.now() });
    if (this.state()?.status === 'done') this.ctx.finish(this.engine.result());
  }

  protected drop(e: CdkDragDrop<string, string, Tile>): void {
    const tile = e.item.data;
    if (e.container.data === 'placed' && e.previousContainer.data === 'placed') this.act({ type: 'reorder', from: e.previousIndex, to: e.currentIndex });
    else if (e.container.data === 'placed') this.act({ type: 'place', tileId: tile.id, at: e.currentIndex });
    else if (e.previousContainer.data === 'placed') this.act({ type: 'remove', tileId: tile.id });
  }

  protected solution(): string {
    return this.engine.solution();
  }

  protected explanation(): string {
    return this.engine.explanation();
  }

  private sync(): void {
    this.state.set(this.engine.getState());
  }
}
