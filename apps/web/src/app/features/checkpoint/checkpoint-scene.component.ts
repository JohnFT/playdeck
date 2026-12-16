import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { assetById, questionsPerPlay } from '@bla/adventure-config';
import { seededShuffle } from '@bla/game-rules';
import { QUESTIONS_BY_ID } from '@bla/adventure-config/questions';
import type { CheckpointConfig, InteractiveClue, MiniGameConfig, QuestionDefinition } from '@bla/game-models';
import { CheckpointStore } from '../../stores/checkpoint.store';
import { AudioStore } from '../../stores/audio.store';
import { MotionPreference } from '../../core/services/motion-preference';
import { MiniGameHostComponent } from '../mini-games/core/mini-game-host.component';
import type { MiniGameResult } from '../mini-games/core/mini-game-engine';
import { StoryPanelComponent } from './story-panel.component';
import { RewardsPanelComponent } from '../rewards/rewards-panel.component';
import { LiveQuestionHostComponent } from '../live/live-question-host.component';
import { HostSessionStore } from '../live/host-session.store';
import { MillionaireHostComponent } from '../live/millionaire-host.component';

const pct = (v: number, total: number) => `${(v / total) * 100}%`;

/**
 * Random seed for one visit to a checkpoint: a new draw every time the checkpoint is entered. It is kept in
 * sessionStorage only so a *reload* of the big screen mid-game keeps the same questions; any other way out
 * (component destroyed) clears it, and a stale one (over 2 h) is ignored.
 */
// Scoped to the page path (/host/<session>/adventure or /practice): a new live session always draws fresh.
const pickKey = (checkpointId: string) => `bla.pick.${typeof location === 'undefined' ? '' : location.pathname}.${checkpointId}`;
const PICK_TTL_MS = 2 * 60 * 60 * 1000;
function playSeed(checkpointId: string, gameId: string): number {
  let base: number;
  try {
    const [seed, at] = (sessionStorage.getItem(pickKey(checkpointId)) ?? '').split(':').map(Number);
    if (seed && at && Date.now() - at < PICK_TTL_MS) base = seed;
    else {
      base = Math.floor(Math.random() * 0x7fffffff) + 1;
      sessionStorage.setItem(pickKey(checkpointId), `${base}:${Date.now()}`);
    }
  } catch {
    base = Math.floor(Math.random() * 0x7fffffff) + 1;
  }
  return [...gameId].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, base);
}
/** The visit is over (rewards reached or left before playing): the next visit draws new questions. */
function endVisit(checkpointId: string): void {
  try {
    sessionStorage.removeItem(pickKey(checkpointId));
  } catch {
    /* storage unavailable */
  }
}

/**
 * Checkpoint close-up: arrive → explore clues & tell the story → mini-games → rewards.
 * Rendered in the DOM over the approved scene illustration (accessible, crisp text);
 * the Pixi world is paused underneath.
 */
