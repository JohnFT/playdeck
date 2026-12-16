import { ChangeDetectionStrategy, Component, afterNextRender, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { LiveSocket, apiUrl } from '../../core/websocket/live-socket.service';
import { HostSessionStore } from '../live/host-session.store';

/** Creates a live session and hands John the host key (kept only in this browser). */
@Component({
  selector: 'bla-host-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  providers: [LiveSocket],
  template: `
    <main class="relative grid min-h-dvh place-items-center overflow-hidden p-4">
      <img src="/assets/worlds/bucket-list/maps/overview.webp" alt="" class="absolute inset-0 h-full w-full object-cover" />
      <div class="absolute inset-0 bg-royal-900/40"></div>
      <section class="parchment-framed relative flex w-[min(94vw,46rem)] flex-col items-center px-14 py-14 text-center">
        <img src="/assets/characters/john/formal/expressions/happy.png" alt="" class="h-28 w-28 rounded-3xl shadow-lg" />
        <h1 class="mt-3 font-display text-4xl text-royal-700">Host a live adventure</h1>
        <p class="mt-2 max-w-md text-lg font-bold">You present on this screen. Your audience joins with their phones and plays every challenge.</p>
        @if (error(); as e) {
          <p class="mt-3 rounded-full bg-berry-500 px-4 py-1 font-bold text-white" role="alert">{{ e }}</p>
        }
        <div class="mt-6 flex flex-wrap justify-center gap-3">
          <button type="button" class="game-btn game-btn--yellow min-w-64 !text-2xl" [disabled]="busy()" (click)="create()">{{ busy() ? 'Creating…' : 'Create session ▶' }}</button>
          <a routerLink="/practice" class="game-btn game-btn--gray">Practice alone</a>
        </div>
      </section>
    </main>
  `,
})
export class HostPage {
  private readonly socket = inject(LiveSocket);
  private readonly router = inject(Router);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    // Wake the live server as soon as the presenter opens this page (free hosting sleeps when idle).
    afterNextRender(() => {
      void fetch(`${apiUrl()}/health`, { cache: 'no-store' }).catch(() => undefined);
    });
  }

  protected async create(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    const r = await this.socket.call('session:create', { webOrigin: location.origin });
    this.busy.set(false);
    if (!r.ok || !r.data) {
      this.error.set('Could not reach the game server. Is the API running on port 3000?');
      return;
    }
    HostSessionStore.saveToken(r.data.sessionId, r.data.hostToken);
    this.socket.disconnect();
    await this.router.navigate(['/host', r.data.sessionId, 'lobby']);
  }
}
