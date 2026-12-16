import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, output, signal, untracked } from '@angular/core';
import { type LeaderboardEntry, PRIZE_LADDER, avatarUrl } from '@bla/contracts';
import { AudioStore } from '../../stores/audio.store';
import { HostSessionStore } from './host-session.store';
import { FeedbackSummaryComponent } from './feedback-summary.component';
import { RouterLink } from '@angular/router';

const LETTERS = ['A', 'B', 'C', 'D'];
/** Music supplied by the presenter: intro before the final, a suspense bed under each question. */
const INTRO = '/assets/audio/final/intro.mp3';
const QUESTION_BED = '/assets/audio/final/question.mp3';

/**
 * Final competition, inspired by quiz-show finals but with original visuals and sounds:
 * 15 questions of rising difficulty, a points ladder (question n = 50 × n points), lifelines on the phones,
 * nobody is eliminated, and a winner podium at the end.
 */
@Component({
  selector: 'bla-millionaire-host',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FeedbackSummaryComponent, RouterLink],
  host: { class: 'absolute inset-0 z-30 block overflow-hidden' },
  template: `
    <img src="/assets/checkpoints/millionaire-arena/approach.webp" alt="" class="absolute inset-0 h-full w-full object-cover" />
    <div class="arena absolute inset-0"></div>
    <span class="beam beam-1"></span><span class="beam beam-2"></span><span class="beam beam-3"></span>

    @if (podium(); as top) {
      <!-- Winner podium -->
      <section class="relative flex h-full flex-col items-center justify-center text-white" aria-labelledby="podium-title">
        <!-- CSS fireworks (the ~70px bitmap effects looked blurry on the big screen) -->
        <span class="fw fw--blue absolute left-[10%] top-[8%] aspect-square h-[24%]" aria-hidden="true"></span>
        <span class="fw fw--pink absolute right-[10%] top-[12%] aspect-square h-[26%]" style="animation-delay: 0.4s" aria-hidden="true"></span>
        <span class="fw fw--gold absolute left-[46%] top-[2%] aspect-square h-[18%]" style="animation-delay: 0.9s" aria-hidden="true"></span>
        <img src="/assets/rewards/collectibles/champion-trophy.png?v=2" alt="" class="h-[18%] drop-shadow-2xl" />
        <h2 id="podium-title" class="font-display text-outline text-[3.4cqw] text-gold-300">Millionaire Challenge — Final Results</h2>
        @if (top[0]; as w) {
          <p class="winner mt-2 rounded-full bg-royal-700 px-[3cqw] py-[0.6cqw] font-display text-[2.6cqw] ring-4 ring-gold-500">Winner: {{ w.displayName }}</p>
        }
        <ol class="mt-[2cqw] flex items-end gap-[1.5cqw]" aria-label="Podium">
          @for (slot of podiumOrder(); track slot.e.participantId) {
            <li class="flex flex-col items-center">
              <img [src]="avatar(slot.e.avatarId)" alt="" class="h-[7cqw] drop-shadow-xl" [class.animate-float-soft]="slot.e.rank === 1" />
              <span class="font-display text-[1.6cqw]">{{ slot.e.displayName }}</span>
              <div class="podium grid w-[12cqw] place-items-start justify-center rounded-t-[1cqw] pt-[0.6cqw] font-display text-[3cqw]" [class]="slot.cls" [style.height.cqw]="slot.h">
                {{ slot.e.rank }}
                <span class="text-[1.2cqw]">{{ slot.e.score }} pts</span>
              </div>
            </li>
          }
        </ol>
        <div class="mt-[2cqw] flex flex-wrap justify-center gap-[1cqw]">
          <button type="button" class="game-btn game-btn--purple" (click)="host.openFeedback()">⭐ Ask for feedback</button>
          <a class="game-btn game-btn--green" [routerLink]="['/host', host.snapshot()?.sessionId, 'feedback']" target="_blank" rel="noopener">📋 Read all feedback</a>
          <button type="button" class="game-btn game-btn--yellow" (click)="closed.emit()">Back to the map</button>
        </div>
        <bla-feedback-summary class="absolute left-[2%] top-[40%] w-[26cqw]" [f]="host.feedback()" />
      </section>
    } @else {
      <div class="relative grid h-full grid-cols-[1fr_19cqw] gap-[1.5cqw] p-[2cqw] pt-[5cqw] text-white">
        <section class="flex min-h-0 flex-col">
          <h2 class="title font-display text-[2.8cqw] leading-none">Millionaire Challenge</h2>
          <p class="text-[1.1cqw] font-bold text-parchment-100">Each level is worth 50 points more · nobody is eliminated · lifelines on your phone</p>

          @if (!ids().length) {
            <div class="m-auto text-center">
              <div class="halo mx-auto grid h-[18cqw] w-[18cqw] place-items-center rounded-full">
                <img src="/assets/rewards/collectibles/champion-trophy.png?v=2" alt="" class="h-[13cqw] drop-shadow-2xl" />
              </div>
              <p class="mt-[1cqw] text-[1.5cqw] font-bold">{{ host.connectedCount() }} players ready for 15 questions</p>
              <button type="button" class="game-btn game-btn--yellow mt-[1cqw] !text-[1.8cqw]" (click)="begin()">Start the final ▶</button>
              @if (error(); as e) {
                <p class="mt-2 font-bold text-berry-500" role="alert">{{ e }}</p>
              }
            </div>
          } @else if (!q()) {
            <div class="m-auto text-center">
              <p class="font-display text-[2.4cqw]">Question {{ index() + 1 }} · worth {{ prize(index() + 1) }} points</p>
              <button type="button" class="game-btn game-btn--green mt-[1cqw] !text-[1.8cqw]" (click)="send()">Send to phones ▶</button>
            </div>
          } @else {
            @let question = q()!;
            <div class="mt-[1.5cqw] flex items-center gap-[1.5cqw]">
              <span class="rounded-full bg-royal-900/80 px-[1.2cqw] py-[0.3cqw] font-display text-[1.4cqw] ring-2 ring-gold-500">Question {{ index() + 1 }} / 15</span>
              @if (!reveal()) {
                <span class="font-display text-[2.6cqw]" [class.text-berry-500]="remaining() <= 5" role="timer">{{ remaining() }}</span>
                <span class="font-bold">{{ host.answered() }}/{{ host.connectedCount() }} answered</span>
              }
            </div>
            <div class="rail mt-[1.2cqw]"><p class="qbox px-[4cqw] py-[1.6cqw] text-center font-display text-[2.1cqw] leading-snug">{{ question.text }}</p></div>
            <ul class="rails mt-[1.2cqw] grid grid-cols-2 gap-x-[2cqw] gap-y-[1cqw]">
              @for (o of question.options; track o.id; let i = $index) {
                @let isKey = reveal()?.answer?.kind === 'choice' && $any(reveal()!.answer).optionId === o.id;
                <li class="ans flex items-center gap-[0.8cqw] px-[2.4cqw] py-[1cqw] text-[1.4cqw] font-bold" [class.ans--key]="isKey" [class.opacity-40]="reveal() && !isKey">
                  <span class="font-display text-[#ffa133]">{{ letters[i] }}:</span>
                  <span class="flex-1">{{ o.text }}</span>
                  @if (reveal()) {
                    <span class="font-display">{{ reveal()!.distribution[o.id] ?? 0 }}</span>
                  }
                </li>
              }
            </ul>
            @if (reveal(); as r) {
              <p class="mt-[1cqw] rounded-[1cqw] bg-royal-900/80 px-[1.5cqw] py-[0.6cqw] text-[1.2cqw] font-bold">{{ r.explanation }}</p>
            }
            <div class="mt-auto flex justify-end gap-[1cqw] pt-[1cqw]">
              @if (!reveal()) {
                <button type="button" class="game-btn game-btn--purple" (click)="host.revealNow()">Reveal answer</button>
              } @else if (index() + 1 < ids().length) {
                <button type="button" class="game-btn game-btn--green" (click)="next()">Next question ▶</button>
              } @else {
                <button type="button" class="game-btn game-btn--yellow" (click)="finish()">Final results ▶</button>
              }
            </div>
          }
        </section>

        <!-- Prize ladder + top players -->
        <aside class="mt-[3.5cqw] flex min-h-0 flex-col gap-[0.8cqw]">
          <ol class="ladder flex flex-col-reverse rounded-[1cqw] p-[0.6cqw]" aria-label="Prize ladder">
            @for (p of ladder; track $index; let i = $index) {
              <li class="flex justify-between rounded-[0.5cqw] px-[0.8cqw] text-[1.05cqw] font-bold leading-[1.75]" [class.rung--now]="i === index() && ids().length" [class.rung--milestone]="(i + 1) % 5 === 0" [class.opacity-50]="i < index()">
                <span>{{ i + 1 }}</span><span>{{ p }} pts</span>
              </li>
            }
          </ol>
          <ol class="rounded-[1cqw] bg-royal-900/85 p-[0.6cqw]" aria-label="Leaders">
            <li class="flex items-center gap-[0.5cqw] pb-[0.2cqw] text-[0.8cqw] font-bold uppercase tracking-wide text-parchment-100/70" aria-hidden="true">
              <span class="flex-1 pl-[1.9cqw]">Player</span>
              <span class="w-[2.6cqw] text-right">Final</span>
              <span class="w-[3.4cqw] text-right">Total</span>
            </li>
            @for (e of top(); track e.participantId) {
              <li class="flex items-center gap-[0.5cqw] text-[1cqw] font-bold">
                <span class="w-[1.4cqw] text-gold-300">{{ e.rank }}</span>
                <img [src]="avatar(e.avatarId)" alt="" class="h-[1.8cqw]" />
                <span class="flex-1 truncate">{{ e.displayName }}</span>
                <span class="w-[2.6cqw] text-right text-[#ffa133]" [attr.aria-label]="(e.finalPoints ?? 0) + ' final points, ' + (e.finalCorrect ?? 0) + ' correct'">+{{ e.finalPoints ?? 0 }}</span>
                <span class="w-[3.4cqw] text-right" [attr.aria-label]="e.score + ' total points'">{{ e.score }}</span>
              </li>
            }
          </ol>
        </aside>
      </div>
    }
  `,
  styles: `
    :host {
      container-type: inline-size;
    }
    .arena {
      background:
        radial-gradient(ellipse 60% 35% at 50% 100%, rgb(90 140 255 / 0.45), transparent 70%),
        radial-gradient(ellipse 70% 50% at 50% 0%, rgb(80 60 200 / 0.5), transparent 70%),
        radial-gradient(circle at 50% 50%, rgb(8 18 66 / 0.88), rgb(2 4 22 / 0.98) 70%);
    }
    .beam {
      position: absolute;
      top: -10%;
      width: 16%;
      height: 120%;
      background: linear-gradient(rgb(170 200 255 / 0.22), transparent 70%);
      filter: blur(8px);
      transform-origin: top center;
      animation: sweep 7s ease-in-out infinite alternate;
    }
    .beam-1 {
      left: 8%;
    }
    .beam-2 {
      left: 42%;
      animation-delay: -2.3s;
    }
    .beam-3 {
      left: 76%;
      animation-delay: -4.6s;
    }
    @keyframes sweep {
      from {
        transform: rotate(-16deg);
      }
      to {
        transform: rotate(16deg);
      }
    }
    .title {
      color: #fff;
      text-shadow: 0 0 0.6cqw rgb(120 170 255 / 0.9), 0 0.2cqw 0 #0a1440;
    }
    .halo {
      background: radial-gradient(circle, rgb(120 170 255 / 0.45), transparent 65%);
      box-shadow: 0 0 0 0.3cqw rgb(200 215 255 / 0.5), 0 0 4cqw rgb(90 140 255 / 0.6);
      animation: glow 2.4s ease-in-out infinite alternate;
    }
    @keyframes glow {
      to {
        box-shadow: 0 0 0 0.3cqw rgb(220 230 255 / 0.8), 0 0 6cqw rgb(120 170 255 / 0.9);
      }
    }
    /* Silver-edged lozenges on a thin rail that runs across the stage. */
    .rail,
    .rails {
      background-repeat: no-repeat;
    }
    .rail {
      margin-inline: -2cqw;
      padding-inline: 2cqw;
      background-image: linear-gradient(90deg, transparent, #b9c8ff 12%, #b9c8ff 88%, transparent);
      background-size: 100% 0.22cqw;
      background-position: 0 50%;
    }
    .rails {
      margin-inline: -2cqw;
      padding-inline: 2cqw;
      background-image: linear-gradient(90deg, transparent, #b9c8ff 12%, #b9c8ff 88%, transparent), linear-gradient(90deg, transparent, #b9c8ff 12%, #b9c8ff 88%, transparent);
      background-size: 100% 0.22cqw, 100% 0.22cqw;
      background-position: 0 25%, 0 75%;
    }
    .qbox,
    .ans {
      border-radius: 9999px;
      background: radial-gradient(ellipse at 50% 0%, #1d3a9a, #061036 70%);
      box-shadow: inset 0 0 0 0.22cqw #c9d6ff, inset 0 0 1.2cqw rgb(120 160 255 / 0.5);
    }
    .qbox {
      border-radius: 2.5cqw;
    }
    .ans--key {
      background: linear-gradient(#5fd34a, #1f7a14);
      animation: flash 0.4s 3;
    }
    @keyframes flash {
      50% {
        filter: brightness(1.6);
      }
    }
    .ladder {
      background: linear-gradient(rgb(6 16 54 / 0.92), rgb(2 6 28 / 0.95));
      box-shadow: inset 0 0 0 0.15cqw rgb(185 200 255 / 0.6);
    }
    .rung--milestone {
      color: #fff;
    }
    .rung--now {
      background: linear-gradient(#ffb44d, #e57a00);
      color: #1a0b00;
    }
    .ladder li:not(.rung--milestone):not(.rung--now) {
      color: #ffa133;
    }
    .podium {
      box-shadow: inset 0 -0.6cqw 0 rgb(0 0 0 / 0.25);
    }
    .p1 {
      background: linear-gradient(#ffe27a, #c27c0e);
      color: #3a1f0d;
    }
    .p2 {
      background: linear-gradient(#e9e9f2, #9a9ab0);
      color: #2a2a3a;
    }
    .p3 {
      background: linear-gradient(#f0b48a, #9a5a26);
      color: #3a1f0d;
    }
    .winner {
      animation: pop 0.6s cubic-bezier(0.2, 1.6, 0.4, 1);
    }
    .fw {
      border-radius: 50%;
      background: repeating-conic-gradient(var(--c) 0deg 4deg, transparent 4deg 22.5deg);
      mask: radial-gradient(circle, transparent 18%, #000 20%, #000 46%, transparent 50%);
      animation: burst 1.6s ease-out infinite;
    }
    .fw--blue {
      --c: #6cc8ff;
    }
    .fw--pink {
      --c: #ff6fae;
    }
    .fw--gold {
      --c: #ffd54a;
    }
    @keyframes burst {
      0% {
        transform: scale(0.3);
        opacity: 0;
      }
      40% {
        opacity: 1;
      }
      100% {
        transform: scale(1.1);
        opacity: 0;
      }
    }
    @keyframes pop {
      from {
        transform: scale(0.4);
        opacity: 0;
      }
    }
  `,
})
export class MillionaireHostComponent {
  readonly closed = output<void>();
  protected readonly host = inject(HostSessionStore);
  private readonly audio = inject(AudioStore);
  protected readonly letters = LETTERS;
  protected readonly ladder = PRIZE_LADDER;
  protected readonly avatar = avatarUrl;
  protected readonly ids = signal<string[]>([]);
  protected readonly index = signal(0);
  protected readonly remaining = signal(0);
  protected readonly error = signal<string | null>(null);
  protected readonly podium = signal<LeaderboardEntry[] | null>(null);

