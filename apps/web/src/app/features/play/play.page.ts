import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BUCKET_LIST_WORLD, assetById, johnFace, questionsPerPlay } from '@bla/adventure-config';
import { avatarUrl } from '@bla/contracts';
import type { RewardConfig } from '@bla/game-models';
import { LiveSocket } from '../../core/websocket/live-socket.service';
import { AudioStore } from '../../stores/audio.store';
import { PlayerSessionStore } from '../live/player-session.store';
import { ChoicePadComponent } from '../live/choice-pad.component';
import { MiniGameProgressComponent } from '../live/mini-game-progress.component';
import { DrumKitComponent } from '../live/drum-kit.component';
import { HouseBuildComponent } from '../live/house-build.component';
import { RatingFormComponent } from '../live/rating-form.component';
import { DreamSceneComponent, type DreamSceneType } from '../live/dream-scene.component';
import { type FeedbackInput, type Lifeline, PRIZE_LADDER } from '@bla/contracts';

const LETTERS = ['A', 'B', 'C', 'D'];
const COLORS = ['opt--blue', 'opt--green', 'opt--gold', 'opt--purple'];
const REWARDS = new Map<string, RewardConfig>(BUCKET_LIST_WORLD.checkpoints.flatMap((c) => c.rewards.map((r) => [r.id, r] as const)));

/**
 * The participant's phone: waiting room, answer pad, results, rewards and ranking.
 * Lightweight — no world assets, no Pixi.
 */