@Component({
  selector: 'bla-checkpoint-scene',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [StoryPanelComponent, MiniGameHostComponent, RewardsPanelComponent, LiveQuestionHostComponent, MillionaireHostComponent],
  providers: [CheckpointStore],
  host: { class: 'absolute inset-0 z-10 grid place-items-center overflow-hidden bg-royal-900', '(document:keydown.escape)': 'escape()' },
  template: `
    @let cp = checkpoint();
    <!-- Letterbox fill: blurred copy of the scene -->
    <img [src]="sceneSrc()" alt="" aria-hidden="true" class="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-2xl" />

    <div class="stage relative overflow-hidden shadow-2xl" [class.stage--enter]="!motion.reduced()">
      <img [src]="sceneSrc()" [alt]="cp.title + ' illustration'" class="absolute inset-0 h-full w-full object-cover" draggable="false" />

      <!-- John, the presenter: half-body bust (sharpest art), resting on the scene's bottom edge or on a panel -->
      @if (cp.environment.presenterSpot; as spot) {
        <img
          [src]="'/assets/characters/john/' + cp.characterOutfit + '/portraits/bust.png'"
          [alt]="'John' + (cp.characterOutfit === 'cowboy' ? ' in his cowboy outfit' : '')"
          class="presenter absolute z-[5] -translate-x-1/2"
          [style.left]="pct(spot.x, 1672)"
          [style.bottom]="pct(941 - spot.y, 941)"
          [style.height]="pct(spot.height, 941)"
          draggable="false"
        />
      }

      <!-- Top bar -->
      <div class="absolute left-[1.5%] right-[1.5%] top-[2%] z-20 flex items-start justify-between gap-3">
        <button type="button" (click)="leave()" class="shrink-0" aria-label="Back to the map">
          <img src="/assets/ui/icons/home.png" alt="" class="h-[3.6cqw] min-h-9 drop-shadow" />
        </button>
        <div class="wood-plank px-[2.2cqw] pb-[0.9cqw] pt-[0.5cqw] text-center">
          <p class="text-[1cqw] font-bold uppercase tracking-widest text-gold-300">{{ cp.isFinal ? 'Final destination' : 'Checkpoint ' + cp.order }}</p>
          <h2 class="font-display text-outline text-[2.3cqw] leading-none text-parchment-50">{{ cp.title }}</h2>
        </div>
        <ol class="flex shrink-0 gap-1 rounded-full bg-wood-900/60 p-1 text-[0.95cqw] font-bold text-parchment-100" aria-label="Checkpoint steps">
          @for (s of steps; track s.id) {
            <li class="rounded-full px-[0.8cqw] py-[0.2cqw]" [class.bg-royal-500]="store.step() === s.id" [attr.aria-current]="store.step() === s.id ? 'step' : null">{{ s.label }}</li>
          }
        </ol>
      </div>

      @if (cp.isFinal) {
        @if (live()) {
          <bla-millionaire-host (closed)="exit.emit()" />
        } @else {
          <div class="absolute inset-x-[25%] top-[30%] z-10 parchment-framed px-[4cqw] py-[3cqw] text-center">
            <h3 class="font-display text-[2.6cqw] text-royal-700">Millionaire Challenge</h3>
            <p class="mt-[1cqw] text-[1.3cqw] font-bold">The final is played live with your audience on their phones. Host a session to play it.</p>
            <button type="button" class="game-btn game-btn--yellow mt-[1.5cqw]" (click)="exit.emit()">Back to the map</button>
          </div>
        }
      } @else {
        <!-- Arrival title card -->
        @if (store.step() === 'arrival') {
          <div class="arrival absolute inset-0 z-30 grid place-items-center bg-royal-900/35">
            <!-- Fixed width + wide side padding: the text wraps inside the parchment, clear of the scroll curls -->
            <div class="parchment-framed w-[62cqw] px-[9cqw] py-[3.4cqw] text-center">
              <p class="font-display text-[1.6cqw] text-wood-500">Dream {{ cp.order }}</p>
              <h3 class="font-display text-balance text-[3cqw] leading-tight text-royal-700">{{ cp.dream }}</h3>
              <button type="button" class="game-btn game-btn--green mt-[1.4cqw]" (click)="startExploring()">Explore ▶</button>
            </div>
          </div>
        }

        <!-- Clue hotspots -->
        @for (c of clues(); track c.id) {
          @let found = store.revealed().has(c.id);
          <button
            type="button"
            class="clue absolute z-10 -translate-x-1/2 -translate-y-1/2"
            [class.clue--found]="found"
            [class.clue--painted]="c.painted"
            [style.left]="x(c)"
            [style.top]="y(c)"
            [attr.aria-label]="'Clue: ' + c.title + (found ? ' (discovered)' : '')"
            [attr.aria-pressed]="store.focusedClueId() === c.id"
            [disabled]="store.step() !== 'explore'"
            (click)="reveal(c)"
          >
            <img src="/assets/ui/effects/glow-ring.png" alt="" class="clue-ring" />
            @if (!c.painted) {
              <img [src]="clueIcon(c)" alt="" class="clue-icon" />
            }
            @if (!found && c.step) {
              <span class="clue-step" aria-hidden="true">{{ c.step }}</span>
            }
            @if (found) {
              <img src="/assets/ui/indicators/check.png" alt="" class="clue-check" />
              <span class="clue-label">{{ c.title }}</span>
            }
          </button>
        }

        <!-- Character speech bubble (talking reaction) -->
        @if (store.focusedClue(); as fc) {
          @if (cp.environment.characterAnchor; as a) {
            <div class="bubble absolute z-10" [style.left]="pct(a.x, 1672)" [style.top]="pct(a.y, 941)" aria-hidden="true">{{ fc.keywords[0] }}</div>
          }
        }

        <!-- Clue text on the painted parchment board, or a floating parchment -->
        @if (store.focusedClue(); as fc) {
          @let board = cp.environment.infoBoard;
          <section
            class="clue-panel absolute z-10 flex flex-col overflow-y-auto"
            [class.parchment-framed]="!board || board.floating"
            [class.clue-panel--floating]="!board || board.floating"
            [style.left]="board ? pct(board.x, 1672) : '61%'"
            [style.top]="board ? pct(board.y, 941) : '11%'"
            [style.width]="board ? pct(board.width, 1672) : '36%'"
            [style.height]="board && !board.floating ? pct(board.height, 941) : null"
            [style.min-height]="board?.floating ? pct(board.height, 941) : !board ? '34%' : null"
            [style.max-height]="board?.floating ? panelMax(board) : null"
            aria-live="polite"
            [attr.aria-label]="'Clue: ' + fc.title"
          >
            @for (k of [fc.id]; track k) {
              <div class="pop flex h-full gap-[1cqw]">
                @if (!fc.helps?.length) {
                  <img [src]="clueIcon(fc)" alt="" class="h-[5cqw] w-[5cqw] shrink-0 object-contain" />
                }
                <div class="min-w-0 flex-1">
                  <h3 class="flex items-center gap-[0.6cqw] font-display text-[1.9cqw] leading-tight text-royal-700">
                    @if (fc.step) {
                      <span class="grid h-[2.2cqw] w-[2.2cqw] shrink-0 place-items-center rounded-full bg-royal-700 text-[1.3cqw] text-white">{{ fc.step }}</span>
                    }
                    {{ fc.title }}
                  </h3>
                  @if (fc.helps?.length) {
                    @for (h of fc.helps; track h.label) {
                      <p class="mt-[0.4cqw] inline-block rounded-full bg-royal-700 px-[0.9cqw] py-[0.1cqw] text-[1cqw] font-extrabold text-gold-300">{{ h.label }}</p>
                      <p class="mt-[0.25cqw] font-bold leading-snug text-ink" [class]="fc.helps!.length > 1 ? 'text-[1.15cqw]' : 'text-[1.35cqw]'">“{{ h.sentence }}”</p>
                    }
                  } @else {
                    <ul class="mt-[0.4cqw] flex flex-wrap gap-[0.4cqw]">
                      @for (kw of fc.keywords; track kw) {
                        <li class="rounded-full bg-gold-300 px-[0.8cqw] py-[0.1cqw] text-[1.25cqw] font-extrabold text-wood-900 ring-2 ring-gold-700/50">{{ kw }}</li>
                      }
                    </ul>
                    @if (fc.speakingStarter) {
                      <p class="mt-[0.6cqw] text-[1.2cqw] font-bold italic leading-snug text-ink">“{{ fc.speakingStarter }}”</p>
                    }
                  }
                </div>
              </div>
            }
          </section>
        }

        <!-- Clue inventory -->
        @if (store.step() === 'explore') {
          <div class="absolute bottom-[2%] left-[1.5%] z-20 rounded-[1.2cqw] bg-wood-900/70 px-[1cqw] py-[0.6cqw] backdrop-blur-sm">
            <p class="text-[1cqw] font-bold text-gold-300">Clues {{ store.requiredFound() }}/{{ store.requiredTotal() }}</p>
            <ul class="mt-[0.3cqw] flex gap-[0.5cqw]">
              @for (c of clues(); track c.id) {
                @let found = store.revealed().has(c.id);
                <li>
                  <button type="button" class="grid h-[3.2cqw] w-[3.2cqw] min-h-8 min-w-8 place-items-center rounded-[0.7cqw] bg-parchment-100/90" (click)="reveal(c)" [attr.aria-label]="found ? c.title : 'Undiscovered clue — reveal'">
                    <img [src]="found ? clueIcon(c) : '/assets/ui/indicators/question.png'" alt="" class="h-[80%] w-[80%] object-contain" [class.opacity-60]="!found" />
                  </button>
                </li>
              }
            </ul>
          </div>

          <bla-story-panel class="absolute bottom-[2%] right-[1.5%] z-20 w-[36%]" />

          <div class="absolute bottom-[3%] left-1/2 z-20 -translate-x-1/2">
            <button type="button" class="game-btn !text-[1.5cqw]" [class]="store.allFound() ? 'game-btn--green animate-float-soft' : 'game-btn--yellow'" (click)="startGames()">
              @if (games().length) {
                Play: {{ games()[0].title }} ▶
              } @else {
                Finish ▶
              }
              @if (!store.allFound()) {
                <span class="text-[1cqw] opacity-80">({{ store.requiredTotal() - store.requiredFound() }} clues left)</span>
              }
            </button>
          </div>
        }

        <!-- Mini-games -->
        @if (store.step() === 'minigame') {
          <div class="absolute inset-0 z-30 grid grid-rows-[minmax(0,1fr)] place-items-center bg-royal-900/55 p-[2%] pt-[7%] backdrop-blur-[2px]">
            @let g = games()[gameIndex()];
            @if (live()) {
              @for (k of [g.id]; track k) {
                <bla-live-question-host class="block h-full w-full" [config]="g" (finished)="gameFinished($event)" />
              }
            } @else {
              <bla-mini-game-host class="block h-full w-full" [config]="g" [questionSet]="questionsFor(g)" (finished)="gameFinished($event)" />
            }
          </div>
        }

        @if (store.step() === 'rewards') {
          <!-- Scrolls if the panel is ever taller than the stage (m-auto centres without clipping the top) -->
          <div class="absolute inset-0 z-30 flex overflow-y-auto bg-royal-900/60 p-[2%] pt-[7%]">
            <bla-rewards-panel class="m-auto" [checkpoint]="cp" [results]="store.results()" [leaderboard]="live() ? (liveHost?.leaderboard() ?? []) : null" (continue)="completed.emit()" />
          </div>
        }
      }
    </div>
  `,
  styles: `
    .clue-step {
      position: absolute;
      right: -0.4cqw;
      top: -0.4cqw;
      display: grid;
      place-items: center;
      width: 1.9cqw;
      height: 1.9cqw;
      border-radius: 9999px;
      font-weight: 900;
      font-size: 1.1cqw;
      color: #fff;
      background: #5b2bb0;
      box-shadow: 0 0 0 0.18cqw #ffe27a, 0 0.2cqw 0.4cqw rgb(0 0 0 / 0.4);
    }
    :host {
      container-type: size;
    }
    .stage {
      width: min(100cqw, calc(100cqh * 1672 / 941));
      aspect-ratio: 1672 / 941;
      container-type: inline-size;
    }
    .stage--enter {
      animation: stage-in 0.7s cubic-bezier(0.2, 0.8, 0.2, 1);
    }
    @keyframes stage-in {
      from {
        transform: scale(1.12);
        opacity: 0;
        filter: blur(6px);
      }
    }
    .arrival {
      animation: fade-in 0.5s ease-out;
    }
    @keyframes fade-in {
      from {
        opacity: 0;
      }
    }
    .presenter {
      filter: drop-shadow(0 0.4cqw 0.3cqw rgb(0 0 0 / 0.35));
      transform-origin: bottom center;
      animation: breathe 3.2s ease-in-out infinite;
    }
    @keyframes breathe {
      50% {
        transform: scaleY(1.012);
      }
    }
    .clue {
      width: 5cqw;
      height: 5cqw;
      min-width: 44px;
      min-height: 44px;
      display: grid;
      place-items: center;
    }
    .clue > * {
      grid-area: 1 / 1;
    }
    .clue-ring {
      width: 160%;
      max-width: none;
      opacity: 0.85;
      animation: ring 1.8s ease-in-out infinite;
      pointer-events: none;
    }
    .clue-icon {
      width: 78%;
      height: 78%;
      object-fit: contain;
      filter: drop-shadow(0 0 6px rgb(255 226 122 / 0.95));
      animation: float-soft 2.4s ease-in-out infinite;
      transition: transform 160ms;
    }
    .clue:hover .clue-icon {
      transform: scale(1.18);
    }
    .clue--painted {
      width: 9cqw;
      height: 9cqw;
    }
    .clue--painted .clue-ring {
      width: 120%;
    }
    .clue--found .clue-ring {
      opacity: 0.25;
      animation: none;
    }
    .clue--found .clue-icon {
      animation: none;
      filter: drop-shadow(0 2px 2px rgb(0 0 0 / 0.4));
    }
    .clue-check {
      width: 40%;
      justify-self: end;
      align-self: start;
      transform: translate(30%, -30%);
    }
    .clue-label {
      align-self: end;
      transform: translateY(115%);
      white-space: nowrap;
      padding: 0.1cqw 0.7cqw;
      border-radius: 999px;
      background: rgb(58 31 13 / 0.8);
      color: #fff8e6;
      font-weight: 800;
      font-size: max(11px, 0.95cqw);
    }
    @keyframes ring {
      50% {
        transform: scale(1.15);
        opacity: 0.5;
      }
    }
    .clue-panel {
      padding: 1cqw 1.2cqw;
    }
    .clue-panel--floating {
      padding: 2.6cqw 3cqw;
    }
    .pop {
      animation: pop 0.35s cubic-bezier(0.2, 1.4, 0.4, 1);
    }
    @keyframes pop {
      from {
        transform: scale(0.85);
        opacity: 0;
      }
    }
    .bubble {
      transform: translate(-10%, -130%);
      pointer-events: none;
      padding: 0.5cqw 1.1cqw;
      border-radius: 1.2cqw;
      background: #fff;
      color: #3b1d6e;
      font-family: var(--font-display);
      font-size: 1.4cqw;
      box-shadow: 0 0.3cqw 0 rgb(0 0 0 / 0.2);
      animation: pop 0.35s cubic-bezier(0.2, 1.4, 0.4, 1);
      white-space: nowrap;
    }
    .bubble::after {
      content: '';
      position: absolute;
      left: 12%;
      bottom: -0.9cqw;
      border: 0.6cqw solid transparent;
      border-top-color: #fff;
    }
  `,
})
export class CheckpointSceneComponent {
  readonly checkpoint = input.required<CheckpointConfig>();
  /** Live session: questions are played on the participants' phones. */
  readonly live = input(false);
  protected readonly liveHost = inject(HostSessionStore, { optional: true });
  readonly exit = output<void>();
  readonly completed = output<void>();

