import { ChangeDetectionStrategy, Component, DestroyRef, afterNextRender, computed, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { type Lifeline, SETTINGS_LIMITS, type SettingsPatch, avatarUrl } from '@bla/contracts';
import { LiveSocket } from '../../core/websocket/live-socket.service';
import { HostSessionStore } from '../live/host-session.store';
import { AudioStore } from '../../stores/audio.store';

/** Illustrated waiting area: real QR + PIN, participants appear as they join. */
@Component({
  selector: 'bla-host-lobby-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  providers: [LiveSocket, HostSessionStore],
  template: `
    <main class="relative min-h-dvh overflow-hidden">
      <img src="/assets/worlds/bucket-list/maps/panorama-path.webp" alt="" class="absolute inset-0 h-full w-full object-cover" />
      <div class="absolute inset-0 bg-royal-900/25"></div>

      @if (host.error(); as e) {
        <section class="parchment-framed relative mx-auto mt-[20vh] w-[min(94vw,36rem)] px-12 py-10 text-center">
          <p class="font-display text-2xl text-berry-500">{{ e }}</p>
          <a routerLink="/host" class="game-btn game-btn--yellow mt-5">Create a new session</a>
        </section>
      } @else if (host.snapshot(); as s) {
        <div class="relative mx-auto grid min-h-dvh max-w-7xl grid-cols-1 items-center gap-6 p-6 lg:grid-cols-[minmax(0,26rem)_1fr]">
          <!-- Join card -->
          <section class="parchment-framed flex flex-col items-center px-12 pb-12 pt-10 text-center" aria-label="How to join">
            <h1 class="font-display text-3xl text-royal-700">Join the Adventure!</h1>
            @if (qr(); as q) {
              <img [src]="q" alt="QR code to join the session" class="mt-3 h-56 w-56 rounded-xl bg-white p-2 shadow-inner" />
            }
            <p class="mt-3 font-bold">Scan with your phone or open</p>
            <p class="break-all font-display text-lg text-wood-700">{{ s.joinUrl.replace('/join/' + s.pin, '/join') }}</p>
            <p class="mt-3 text-sm font-extrabold uppercase tracking-widest text-wood-500">Game PIN</p>
            <p class="rounded-2xl bg-royal-700 px-6 py-1 font-display text-5xl tracking-[0.15em] text-white shadow-lg">{{ s.pin.slice(0, 3) }} {{ s.pin.slice(3) }}</p>

          </section>

          <!-- Players -->
          <section class="wood-panel flex min-h-[28rem] flex-col px-10 py-9" aria-label="Players">
            <div class="flex items-center justify-between">
              <div>
                <h2 class="font-display text-outline text-3xl text-gold-300">Waiting for players…</h2>
                <p class="text-sm font-bold text-parchment-100" aria-live="polite">
                  Up to {{ s.settings.maxParticipants }} players · {{ s.settings.allowLateJoin ? 'late joining on' : 'no late joining' }} · {{ timeLabel(s.settings.questionTimeMultiplier) }} timers ·
                  {{ s.settings.questionsPerCheckpoint ? s.settings.questionsPerCheckpoint + ' questions per checkpoint' : 'no checkpoint questions' }}
                </p>
              </div>
              <div class="flex items-center gap-2">
                <span class="rounded-full bg-royal-900/70 px-4 py-1 font-display text-xl text-white">
                  <img src="/assets/ui/icons/players.png" alt="" class="mr-1 inline h-7" /> {{ host.connectedCount() }}/{{ s.settings.maxParticipants }}
                </span>
                <button type="button" (click)="settingsOpen.set(!settingsOpen())" [attr.aria-expanded]="settingsOpen()" aria-controls="session-settings" aria-label="Session settings">
                  <img src="/assets/ui/icons/settings-orange.png" alt="" class="h-11 drop-shadow transition hover:rotate-45" />
                </button>
              </div>
            </div>

            @if (settingsOpen()) {
              <section id="session-settings" class="settings parchment mt-4 grid gap-4 px-14 pb-10 pt-9 text-ink sm:grid-cols-2" aria-label="Session settings">
                <div>
                  <p class="font-display text-lg text-royal-700">Maximum players</p>
                  <div class="mt-1 flex items-center gap-2">
                    <button type="button" class="step" aria-label="Fewer players" [disabled]="s.settings.maxParticipants <= minPlayers()" (click)="setMax(s.settings.maxParticipants - stepFor(s.settings.maxParticipants, -1))">−</button>
                    <input
                      type="number"
                      inputmode="numeric"
                      aria-label="Maximum players"
                      class="w-20 rounded-xl border-4 border-wood-500/40 bg-white py-1 text-center font-display text-2xl outline-none focus:border-royal-500"
                      [min]="minPlayers()"
                      [max]="limits.maxParticipants.max"
                      [value]="s.settings.maxParticipants"
                      (change)="setMax(+$any($event.target).value, $any($event.target))"
                      (keydown.enter)="$any($event.target).blur()"
                    />
                    <button type="button" class="step" aria-label="More players" [disabled]="s.settings.maxParticipants >= limits.maxParticipants.max" (click)="setMax(s.settings.maxParticipants + stepFor(s.settings.maxParticipants, 1))">+</button>
                  </div>
                </div>

                <label class="flex items-start justify-between gap-3">
                  <span>
                    <span class="block font-display text-lg text-royal-700">Late joining</span>
                    <span class="text-sm font-bold">Let people join after the adventure starts</span>
                  </span>
                  <input type="checkbox" class="toggle" [checked]="s.settings.allowLateJoin" (change)="save({ allowLateJoin: $any($event.target).checked })" />
                </label>

                <div>
                  <p class="font-display text-lg text-royal-700">Time per question</p>
                  <div class="mt-1 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Time per question">
                    @for (m of limits.questionTimeMultiplier; track m) {
                      <button type="button" role="radio" class="seg" [class.seg--on]="s.settings.questionTimeMultiplier === m" [attr.aria-checked]="s.settings.questionTimeMultiplier === m" (click)="save({ questionTimeMultiplier: m })">{{ timeLabel(m) }}</button>
                    }
                  </div>
                  <p class="mt-1 text-xs font-bold text-wood-500">A 20-second question gets {{ 20 * s.settings.questionTimeMultiplier }} s</p>
                </div>

                <div>
                  <p class="font-display text-lg text-royal-700">Questions per checkpoint</p>
                  <div class="mt-1 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Questions per checkpoint">
                    @for (n of questionCounts; track n) {
                      <button type="button" role="radio" class="seg" [class.seg--on]="s.settings.questionsPerCheckpoint === n" [attr.aria-checked]="s.settings.questionsPerCheckpoint === n" (click)="save({ questionsPerCheckpoint: n })">{{ n === 0 ? 'None' : n }}</button>
                    }
                  </div>
                  <p class="mt-1 text-xs font-bold text-wood-500">{{ s.settings.questionsPerCheckpoint ? 'Drawn at random from each checkpoint’s 20' : 'Explore the clues and go straight to the rewards' }}</p>
                </div>

                <div>
                  <p class="font-display text-lg text-royal-700">Final lifelines</p>
                  <div class="mt-1 flex flex-col gap-1">
                    @for (l of lifelines; track l.id) {
                      <label class="flex items-center justify-between gap-3 font-bold">
                        {{ l.label }}
                        <input type="checkbox" class="toggle" [checked]="s.settings.lifelines[l.id]" (change)="toggleLifeline(l.id, $any($event.target).checked)" />
                      </label>
                    }
                  </div>
                </div>

                @if (settingsError(); as e) {
                  <p class="rounded-xl bg-berry-500 px-3 py-1 font-bold text-white sm:col-span-2" role="alert">{{ e }}</p>
                }
              </section>
            }
            <ul class="mt-5 grid flex-1 grid-cols-2 content-start gap-3 sm:grid-cols-3 xl:grid-cols-4" aria-live="polite">
              @for (p of host.participants(); track p.id) {
                <li class="player relative flex flex-col items-center rounded-2xl bg-parchment-100/95 p-3 text-ink shadow-md" [class.opacity-50]="!p.connected">
                  <img [src]="avatar(p.avatarId)" alt="" class="h-20 w-20 animate-float-soft" />
                  <span class="mt-1 max-w-full truncate font-display text-lg">{{ p.displayName }}</span>
                  <span class="text-xs font-bold" [class]="p.ready ? 'text-leaf-500' : 'text-wood-500'">{{ !p.connected ? 'reconnecting…' : p.ready ? '✓ ready' : 'joined' }}</span>
                  <button type="button" class="absolute right-1 top-1 grid h-7 w-7 place-items-center rounded-full bg-wood-700/80 text-sm font-bold text-white hover:bg-berry-500" [attr.aria-label]="'Remove ' + p.displayName" (click)="remove(p.id, p.displayName)">✕</button>
                </li>
              } @empty {
                <li class="col-span-full grid place-items-center py-12 text-center font-bold text-parchment-100">
                  <img src="/assets/characters/john/formal/expressions/thinking.png" alt="" class="mb-3 h-24 rounded-2xl" />
                  Nobody here yet — show the QR code to your audience.
                </li>
              }
            </ul>
            <div class="mt-5 flex items-center justify-between gap-3">
              <a routerLink="/" class="game-btn game-btn--gray">Exit</a>
              <button type="button" class="game-btn game-btn--yellow min-w-72 !text-2xl" [disabled]="!host.participants().length || starting()" (click)="start()">Start Adventure ▶</button>
            </div>
          </section>
        </div>
      } @else {
        <p class="relative grid min-h-dvh place-items-center font-display text-3xl text-white" role="status">Connecting to the game server…</p>
      }
    </main>
  `,
  styles: `
    .settings {
      animation: pop-in 0.3s cubic-bezier(0.2, 1.3, 0.4, 1);
    }
    .step {
      display: grid;
      place-items: center;
      height: 2.6rem;
      width: 2.6rem;
      border-radius: 9999px;
      font-family: var(--font-display);
      font-size: 1.6rem;
      color: #fff;
      background: linear-gradient(#8a55e0, #5a2aa8);
      box-shadow: inset 0 -3px 0 rgb(0 0 0 / 0.25);
    }
    .step:disabled {
      opacity: 0.35;
    }
    .seg {
      padding: 0.35rem 0.8rem;
      border-radius: 9999px;
      font-weight: 800;
      background: #fff;
      box-shadow: inset 0 0 0 2px #9a5a26;
    }
    .seg--on {
      background: #6d3bc4;
      color: #fff;
      box-shadow: inset 0 0 0 2px #3b1d6e;
    }
    .toggle {
      appearance: none;
      position: relative;
      flex-shrink: 0;
      height: 1.7rem;
      width: 3.1rem;
      border-radius: 9999px;
      background: #b9a58a;
      cursor: pointer;
      transition: background 0.2s;
    }
    .toggle::after {
      content: '';
      position: absolute;
      top: 0.2rem;
      left: 0.2rem;
      height: 1.3rem;
      width: 1.3rem;
      border-radius: 9999px;
      background: #fff;
      box-shadow: 0 1px 2px rgb(0 0 0 / 0.3);
      transition: transform 0.2s;
    }
    .toggle:checked {
      background: #3fae2a;
    }
    .toggle:checked::after {
      transform: translateX(1.4rem);
    }
    .player {
      animation: pop-in 0.45s cubic-bezier(0.2, 1.5, 0.4, 1);
    }
    @keyframes pop-in {
      from {
        transform: scale(0.5);
        opacity: 0;
      }
    }
  `,
})
export class HostLobbyPage {
  readonly sessionId = input.required<string>();
  protected readonly host = inject(HostSessionStore);
  private readonly audio = inject(AudioStore);
  private readonly router = inject(Router);
  protected readonly qr = signal<string | null>(null);
  protected readonly starting = signal(false);
  protected readonly settingsOpen = signal(false);
  protected readonly settingsError = signal<string | null>(null);
  protected readonly limits = SETTINGS_LIMITS;
  /** 0 (no questions) up to 5. */
  protected readonly questionCounts = Array.from(
    { length: SETTINGS_LIMITS.questionsPerCheckpoint.max - SETTINGS_LIMITS.questionsPerCheckpoint.min + 1 },
    (_, i) => SETTINGS_LIMITS.questionsPerCheckpoint.min + i,
  );
  protected readonly lifelines: { id: Lifeline; label: string }[] = [
    { id: 'fifty-fifty', label: '50:50' },
    { id: 'audience-poll', label: 'Audience poll' },
    { id: 'extra-time', label: '+15 seconds' },
  ];
  /** Can't go below 2, nor below the players already in. */
  protected readonly minPlayers = computed(() => Math.max(this.limits.maxParticipants.min, this.host.participants().length));

  protected timeLabel(m: number): string {
    return ({ 0.75: 'Fast', 1: 'Normal', 1.5: 'Relaxed', 2: 'Extra time' } as Record<number, string>)[m] ?? `${m}×`;
  }

  /** Steps of 1 up to 10 players, then 5, then 10 above 50. */
  protected stepFor(n: number, dir: 1 | -1): number {
    const at = dir === 1 ? n : n - 1;
    return at < 10 ? 1 : at < 50 ? 5 : 10;
  }

  protected setMax(n: number, field?: HTMLInputElement): void {
    const v = Number.isFinite(n) ? Math.round(Math.min(this.limits.maxParticipants.max, Math.max(this.minPlayers(), n))) : this.minPlayers();
    if (field) field.value = String(v); // show the clamped value right away
    void this.save({ maxParticipants: v });
  }

  protected toggleLifeline(id: Lifeline, on: boolean): void {
    void this.save({ lifelines: { [id]: on } });
  }

  protected async save(patch: SettingsPatch): Promise<void> {
    this.settingsError.set(null);
    const r = await this.host.updateSettings(patch);
    if (!r.ok) this.settingsError.set(r.error === 'VALIDATION' ? 'That value is not allowed (check how many players are already in).' : `Could not save (${r.error}).`);
  }
  protected readonly avatar = avatarUrl;
  private readonly joinUrl = computed(() => this.host.snapshot()?.joinUrl ?? null);

  constructor() {
    // Background music on the big screen; browsers only allow sound after a click or key, so retry then.
    const startMusic = () => this.audio.startMusic();
    let detach: (() => void) | null = null;
    afterNextRender(() => {
      // Browser only (never during SSR).
      startMusic();
      document.addEventListener('pointerdown', startMusic, { once: true });
      document.addEventListener('keydown', startMusic, { once: true });
      detach = () => {
        document.removeEventListener('pointerdown', startMusic);
        document.removeEventListener('keydown', startMusic);
      };
    });
    inject(DestroyRef).onDestroy(() => detach?.());
    effect(() => this.host.attach(this.sessionId()));
    effect(async () => {
      const url = this.joinUrl();
      if (!url) return;
      const mod = await import('qrcode');
      const QR = (mod as unknown as { default?: typeof mod }).default ?? mod;
      this.qr.set(await QR.toDataURL(url, { margin: 1, width: 480, color: { dark: '#3b1d6e', light: '#ffffff' } }));
    });
    // Session already started (e.g. host reloaded the lobby): go to the adventure.
    effect(() => {
      const phase = this.host.snapshot()?.phase;
      if (phase && phase !== 'LOBBY') void this.router.navigate(['/host', this.sessionId(), 'adventure']);
    });
  }

  protected async remove(id: string, name: string): Promise<void> {
    if (confirm(`Remove ${name} from the session?`)) await this.host.remove(id);
  }

  protected async start(): Promise<void> {
    this.starting.set(true);
    const r = await this.host.start();
    this.starting.set(false);
    if (r.ok) await this.router.navigate(['/host', this.sessionId(), 'adventure']);
  }
}
