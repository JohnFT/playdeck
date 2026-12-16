import { ChangeDetectionStrategy, Component, inject, input, linkedSignal, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { type ErrorCode, PARTICIPANT_AVATARS, avatarUrl } from '@bla/contracts';
import { LiveSocket } from '../../core/websocket/live-socket.service';
import { PlayerSessionStore } from '../live/player-session.store';

const MESSAGES: Partial<Record<ErrorCode, string>> = {
  NOT_FOUND: 'No game with that PIN. Check the big screen.',
  NAME_TAKEN: 'Someone already uses that name — try another.',
  SESSION_FULL: 'This game is full.',
  LATE_JOIN_CLOSED: 'This game has already started.',
  VALIDATION: 'Please enter a name with at least 2 letters.',
  RATE_LIMITED: 'Too many attempts — wait a moment.',
};

/** Mobile join: PIN (pre-filled from the QR link) + display name. No account. */
@Component({
  selector: 'bla-join-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
  providers: [LiveSocket],
  template: `
    <main class="relative grid min-h-dvh grid-cols-[minmax(0,1fr)] place-items-center overflow-x-hidden px-3 py-6 sm:px-4 sm:py-8">
      <img src="/assets/worlds/bucket-list/maps/panorama-path.webp" alt="" class="absolute inset-0 h-full w-full object-cover" />
      <div class="absolute inset-0 bg-royal-900/35"></div>
      <form class="parchment-framed relative flex w-full min-w-0 max-w-md flex-col items-stretch gap-4 px-6 py-9 sm:px-10 sm:py-12" (ngSubmit)="join()">
        <div class="mx-auto -mt-3 flex items-end justify-center" aria-hidden="true">
          <img src="/assets/characters/john/formal/portraits/bust.png" alt="" class="h-28 sm:h-32" />
          <img src="/assets/characters/john/cowboy/portraits/bust.png" alt="" class="-ml-6 h-28 sm:h-32" />
        </div>
        <h1 class="text-center font-display text-3xl text-royal-700">Join the Adventure!</h1>
        <label class="flex flex-col gap-1 font-bold">
          Game PIN
          <input name="pin" [(ngModel)]="pinValue" inputmode="numeric" autocomplete="off" maxlength="7" required
            class="w-full min-w-0 rounded-2xl border-4 border-wood-500/40 bg-white px-4 py-3 text-center font-display text-3xl tracking-[0.2em] text-royal-700 outline-none focus:border-royal-500" />
        </label>
        <label class="flex flex-col gap-1 font-bold">
          Your name
          <input name="name" [(ngModel)]="name" autocomplete="nickname" maxlength="20" required
            class="w-full min-w-0 rounded-2xl border-4 border-wood-500/40 bg-white px-4 py-3 text-center text-2xl font-bold outline-none focus:border-royal-500" />
        </label>
        <fieldset class="flex min-w-0 flex-col gap-2">
          <legend class="mb-1 font-bold">Choose your avatar</legend>
          <div class="grid grid-cols-3 gap-3 px-1">
            @for (a of avatars; track a; let i = $index) {
              <button type="button" class="avatar-pick" [class.avatar-pick--on]="avatar() === a" [attr.aria-pressed]="avatar() === a" [attr.aria-label]="'Avatar ' + (i + 1)" (click)="avatar.set(a)">
                <img [src]="url(a)" alt="" class="h-full w-full object-contain" />
              </button>
            }
          </div>
        </fieldset>
        @if (error(); as e) {
          <p class="rounded-2xl bg-berry-500 px-4 py-2 text-center font-bold text-white" role="alert">{{ e }}</p>
        }
        <button type="submit" class="game-btn game-btn--yellow !text-2xl" [disabled]="busy()">{{ busy() ? 'Joining…' : 'Join ▶' }}</button>
      </form>
    </main>
  `,
  styles: `
    .avatar-pick {
      aspect-ratio: 1;
      border-radius: 9999px;
      background: radial-gradient(circle at 50% 35%, #8fdc6a, #3f9a2c);
      box-shadow: 0 0 0 3px #fff, 0 3px 6px rgb(0 0 0 / 0.25);
      overflow: hidden;
      transition: transform 120ms, box-shadow 120ms;
    }
    .avatar-pick--on {
      transform: scale(1.08);
      box-shadow: 0 0 0 5px var(--color-gold-500), 0 0 0 8px #fff, 0 6px 14px rgb(0 0 0 / 0.3);
    }
  `,
})
export class JoinPage {
  readonly pin = input<string>();
  protected readonly pinValue = linkedSignal(() => this.pin() ?? '');
  protected readonly name = signal('');
  protected readonly avatars = PARTICIPANT_AVATARS;
  protected readonly url = avatarUrl;
  /** The player's pick (optional: the server assigns one if they skip it). */
  protected readonly avatar = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly socket = inject(LiveSocket);
  private readonly router = inject(Router);

  protected async join(): Promise<void> {
    this.error.set(null);
    this.busy.set(true);
    const r = await this.socket.call('session:join', { pin: this.pinValue().replace(/\D/g, ''), displayName: this.name(), ...(this.avatar() ? { avatarId: this.avatar()! } : {}) });
    this.busy.set(false);
    if (!r.ok || !r.data) {
      this.error.set(MESSAGES[r.error ?? 'NOT_FOUND'] ?? 'Could not join. Is the game server reachable?');
      return;
    }
    PlayerSessionStore.save(r.data);
    this.socket.disconnect();
    await this.router.navigate(['/play', r.data.sessionId]);
  }
}