  protected readonly store = inject(CheckpointStore);
  protected readonly motion = inject(MotionPreference);
  private readonly audio = inject(AudioStore);
  protected readonly gameIndex = signal(0);
  protected readonly pct = pct;
  protected readonly steps = [
    { id: 'explore', label: 'Explore' },
    { id: 'minigame', label: 'Play' },
    { id: 'rewards', label: 'Rewards' },
  ] as const;

  /** Clues in presenter order (step 1 first). */
  protected readonly clues = computed(() => [...this.checkpoint().clues].sort((a, b) => (a.step ?? 99) - (b.step ?? 99)));

  protected readonly sceneSrc = computed(() => {
    const id = this.checkpoint().environment.sceneAssetId;
    return id ? assetById(id).path : '';
  });

  /** Main mini-game, then secondary ones, then a listening round built from the remaining questions. */
  protected readonly games = computed<MiniGameConfig[]>(() => {
    const cp = this.checkpoint();
    // Each play shows a random subset of the bank (up to 3 main + 2 secondary; a live host picks 0–5), stable for this tab so a reload keeps the same questions.
    const total = this.live() ? this.liveHost?.snapshot()?.settings.questionsPerCheckpoint : undefined;
    const per = questionsPerPlay(total);
    if (per.main + per.secondary === 0) return [];
    const pick = (g: MiniGameConfig): MiniGameConfig => ({
      ...g,
      questionIds: seededShuffle(g.questionIds, playSeed(cp.id, g.id)).slice(0, g.role === 'main' ? per.main : per.secondary),
    });
    const ordered = [...cp.miniGames].sort((a, b) => (a.role === b.role ? 0 : a.role === 'main' ? -1 : 1)).map(pick);
    const banked = new Set(cp.miniGames.flatMap((g) => g.questionIds));
    const listening = cp.questionIds.filter((id) => !banked.has(id));
    if (listening.length)
      ordered.push({ id: `${cp.id}-listening`, type: 'multiple-choice', title: 'Listening Challenge', description: `What did John say about this dream?`, questionIds: listening, role: 'secondary' });
    return ordered.filter((g) => g.questionIds.length > 0);
  });