@Component({
  selector: 'bla-play-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ChoicePadComponent, MiniGameProgressComponent, DrumKitComponent, HouseBuildComponent, DreamSceneComponent, RatingFormComponent],
  providers: [LiveSocket, PlayerSessionStore],
  template: `
    <main class="relative flex min-h-dvh flex-col bg-royal-900 text-white">
      <img src="/assets/worlds/bucket-list/maps/panorama-path.webp" alt="" class="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35" />

      @switch (p.status()) {
        @case ('invalid') {
          <section class="relative m-auto parchment-framed max-w-sm px-10 py-10 text-center text-ink">
            <p class="font-display text-2xl text-royal-700">This phone isn't in this game.</p>
            <a routerLink="/join" class="game-btn game-btn--yellow mt-4">Join with a PIN</a>
          </section>
        }
        @case ('removed') {
          <section class="relative m-auto parchment-framed max-w-sm px-10 py-10 text-center text-ink">
            <p class="font-display text-2xl text-royal-700">The host removed you from the game.</p>
            <a routerLink="/join" class="game-btn game-btn--yellow mt-4">Join again</a>
          </section>
        }
        @case ('connecting') {
          <p class="relative m-auto font-display text-2xl" role="status">Connecting…</p>
        }
        @default {
          @if (p.self(); as me) {
            <!-- Header -->
            <header class="relative flex items-center gap-3 bg-royal-900/80 px-4 py-2 backdrop-blur">
              <img [src]="avatar(me.avatarId)" alt="" class="h-11 w-11" />
              <div class="min-w-0 flex-1">
                <p class="truncate font-display text-lg leading-tight">{{ me.displayName }}</p>
                <p class="text-xs font-bold text-gold-300">#{{ me.rank || '–' }} · {{ me.score }} pts @if (me.streak > 1) { · streak ×{{ me.streak }} }</p>
              </div>
              <button type="button" class="relative" (click)="showBag.set(!showBag())" [attr.aria-expanded]="showBag()" aria-label="My collectibles">
                <img src="/assets/rewards/collectibles/treasure-chest.png?v=3" alt="" class="h-10" />
                <span class="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-berry-500 px-1 text-xs font-bold">{{ me.inventory.length }}</span>
              </button>
              @if (!p.socket.connected()) {
                <span class="absolute inset-x-0 -bottom-6 bg-berry-500 py-0.5 text-center text-xs font-bold">Reconnecting…</span>
              }
            </header>

            @if (showBag()) {
              <section class="relative m-3 rounded-3xl bg-parchment-100 p-4 text-ink" aria-label="My collectibles">
                <h2 class="font-display text-xl text-royal-700">My collectibles</h2>
                <ul class="mt-2 grid grid-cols-3 gap-3">
                  @for (r of bag(); track r.id) {
                    <li class="flex flex-col items-center text-center">
                      <img [src]="r.src" alt="" class="h-12 object-contain" />
                      <span class="text-xs font-bold leading-tight">{{ r.title }}</span>
                    </li>
                  } @empty {
                    <li class="col-span-3 text-center font-bold">Answer questions to earn rewards!</li>
                  }
                </ul>
              </section>
            }

            @if (progressType(); as pt) {
              <div class="relative mx-3 mt-3 rounded-2xl bg-royal-900/80 px-3 py-2 backdrop-blur">
                <bla-mini-game-progress [type]="pt" [done]="me.checkpointCorrect" [steps]="progressSteps()" />
              </div>
            }
            @if (isFinal()) {
              <!-- Same numbers as the big screen: the ladder marks the question being played; the bank is what this player has won. -->
              <div class="relative mx-3 mt-3 flex items-center justify-between gap-3 rounded-2xl bg-[#061036] px-4 py-2 ring-2 ring-[#c9d6ff]">
                <div>
                  <p class="font-display text-lg leading-tight text-[#ffa133]">Question {{ finalLevel() }} / 15</p>
                  <p class="text-xs font-bold text-parchment-100">Worth {{ prize(finalLevel()) }} points</p>
                </div>
                <div class="text-right">
                  <p class="font-display text-xl leading-tight">+{{ me.finalPoints ?? 0 }} final pts</p>
                  <p class="text-xs font-bold text-parchment-100">{{ me.finalCorrect }} correct · total {{ me.score }}</p>
                </div>
              </div>
            }
            <div class="relative flex flex-1 flex-col p-4">
              @if (p.podium(); as podium) {
                <!-- Final -->
                <section class="m-auto w-full max-w-sm text-center">
                  <h2 class="font-display text-outline text-4xl text-gold-300">Final results</h2>
                  <ol class="mt-4 grid gap-2">
                    @for (e of podium; track e.participantId) {
                      <li class="flex items-center gap-3 rounded-2xl bg-parchment-100 px-4 py-2 text-ink" [class.ring-4]="e.participantId === me.id" [class.ring-gold-300]="e.participantId === me.id">
                        <span class="font-display text-2xl text-royal-700">{{ e.rank }}</span>
                        <img [src]="avatar(e.avatarId)" alt="" class="h-10" />
                        <span class="flex-1 text-left font-bold">{{ e.displayName }}</span>
                        <span class="font-display">{{ e.score }}</span>
                      </li>
                    }
                  </ol>
                  <p class="mt-4 font-bold">You finished #{{ me.rank }} with {{ me.score }} points.</p>
                  <bla-rating-form #rateForm class="mt-5 block" [done]="!!me.feedbackSent" (submitted)="rate($event, rateForm)" />
                </section>
              } @else if (p.question(); as q) {
                @if (p.result(); as r) {
                  <!-- Result -->
                  <section class="m-auto w-full max-w-sm text-center" aria-live="assertive">
                    @if (padTheme() === 'rhythm') {
                      <bla-drum-kit class="mx-auto h-36 w-52" [playing]="r.correct" />
                    } @else if (padTheme() === 'house-builder') {
                      <bla-house-build class="mx-auto h-36 w-56" [stage]="houseParts()" [building]="r.correct" />
                    } @else if (sceneType(); as st) {
                      <bla-dream-scene class="mx-auto h-36 w-60" [type]="st" [count]="houseParts()" [active]="r.correct" />
                    } @else {
                      <img [src]="face(r.correct ? 'laugh' : r.answered ? 'surprised' : 'thinking')" alt="" class="mx-auto h-32 w-32 rounded-3xl shadow-xl" />
                    }
                    <p class="mt-4 font-display text-4xl" [class]="r.correct ? 'text-leaf-500' : 'text-berry-500'">
                      @if (!r.graded) {
                        Thanks!
                      } @else if (r.correct) {
                        <img src="/assets/ui/indicators/check.png" alt="" class="inline h-10" /> Correct!
                      } @else if (r.answered) {
                        ✗ Incorrect
                      } @else {
                        Time's up
                      }
                    </p>
                    <p class="mt-1 font-display text-3xl text-gold-300">+{{ r.gained }}</p>
                    <p class="mt-3 font-bold">You're #{{ r.rank }} · {{ r.score }} points</p>
                    @if (p.reveal(); as rv) {
                      <p class="mt-4 rounded-2xl bg-parchment-100/95 p-3 text-left text-sm font-bold text-ink">{{ rv.explanation }}</p>
                    }
                  </section>
                } @else if (p.answered()) {
                  <section class="m-auto text-center" role="status">
                    @if (padTheme() === 'rhythm') {
                      <bla-drum-kit class="mx-auto h-36 w-52" [playing]="true" />
                      <p class="mt-2 font-display text-3xl">Beat locked in! 🥁</p>
                    } @else if (padTheme() === 'house-builder') {
                      <bla-house-build class="mx-auto h-36 w-56" [stage]="houseParts()" [building]="true" />
                      <p class="mt-2 font-display text-3xl">Brick placed! 🔨</p>
                    } @else if (sceneType(); as st) {
                      <bla-dream-scene class="mx-auto h-36 w-60" [type]="st" [count]="houseParts()" [active]="true" />
                      <p class="mt-2 font-display text-3xl">Answer locked in!</p>
                    } @else {
                      <img [src]="face('wink')" alt="" class="mx-auto h-28 w-28 rounded-3xl shadow-xl" />
                      <p class="mt-4 font-display text-3xl">Answer locked in!</p>
                    }
                    <p class="font-bold text-parchment-100">Look at the big screen…</p>
                  </section>
                } @else {
                  <!-- Answer pad -->
                  <section class="flex flex-1 flex-col gap-3" aria-labelledby="pq">
                    <div class="h-2 overflow-hidden rounded-full bg-white/20" role="timer" [attr.aria-label]="remaining() + ' seconds left'">
                      <div class="h-full rounded-full transition-[width] duration-300" [class]="remaining() <= 5 ? 'bg-berry-500' : 'bg-leaf-500'" [style.width.%]="timePct()"></div>
                    </div>
                    <p class="text-center text-xs font-bold text-gold-300">Question {{ q.index + 1 }} of {{ q.count }} · {{ remaining() }}s</p>
                    @if (padTheme() !== 'dialogue') {
                      <h1 id="pq" class="rounded-3xl p-4 text-center font-display text-2xl leading-snug" [class]="q.final ? 'bg-[#061036] text-white ring-2 ring-[#c9d6ff] shadow-[0_0_18px_rgb(90_140_255/0.5)]' : 'bg-parchment-100 text-ink'">{{ q.text }}</h1>
                    } @else {
                      <h1 id="pq" class="sr-only">{{ q.text }}</h1>
                    }

                    @if (q.options.length) {
                      @if (q.final) {
                        <div class="flex justify-center gap-2" role="group" aria-label="Lifelines">
                          @for (l of enabledLifelines(); track l.id) {
                            <button type="button" class="lifeline" [disabled]="me.lifelinesUsed.includes(l.id)" (click)="p.useLifeline(l.id)" [attr.aria-label]="l.label + (me.lifelinesUsed.includes(l.id) ? ' (used)' : '')">{{ l.short }}</button>
                          }
                        </div>
                        @if (p.poll(); as poll) {
                          <p class="text-center text-xs font-bold text-gold-300">Audience poll: {{ poll.votes }} vote{{ poll.votes === 1 ? '' : 's' }} so far</p>
                        }
                      }
                      <bla-choice-pad [question]="q" [theme]="padTheme()" [removed]="p.removedOptions()" [poll]="p.poll()" (choose)="choose($event)" />
                      @if (p.answerError(); as err) {
                        <p class="rounded-2xl bg-berry-500 px-3 py-2 text-center text-sm font-bold" role="alert">
                          {{ err === 'TOO_LATE' ? "Time's up for this question." : "Your answer didn't go through (" + err + '). Tap it again.' }}
                        </p>
                      }
                    } @else if (q.buckets?.length) {
                      <div class="mx-auto flex w-full max-w-3xl flex-col gap-3">
                        <ol class="flex flex-col gap-3">
                          @for (item of q.tokens; track item; let n = $index) {
                            <li class="sort-card" [class.sort-card--done]="buckets()[item]" [style.--tone]="buckets()[item] ? toneOf(q.buckets, buckets()[item]) : null">
                              <div class="flex items-start gap-3">
                                <span class="sort-num" aria-hidden="true">{{ buckets()[item] ? '✓' : n + 1 }}</span>
                                <p class="flex-1 pt-0.5 text-lg font-bold leading-snug">“{{ item }}”</p>
                              </div>
                              <div class="mt-3 grid gap-2" [style.grid-template-columns]="'repeat(auto-fit, minmax(' + (q.buckets.length > 2 ? 9 : 7) + 'rem, 1fr))'" role="radiogroup" [attr.aria-label]="item">
                                @for (b of q.buckets; track b.id; let bi = $index) {
                                  <button type="button" role="radio" class="bucket" [style.--tone]="tones[bi % tones.length]" [attr.aria-checked]="buckets()[item] === b.id" [class.bucket--on]="buckets()[item] === b.id" (click)="pick(item, b.id)">
                                    <span class="bucket-dot" aria-hidden="true"></span>{{ b.label }}
                                  </button>
                                }
                              </div>
                            </li>
                          }
                        </ol>
                        <p class="text-center text-sm font-bold text-gold-300" aria-live="polite">{{ sortedCount() }} / {{ q.tokens?.length }} sorted</p>
                        <button type="button" class="game-btn game-btn--green" [disabled]="!bucketsDone()" (click)="submitBuckets()">Send answer</button>
                      </div>
                    } @else if (q.tokens?.length) {
                      <div class="min-h-24 rounded-3xl border-4 border-dashed border-gold-300/70 bg-parchment-100/90 p-3" aria-label="Your sentence">
                        <div class="flex flex-wrap justify-center gap-2">
                          @for (t of placed(); track t.i) {
                            <button type="button" class="tile tile--placed" (click)="unplace(t.i)" [attr.aria-label]="t.text + ', remove'">{{ t.text }}</button>
                          } @empty {
                            <span class="py-4 font-bold text-wood-500">Tap the words in order</span>
                          }
                        </div>
                      </div>
                      <div class="flex flex-wrap justify-center gap-2" aria-label="Words">
                        @for (t of pool(); track t.i) {
                          <button type="button" class="tile" (click)="place(t.i)" [attr.aria-label]="t.text + ', add'">{{ t.text }}</button>
                        }
                      </div>
                      <div class="mt-auto flex gap-3">
                        <button type="button" class="game-btn game-btn--gray flex-1" [disabled]="!placed().length" (click)="order.set([])">Clear</button>
                        <button type="button" class="game-btn game-btn--green flex-1" [disabled]="pool().length > 0" (click)="submitOrder()">Send</button>
                      </div>
                    }
                  </section>
                }
              } @else if (p.snapshot()?.feedbackOpen) {
                <!-- The host asked for ratings (or the game ended): shown again after a reload too -->
                <section class="m-auto w-full max-w-sm text-center">
                  <bla-rating-form #openRate class="block" [done]="!!me.feedbackSent" (submitted)="rate($event, openRate)" />
                </section>
              } @else if (p.rewards().length) {
                <section class="m-auto w-full max-w-sm text-center">
                  <img src="/assets/rewards/collectibles/treasure-chest.png?v=3" alt="" class="mx-auto h-32" />
                  <h2 class="ribbon font-display text-outline -mt-5 text-4xl text-gold-300">Rewards!</h2>
                  <ul class="mt-3 grid grid-cols-2 gap-3">
                    @for (r of newRewards(); track r.id) {
                      <li class="flex flex-col items-center rounded-2xl bg-parchment-100 p-3 text-ink">
                        <img [src]="r.src" alt="" class="h-14 object-contain" />
                        <span class="font-display text-royal-700">{{ r.title }}</span>
                      </li>
                    }
                  </ul>
                  <p class="mt-3 font-bold">You're #{{ me.rank }} · {{ me.score }} points</p>
                  <button type="button" class="game-btn game-btn--purple mt-4" (click)="p.rewards.set([])">OK</button>
                </section>
              } @else {
                <!-- Waiting -->
                <section class="m-auto flex w-full max-w-sm flex-col items-center text-center">
                  <img [src]="avatar(me.avatarId)" alt="" class="h-36 w-36 animate-float-soft drop-shadow-2xl" />
                  <p class="mt-3 font-display text-3xl">{{ waitingTitle() }}</p>
                  <p class="mt-1 font-bold text-parchment-100">{{ waitingText() }}</p>
                  @if (p.snapshot()?.phase === 'LOBBY') {
                    <button type="button" class="game-btn mt-6 min-w-56" [class]="ready() ? 'game-btn--green' : 'game-btn--yellow'" [attr.aria-pressed]="ready()" (click)="toggleReady()">
                      {{ ready() ? '✓ Ready!' : "I'm ready" }}
                    </button>
                  }
                </section>
              }
            </div>
          }
        }
      }
    </main>
  `,
  styles: `
    .lifeline {
      min-width: 4.2rem;
      padding: 0.45rem 0.8rem;
      border-radius: 9999px;
      font-family: var(--font-display);
      color: #12062e;
      background: linear-gradient(#ffe27a, #f7b928);
      box-shadow: inset 0 -3px 0 rgb(0 0 0 / 0.2);
    }
    .lifeline:disabled {
      background: #555;
      color: #aaa;
      text-decoration: line-through;
    }
    .opt {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      min-height: 4.5rem;
      padding: 0.75rem 1rem;
      border-radius: 1.25rem;
      color: #fff;
      font-weight: 800;
      font-size: 1.15rem;
      text-shadow: 0 1px 0 rgb(0 0 0 / 0.35);
      box-shadow: inset 0 -6px 0 rgb(0 0 0 / 0.22), 0 3px 6px rgb(0 0 0 / 0.3);
    }
    .opt:active {
      transform: scale(0.97);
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
    .opt-letter {
      display: grid;
      place-items: center;
      height: 2.4rem;
      width: 2.4rem;
      flex-shrink: 0;
      border-radius: 9999px;
      background: #fff;
      color: #3b1d6e;
      font-family: var(--font-display);
      text-shadow: none;
    }
    .tile {
      min-height: 3rem;
      padding: 0.35rem 1rem 0.5rem;
      font-family: var(--font-display);
      font-size: 1.3rem;
      color: #fff8e6;
      /* CSS wood (crisp on phones' high-DPI screens) */
      background: linear-gradient(180deg, #b06a2f, #8a4b1f 55%, #6e3a17);
      border-radius: 0.7rem;
      box-shadow: inset 0 2px 0 rgb(255 210 150 / 0.45), inset 0 -3px 0 rgb(0 0 0 / 0.25), 0 0 0 2px #3d1f0b, 0 3px 6px rgb(0 0 0 / 0.3);
      text-shadow: 0 2px 0 rgb(0 0 0 / 0.4);
    }
    .tile--placed {
      filter: brightness(1.15);
    }
    .sort-card {
      --tone: #9a5a26;
      border-radius: 1.25rem;
      padding: 0.9rem 1rem 1rem;
      color: var(--color-ink, #3b2413);
      background: linear-gradient(#fbf0d6, #f3e0b4);
      box-shadow: inset 0 0 0 2px rgb(154 90 38 / 0.35), inset 6px 0 0 var(--tone), 0 4px 10px rgb(0 0 0 / 0.25);
      transition: box-shadow 0.2s;
    }
    .sort-num {
      display: grid;
      place-items: center;
      flex: none;
      width: 2rem;
      height: 2rem;
      border-radius: 9999px;
      font-weight: 900;
      color: #fff;
      background: var(--tone);
      box-shadow: inset 0 -2px 0 rgb(0 0 0 / 0.25);
    }
    .bucket {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0.5rem;
      min-height: 3rem;
      padding: 0.5rem 0.8rem;
      border-radius: 0.9rem;
      font-weight: 800;
      line-height: 1.15;
      text-align: center;
      color: #3b2413;
      background: #fff;
      box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--tone) 55%, transparent), 0 3px 0 color-mix(in srgb, var(--tone) 45%, #3b2413);
      transition: transform 0.1s, background 0.15s;
    }
    .bucket:active {
      transform: translateY(2px);
    }
    .bucket-dot {
      flex: none;
      width: 0.8rem;
      height: 0.8rem;
      border-radius: 9999px;
      background: var(--tone);
    }
    .bucket--on {
      color: #fff;
      background: var(--tone);
      box-shadow: inset 0 0 0 2px rgb(255 255 255 / 0.5), 0 3px 0 color-mix(in srgb, var(--tone) 60%, #000);
      text-shadow: 0 1px 0 rgb(0 0 0 / 0.3);
    }
    .bucket--on .bucket-dot {
      background: #fff;
    }
  `,
})
export class PlayPage {
  readonly sessionId = input.required<string>();
  protected readonly p = inject(PlayerSessionStore);
  private readonly audio = inject(AudioStore);
  protected readonly letters = LETTERS;
  protected readonly colors = COLORS;
  protected readonly avatar = avatarUrl;
  protected readonly showBag = signal(false);
  protected readonly lifelines: { id: Lifeline; short: string; label: string }[] = [
    { id: 'fifty-fifty', short: '50:50', label: 'Fifty-fifty' },
    { id: 'audience-poll', short: 'Poll', label: 'Audience poll' },
    { id: 'extra-time', short: '+15s', label: 'Extra time' },
  ];
  protected readonly enabledLifelines = computed(() => this.lifelines.filter((l) => this.p.snapshot()?.settings.lifelines[l.id] ?? true));
  private readonly checkpoint = computed(() => BUCKET_LIST_WORLD.checkpoints.find((c) => c.id === this.p.snapshot()?.currentCheckpointId) ?? null);
  /** The ladder rung being played (the big screen highlights the same one). */
  protected readonly finalLevel = computed(() => {
    const q = this.p.question();
    return q?.final ? q.index + 1 : Math.min(15, (this.p.self()?.finalCorrect ?? 0) + 1);
  });
  protected readonly isFinal = computed(() => !!this.checkpoint()?.isFinal);
  /** The checkpoint's main mini-game drives the themed progress for every question in it. */
  protected readonly progressType = computed(() => {
    const cp = this.checkpoint();
    return cp && !cp.isFinal ? (cp.miniGames.find((g) => g.role === 'main')?.type ?? null) : null;
  });
  /** Questions played at this checkpoint (a random subset of its bank). */
  protected readonly progressSteps = computed(() => {
    if (!this.checkpoint()) return 1;
    const per = questionsPerPlay(this.p.snapshot()?.settings.questionsPerCheckpoint);
    return Math.max(1, per.main + per.secondary);
  });
  protected readonly sceneType = computed<DreamSceneType | null>(() => {
    const t = this.padTheme();
    return t === 'cattle-collector' || t === 'passport-collector' || t === 'sentence-builder' ? t : null;
  });
  /** Summer House parts this player has built (one per correct answer, max 5). */
  protected readonly houseParts = computed(() => Math.min(5, this.p.self()?.checkpointCorrect ?? 0));
  protected readonly padTheme = computed(() => {
    const q = this.p.question();
    if (!q) return 'classic';
    if (q.final) return 'millionaire';
    // Only questions of the main game use its theme; secondary/listening questions stay classic.
    const main = this.checkpoint()?.miniGames.find((g) => g.role === 'main');
    return main?.questionIds.includes(q.id) ? q.miniGame : 'classic';
  });
  protected prize(level: number): string {
    return level ? PRIZE_LADDER[Math.min(level, 15) - 1].toLocaleString('en-US') : '0';
  }
  protected readonly ready = signal(false);
  protected readonly remaining = signal(0);
  protected readonly order = signal<number[]>([]);
  protected readonly buckets = signal<Record<string, string>>({});

