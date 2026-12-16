import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import type { PublicQuestion } from '@bla/game-models';
import { AudioStore } from '../../stores/audio.store';

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
const COLORS = ['opt--blue', 'opt--green', 'opt--gold', 'opt--purple'];

/**
 * Phone answer pad for single-answer questions, themed by the checkpoint's mini-game:
 * recruiter chat (dialogue), golf holes, drum pads (rhythm), Millionaire, or classic A–D.
 */
@Component({
  selector: 'bla-choice-pad',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let q = question();
    @switch (theme()) {
      @case ('dialogue') {
        <div class="flex flex-col gap-3">
          <div class="flex items-start gap-2">
            <img src="/assets/characters/recruiter.png" alt="Recruiter" class="h-14 w-14 shrink-0 rounded-full object-cover object-top ring-2 ring-white" />
            <p class="bubble-in rounded-3xl rounded-tl-sm bg-white p-3 font-bold text-ink shadow">
              <span class="block text-xs font-extrabold uppercase text-royal-500">Recruiter</span>{{ q.text.replace('Recruiter: ', '') }}
            </p>
          </div>
          <p class="text-center text-xs font-bold text-gold-300">Choose your reply</p>
          @for (o of options(); track o.id) {
            <button type="button" class="bubble-out self-end rounded-3xl rounded-br-sm bg-leaf-500 px-4 py-3 text-left text-lg font-extrabold text-white shadow-md active:scale-95" (click)="pick(o.id)">{{ o.text }}</button>
          }
        </div>
      }
      @case ('grammar-golf') {
        <div class="green relative grid grid-cols-2 gap-3 rounded-3xl p-3">
          @for (o of options(); track o.id; let i = $index) {
            <button type="button" class="hole relative flex min-h-24 flex-col items-center justify-end rounded-2xl p-2 text-center font-extrabold text-white" (click)="shoot(o.id, i)" [attr.aria-label]="'Hole ' + (i + 1) + ': ' + o.text">
              <img src="/assets/clues/flag.png" alt="" class="absolute -top-3 right-2 h-10" />
              <span class="cup"></span>
              <span class="mt-1 text-base leading-tight drop-shadow">{{ o.text }}</span>
            </button>
          }
          @if (shotAt() !== null) {
            <span class="ball" [style.--x]="(shotAt()! % 2) * 50 + 25 + '%'" [style.--y]="(shotAt()! < 2 ? 25 : 75) + '%'"></span>
          }
        </div>
        <p class="mt-2 text-center text-xs font-bold text-gold-300">Tap the hole with the right answer to take your shot</p>
      }
      @case ('rhythm') {
        <div class="mx-auto grid w-full max-w-[min(26rem,55dvh)] grid-cols-2 gap-4 p-2">
          @for (o of options(); track o.id; let i = $index) {
            <button type="button" class="pad pad-{{ i % 4 }} relative grid aspect-square place-items-center rounded-full p-[14%] text-center text-lg font-extrabold" [class.pad--hit]="hit() === o.id" (click)="drum(o.id)">
              <span class="pad-skin absolute inset-[9%] rounded-full" aria-hidden="true"></span>
              <span class="relative z-10 leading-tight text-wood-900">{{ o.text }}</span>
              <span class="pad-stick" aria-hidden="true">🥢</span>
            </button>
          }
        </div>
      }
      @case ('house-builder') {
        <div class="mx-auto grid w-full max-w-xl grid-cols-2 gap-3 p-1">
          @for (o of options(); track o.id; let i = $index) {
            <button type="button" class="brick relative min-h-20 px-3 py-4 text-center text-lg font-extrabold text-white" [class.brick--hit]="hit() === o.id" (click)="build(o.id)">
              <span class="relative z-10">{{ o.text }}</span>
              <span class="brick-hammer" aria-hidden="true">🔨</span>
            </button>
          }
        </div>
        <p class="mt-2 text-center text-xs font-bold text-gold-300">🏠 Each right answer adds a part to your summer house</p>
      }
      @case ('cattle-collector') {
        <div class="mx-auto grid w-full max-w-xl grid-cols-2 gap-3 p-1">
          @for (o of options(); track o.id) {
            <button type="button" class="sign wood-plank relative min-h-20 px-3 pb-3 pt-2 text-center font-display text-xl" [class.sign--hit]="hit() === o.id" (click)="tapThen(o.id, 'tap')">
              {{ o.text }}
              <span class="sign-cow" aria-hidden="true">🐄</span>
            </button>
          }
        </div>
        <p class="mt-2 text-center text-xs font-bold text-gold-300">🐄 Each right answer brings cattle to your pasture</p>
      }
      @case ('passport-collector') {
        <div class="mx-auto grid w-full max-w-xl grid-cols-2 gap-3 p-1">
          @for (o of options(); track o.id; let i = $index) {
            <button type="button" class="ticket relative min-h-20 px-3 py-3 text-left font-extrabold text-royal-900" [class.ticket--hit]="hit() === o.id" (click)="tapThen(o.id, 'tap')">
              <span class="block text-[10px] font-black uppercase tracking-widest text-royal-500">✈️ Boarding pass {{ letters[i] }}</span>
              <span class="block text-lg leading-tight">{{ o.text }}</span>
              <span class="ticket-stamp" aria-hidden="true">OK</span>
            </button>
          }
        </div>
        <p class="mt-2 text-center text-xs font-bold text-gold-300">🛂 Each right answer stamps your passport</p>
      }
      @case ('millionaire') {
        <div class="mx-auto grid w-full max-w-3xl gap-2.5" [class]="longOptions() ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-2'">
          @for (o of options(); track o.id; let i = $index) {
            <button type="button" class="mil flex items-center gap-2 px-4 py-3 text-left font-bold text-white" [class.invisible]="removed().includes(o.id)" [disabled]="removed().includes(o.id)" (click)="pick(o.id)">
              <span class="font-display text-[#ffa133]" aria-hidden="true">{{ letters[indexOf(o.id)] }}:</span>
              <span class="flex-1">{{ o.text }}</span>
              @if (poll(); as p) {
                <span class="text-sm text-gold-300" [attr.aria-label]="'poll ' + pollPct(o.id) + ' percent'">{{ pollPct(o.id) }}%</span>
              }
            </button>
          }
        </div>
      }
      @default {
        <div class="grid grid-cols-1 gap-3">
          @for (o of options(); track o.id; let i = $index) {
            <button type="button" class="opt {{ colors[indexOf(o.id) % 4] }}" (click)="pick(o.id)">
              <span class="opt-letter" aria-hidden="true">{{ letters[indexOf(o.id)] }}</span>
              <span class="flex-1 text-left">{{ o.text }}</span>
            </button>
          }
        </div>
      }
    }
  `,
  styles: `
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
    .bubble-in,
    .bubble-out {
      animation: bubble 0.35s cubic-bezier(0.2, 1.3, 0.4, 1) both;
    }
    @keyframes bubble {
      from {
        transform: translateY(8px) scale(0.92);
        opacity: 0;
      }
    }
    .green {
      background: radial-gradient(ellipse at 50% 40%, #6fd14f, #2f8a1f);
      box-shadow: inset 0 0 0 4px rgb(255 255 255 / 0.25);
    }
    .hole {
      background: radial-gradient(ellipse at 50% 30%, rgb(255 255 255 / 0.18), rgb(0 0 0 / 0.12));
    }
    .cup {
      height: 0.9rem;
      width: 2.2rem;
      border-radius: 50%;
      background: #1d2b12;
      box-shadow: inset 0 3px 3px rgb(0 0 0 / 0.6);
    }
    .ball {
      position: absolute;
      left: 50%;
      bottom: -1rem;
      height: 1.1rem;
      width: 1.1rem;
      border-radius: 50%;
      background: radial-gradient(circle at 35% 35%, #fff, #cfcfcf);
      box-shadow: 0 2px 3px rgb(0 0 0 / 0.4);
      animation: shot 0.6s cubic-bezier(0.3, 0.6, 0.4, 1) forwards;
    }
    @keyframes shot {
      to {
        left: var(--x);
        bottom: calc(100% - var(--y));
        transform: scale(0.7);
      }
    }
    /* Drum pads: coloured shell, cream skin, chrome lugs; a tap strikes the skin. */
    .pad {
      background: var(--shell);
      box-shadow: inset 0 -8px 0 rgb(0 0 0 / 0.28), inset 0 0 0 4px rgb(255 255 255 / 0.25), 0 0 0 4px #c9ced8, 0 6px 12px rgb(0 0 0 / 0.4);
      transition: transform 80ms;
    }
    .pad-skin {
      background: radial-gradient(circle at 45% 40%, #fffdf6, #f3e6c8 70%, #dccba4);
      box-shadow: inset 0 0 0 3px rgb(0 0 0 / 0.12);
    }
    .pad::after {
      content: '';
      position: absolute;
      inset: 9%;
      border-radius: 9999px;
      border: 3px solid var(--ring, #fff);
      opacity: 0;
    }
    .pad:active,
    .pad--hit {
      transform: scale(0.93);
    }
    .pad--hit::after {
      animation: ripple 0.5s ease-out;
    }
    .pad-stick {
      position: absolute;
      top: -6%;
      right: -2%;
      font-size: 1.6rem;
      opacity: 0;
      transform-origin: 80% 20%;
    }
    .pad--hit .pad-stick {
      animation: strike 0.45s ease-out;
    }
    @keyframes ripple {
      from {
        opacity: 0.9;
        transform: scale(0.7);
      }
      to {
        opacity: 0;
        transform: scale(1.25);
      }
    }
    @keyframes strike {
      0% {
        opacity: 1;
        transform: rotate(-35deg);
      }
      40% {
        opacity: 1;
        transform: rotate(10deg);
      }
      100% {
        opacity: 0;
        transform: rotate(0);
      }
    }
    .pad-0 {
      --ring: #e05261;
      --shell: linear-gradient(#e05261, #8e1d2b);
    }
    .pad-1 {
      --ring: #f7c33a;
      --shell: linear-gradient(#f7c33a, #a8640a);
    }
    .pad-2 {
      --ring: #4ab4ff;
      --shell: linear-gradient(#4ab4ff, #1a5a9c);
    }
    .pad-3 {
      --ring: #a77cf0;
      --shell: linear-gradient(#a77cf0, #4d2392);
    }
    /* Summer House: answers are bricks; a tap swings the hammer. */
    .brick {
      border-radius: 0.6rem;
      background:
        linear-gradient(transparent 46%, rgb(255 255 255 / 0.35) 46% 54%, transparent 54%),
        linear-gradient(90deg, transparent 48%, rgb(255 255 255 / 0.35) 48% 52%, transparent 52%) 0 0 / 50% 50%,
        linear-gradient(#d0583c, #9e3a24);
      box-shadow: inset 0 -5px 0 rgb(0 0 0 / 0.25), 0 4px 0 #6d2716, 0 6px 10px rgb(0 0 0 / 0.35);
      text-shadow: 0 2px 0 rgb(0 0 0 / 0.45);
      transition: transform 80ms;
    }
    .brick:active,
    .brick--hit {
      transform: translateY(3px);
    }
    .brick-hammer {
      position: absolute;
      top: -14px;
      right: -6px;
      font-size: 1.8rem;
      opacity: 0;
      transform-origin: 80% 80%;
    }
    .brick--hit .brick-hammer {
      animation: strike 0.45s ease-out;
    }
    /* Cattle Farm: wooden signs; a cow hops out when tapped. */
    .sign {
      color: #fff;
      transition: transform 80ms;
    }
    .sign--hit,
    .sign:active {
      transform: translateY(3px);
    }
    .sign-cow {
      position: absolute;
      left: 50%;
      bottom: 60%;
      font-size: 1.8rem;
      opacity: 0;
    }
    .sign--hit .sign-cow {
      animation: hop 0.5s ease-out;
    }
    @keyframes hop {
      0% {
        opacity: 1;
        transform: translate(-50%, 20px);
      }
      60% {
        opacity: 1;
        transform: translate(-50%, -24px);
      }
      100% {
        opacity: 0;
        transform: translate(-50%, -30px);
      }
    }
    /* European Adventure: boarding passes; a stamp lands when tapped. */
    .ticket {
      border-radius: 0.8rem;
      background:
        radial-gradient(circle at 0 50%, transparent 0.55rem, #fffdf6 0.6rem) left / 51% 100% no-repeat,
        radial-gradient(circle at 100% 50%, transparent 0.55rem, #fffdf6 0.6rem) right / 51% 100% no-repeat;
      box-shadow: 0 4px 10px rgb(0 0 0 / 0.35);
      transition: transform 80ms;
    }
    .ticket--hit,
    .ticket:active {
      transform: scale(0.97);
    }
    .ticket-stamp {
      position: absolute;
      right: 8%;
      top: 18%;
      padding: 0 0.4rem;
      border: 3px solid #c2185b;
      border-radius: 0.4rem;
      color: #c2185b;
      font-weight: 900;
      opacity: 0;
      rotate: -14deg;
    }
    .ticket--hit .ticket-stamp {
      animation: thump 0.45s cubic-bezier(0.2, 1.6, 0.4, 1) forwards;
    }
    @keyframes thump {
      from {
        opacity: 0;
        transform: scale(2.2);
      }
      to {
        opacity: 1;
        transform: scale(1);
      }
    }
    .mil {
      border-radius: 9999px;
      background: radial-gradient(ellipse at 50% 0%, #1d3a9a, #061036 70%);
      box-shadow: inset 0 0 0 2px #c9d6ff, inset 0 0 12px rgb(120 160 255 / 0.5);
      min-height: 3.6rem;
    }
    .mil:active {
      background: linear-gradient(#ffb44d, #e57a00);
      color: #1a0b00;
    }
  `,
})
export class ChoicePadComponent {
  readonly question = input.required<PublicQuestion>();
  /** Theme override: the checkpoint's main mini-game when this question belongs to it. */
  readonly theme = input.required<string>();
  readonly removed = input<string[]>([]);
  readonly poll = input<{ poll: Record<string, number>; votes: number } | null>(null);
  readonly choose = output<string>();
  private readonly audio = inject(AudioStore);
  protected readonly letters = LETTERS;
  protected readonly colors = COLORS;
  protected readonly shotAt = signal<number | null>(null);
  protected readonly options = computed(() => this.question().options);
  /** Whole-sentence options don't fit two columns on a narrow phone. */
  protected readonly longOptions = computed(() => this.options().some((o) => o.text.length > 24));

  protected indexOf(id: string): number {
    return this.question().options.findIndex((o) => o.id === id);
  }

  protected pollPct(id: string): number {
    const p = this.poll();
    return p && p.votes ? Math.round(((p.poll[id] ?? 0) / p.votes) * 100) : 0;
  }

  protected pick(id: string): void {
    this.audio.play('tap');
    this.choose.emit(id);
  }

  protected shoot(id: string, i: number): void {
    this.audio.play('whoosh');
    this.shotAt.set(i);
    setTimeout(() => this.choose.emit(id), 550);
  }

  protected readonly hit = signal<string | null>(null);

  /** Themed pads: play the tap animation first, then send the answer. */
  protected tapThen(id: string, sound: 'tap' | 'drum'): void {
    if (this.hit()) return;
    this.audio.play(sound);
    this.hit.set(id);
    setTimeout(() => this.choose.emit(id), 450);
  }

  protected build(id: string): void {
    if (this.hit()) return;
    this.audio.play('tap');
    this.hit.set(id);
    setTimeout(() => this.choose.emit(id), 450); // let the hammer hit the brick first
  }

  protected drum(id: string): void {
    if (this.hit()) return;
    this.audio.play('drum');
    this.hit.set(id);
    setTimeout(() => this.choose.emit(id), 450); // let the stick strike the skin first
  }
}