  constructor() {
    // Leaving the checkpoint any way except a page reload (which never destroys components) ends the visit.
    inject(DestroyRef).onDestroy(() => endVisit(this.checkpoint().id));
    effect(() => {
      const cp = this.checkpoint();
      untracked(() => {
        this.store.load(cp);
        this.gameIndex.set(0);
      });
    });
    let t: ReturnType<typeof setTimeout> | undefined;
    effect(() => {
      if (this.store.step() === 'arrival') t = setTimeout(() => this.startExploring(), this.motion.reduced() ? 300 : 2600);
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(t));
  }

  /** A growing card stops before the story panel (bottom-right) or the clue counter / Play button (bottom), then scrolls. */
  protected panelMax(b: { x: number; y: number }): string {
    const limit = b.x / 1672 > 0.55 ? 66 : 84; // right: story panel; elsewhere: clue counter and Play button
    return `${Math.max(20, limit - (b.y / 941) * 100)}%`;
  }

  protected x(c: InteractiveClue): string {
    return pct(c.position.x, 1672);
  }
  protected y(c: InteractiveClue): string {
    return pct(c.position.y, 941);
  }

  protected clueIcon(c: InteractiveClue): string {
    if (c.painted) return '/assets/ui/effects/sparkle.png';
    return c.pendingAsset ? '/assets/ui/indicators/question.png' : assetById(c.assetId).path;
  }

  protected startExploring(): void {
    if (this.store.step() === 'arrival') this.store.step.set('explore');
  }

  protected reveal(c: InteractiveClue): void {
    if (this.store.step() !== 'explore') return;
    this.audio.play(this.store.revealed().has(c.id) ? 'tap' : 'reveal');
    this.store.reveal(c);
  }

  protected startGames(): void {
    this.audio.play('whoosh');
    this.store.focusedClueId.set(null);
    this.gameIndex.set(0);
    if (!this.games().length) {
      // No questions this session: straight to the rewards.
      this.audio.play('chest');
      endVisit(this.checkpoint().id);
      this.store.step.set('rewards');
      return;
    }
    this.store.step.set('minigame');
  }

  protected questionsFor(g: MiniGameConfig): QuestionDefinition[] {
    return g.questionIds.map((id) => QUESTIONS_BY_ID.get(id)).filter((q): q is QuestionDefinition => !!q);
  }

  protected gameFinished(r: MiniGameResult): void {
    this.store.addResult(r);
    if (this.gameIndex() + 1 < this.games().length) this.gameIndex.update((i) => i + 1);
    else {
      this.audio.play('chest');
      endVisit(this.checkpoint().id);
      this.store.step.set('rewards');
    }
  }

  /** Back to the map from the top bar: the next visit draws new questions. */
  protected leave(): void {
    endVisit(this.checkpoint().id);
    this.exit.emit();
  }

  protected escape(): void {
    if (this.store.step() === 'explore' || this.store.step() === 'arrival') {
      endVisit(this.checkpoint().id);
      this.exit.emit();
    }
  }
}