  protected readonly tokens = computed(() => (this.p.question()?.tokens ?? []).map((text, i) => ({ text, i })));
  protected readonly placed = computed(() => this.order().map((i) => this.tokens()[i]).filter(Boolean));
  protected readonly pool = computed(() => this.tokens().filter((t) => !this.order().includes(t.i)));
  /** One colour per category (green, amber, blue, purple), also used to tint the sorted card. */
  protected readonly tones = ['#2f9e44', '#e08a00', '#1c7ed6', '#7048e8'];
  protected readonly sortedCount = computed(() => (this.p.question()?.tokens ?? []).filter((t) => this.buckets()[t]).length);
  protected toneOf(list: readonly { id: string }[], id: string): string {
    return this.tones[Math.max(0, list.findIndex((b) => b.id === id)) % this.tones.length];
  }
  protected readonly bucketsDone = computed(() => (this.p.question()?.tokens ?? []).every((t) => this.buckets()[t]));
  protected readonly timePct = computed(() => {
    const q = this.p.question();
    return q ? Math.min(100, (this.remaining() * 1000 * 100) / Math.max(1, q.deadline - q.startedAt)) : 0;
  });
  protected readonly bag = computed(() => this.toRewards(this.p.self()?.inventory ?? []).filter((r) => r.kind === 'collectible'));
  protected readonly newRewards = computed(() => this.toRewards(this.p.rewards()));
  protected readonly waitingTitle = computed(() => (this.p.snapshot()?.phase === 'LOBBY' ? "You're in!" : 'Watch the big screen'));
  protected readonly waitingText = computed(() => {
    const snap = this.p.snapshot();
    const cp = BUCKET_LIST_WORLD.checkpoints.find((c) => c.id === snap?.currentCheckpointId);
    if (snap?.phase === 'LOBBY') return 'John will start the adventure soon.';
    return cp ? `John is telling you about: ${cp.title}. Listen — there will be questions!` : 'John is traveling to the next dream…';
  });
  private readonly outfit = computed(() => BUCKET_LIST_WORLD.checkpoints.find((c) => c.id === this.p.snapshot()?.currentCheckpointId)?.characterOutfit ?? 'formal');