  protected readonly q = computed(() => {
    const q = this.host.question();
    return q?.final && q.id === this.ids()[this.index()] ? q : null;
  });
  protected readonly reveal = computed(() => {
    const r = this.host.reveal();
    return r && r.questionId === this.q()?.id ? r : null;
  });
  protected readonly top = computed(() => this.host.leaderboard().slice(0, 5));
  protected readonly podiumOrder = computed(() => {
    const top = this.podium() ?? [];
    const by = (rank: number) => top.find((e) => e.rank === rank) ?? top[rank - 1];
    return [
      { e: by(2), cls: 'p2', h: 9 },
      { e: by(1), cls: 'p1', h: 13 },
      { e: by(3), cls: 'p3', h: 6.5 },
    ].filter((s) => !!s.e) as { e: LeaderboardEntry; cls: string; h: number }[];
  });

  constructor() {
    const t = setInterval(() => {
      const q = this.q();
      if (q && !this.reveal()) this.remaining.set(Math.max(0, Math.ceil((q.deadline - this.host.socket.serverNow()) / 1000)));
    }, 250);
    inject(DestroyRef).onDestroy(() => clearInterval(t));
    // Resume after a host reload.
    effect(() => {
      const phase = this.host.snapshot()?.phase;
      if (phase && phase.startsWith('MILLIONAIRE') && !untracked(() => this.ids().length)) untracked(() => void this.begin());
    });
    effect(() => {
      if (this.reveal())
        untracked(() => {
          this.audio.stopTrack();
          this.audio.play('sting');
        });
    });
    // Intro music as the arena opens (the host's click on "Enter" allows autoplay).
    // The final has its own soundtrack: hold the background music until the arena closes.
    this.audio.holdMusic(true);
    if (!this.host.question()?.final) this.audio.playTrack(INTRO);
    inject(DestroyRef).onDestroy(() => {
      this.audio.stopTrack();
      this.audio.holdMusic(false);
    });
  }

  protected prize(level: number): string {
    return PRIZE_LADDER[Math.min(level, 15) - 1].toLocaleString('en-US');
  }

  protected async begin(): Promise<void> {
    this.error.set(null);
    const r = await this.host.startFinal();
    if (!r.ok || !r.data) {
      this.error.set(`The server could not start the final (${r.error}).`);
      return;
    }
    this.ids.set(r.data.questionIds);
    const current = this.host.question();
    const i = current ? r.data.questionIds.indexOf(current.id) : -1;
    if (i >= 0) this.index.set(i);
  }

  protected async send(): Promise<void> {
    this.audio.playTrack(QUESTION_BED, 0.7, true); // loops until the reveal
    await this.host.ask(this.ids()[this.index()], this.index(), this.ids().length, 'millionaire');
  }

  protected next(): void {
    this.index.update((i) => i + 1);
  }

  protected async finish(): Promise<void> {
    const r = await this.host.finish();
    if (r.ok && r.data) {
      this.audio.play('fanfare');
      this.podium.set(r.data.podium);
    }
  }
}