  constructor() {
    effect(() => {
      const id = this.sessionId();
      untracked(() => this.p.start(id));
    });
    // Reset local pad state for each new question.
    effect(() => {
      this.p.question();
      untracked(() => {
        this.order.set([]);
        this.buckets.set({});
      });
    });
    effect(() => {
      const r = this.p.result();
      if (r) untracked(() => this.audio.play(r.correct ? 'correct' : 'wrong'));
    });
    const t = setInterval(() => {
      const q = this.p.question();
      if (q) this.remaining.set(Math.max(0, Math.ceil(((this.p.personalDeadline() ?? q.deadline) - this.p.socket.serverNow()) / 1000)));
    }, 250);
    inject(DestroyRef).onDestroy(() => clearInterval(t));
  }

  protected face(e: Parameters<typeof johnFace>[0]): string {
    return johnFace(e, this.outfit());
  }

  protected async rate(input: FeedbackInput, form: RatingFormComponent): Promise<void> {
    form.sending.set(true);
    form.markSent(await this.p.sendFeedback(input));
  }

  protected choose(optionId: string): void {
    void this.p.answer({ kind: 'choice', optionId });
  }
  protected place(i: number): void {
    this.order.update((o) => [...o, i]);
  }
  protected unplace(i: number): void {
    this.order.update((o) => o.filter((x) => x !== i));
  }
  protected submitOrder(): void {
    void this.p.answer({ kind: 'order', tokens: this.placed().map((t) => t.text) });
  }
  protected pick(item: string, bucket: string): void {
    this.buckets.update((b) => ({ ...b, [item]: bucket }));
  }
  protected submitBuckets(): void {
    void this.p.answer({ kind: 'buckets', map: this.buckets() });
  }
  protected async toggleReady(): Promise<void> {
    this.ready.update((r) => !r);
    await this.p.setReady(this.ready());
  }

  private toRewards(ids: readonly string[]) {
    return ids
      .map((id) => REWARDS.get(id))
      .filter((r): r is RewardConfig => !!r)
      .map((r) => ({ ...r, src: assetById(r.assetId).path }));
  }
}
