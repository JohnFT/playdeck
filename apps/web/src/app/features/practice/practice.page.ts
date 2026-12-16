import { ChangeDetectionStrategy, Component, DestroyRef, afterNextRender, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BUCKET_LIST_WORLD, assetById } from '@bla/adventure-config';
import { LiveSocket } from '../../core/websocket/live-socket.service';
import { HostSessionStore } from '../live/host-session.store';
import { AdventureStore } from '../../stores/adventure.store';
import { RewardStore } from '../../stores/reward.store';
import { AudioStore } from '../../stores/audio.store';
import { WorldEngine } from '../../game-engine/world-engine.service';
import { WorldStageComponent } from './world/world-stage.component';
import { WorldHudComponent } from './world/world-hud.component';
import { CheckpointSceneComponent } from '../checkpoint/checkpoint-scene.component';
import type { CheckpointConfig } from '@bla/game-models';


/** Kept alive so the decoded images stay in memory. */
const warmed: HTMLImageElement[] = [];
/** Downloads every checkpoint background one after another (in map order) in the background. */
async function prefetchScenes(): Promise<void> {
  if (warmed.length) return;
  for (const cp of BUCKET_LIST_WORLD.checkpoints) {
    const id = cp.environment.sceneAssetId;
    if (!id) continue;
    const img = new Image();
    img.decoding = 'async';
    img.src = assetById(id).path;
    warmed.push(img);
    await img.decode().catch(() => undefined);
  }
}

/**
 * Local practice mode: the full single-screen adventure without a backend.
 * Uses the same configuration, rules and components as live sessions.
 */
@Component({
  selector: 'bla-practice-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [WorldStageComponent, WorldHudComponent, CheckpointSceneComponent, RouterLink],
  providers: [AdventureStore, RewardStore, WorldEngine, LiveSocket, HostSessionStore],
  host: { '(document:keydown)': 'onKey($event)' },
  template: `
    <main class="relative h-dvh w-full select-none overflow-hidden bg-royal-900">
      <bla-world-stage />
      @if (!adventure.active()) {
        <bla-world-hud [live]="!!sessionId()" (enter)="enter($event)" (next)="goNext()" (goTo)="goTo($event)" (restart)="reset()" />
      }
      @if (adventure.active(); as cp) {
        <bla-checkpoint-scene [checkpoint]="cp" [live]="!!sessionId()" (exit)="exit()" (completed)="completed(cp)" />
      }
      @if (sessionId()) {
        <!-- Live badge: PIN + players, always visible so latecomers can join -->
        <div class="pointer-events-auto absolute right-3 top-16 z-20 flex items-center gap-3 rounded-full bg-royal-900/85 px-4 py-1.5 text-white shadow-lg">
          @if (host.snapshot(); as s) {
            <span class="font-bold">PIN <span class="font-display text-xl tracking-widest text-gold-300">{{ s.pin }}</span></span>
            <span class="font-bold"><img src="/assets/ui/icons/players.png" alt="" class="inline h-6" /> {{ host.connectedCount() }}</span>
            <a [routerLink]="['/host', sessionId(), 'lobby']" class="text-sm font-bold underline">QR</a>
          } @else {
            <span class="font-bold">{{ host.error() ?? 'Connecting…' }}</span>
          }
          @if (!host.socket.connected() && host.snapshot()) {
            <span class="text-sm font-bold text-berry-500">reconnecting…</span>
          }
        </div>
      }
      <p class="sr-only" aria-live="polite">{{ announcement() }}</p>
    </main>
  `,
})
export class PracticePage {
  /** Set by the /host/:sessionId/adventure route → live mode. */
  readonly sessionId = input<string>();
  protected readonly host = inject(HostSessionStore);
  protected readonly adventure = inject(AdventureStore);
  private readonly rewards = inject(RewardStore);
  private readonly engine = inject(WorldEngine);
  private readonly audio = inject(AudioStore);
  protected readonly announcement = signal('');
  private busy = false;

  constructor() {
    // Background music on the big screen; browsers only allow sound after a click or key, so retry then.
    const startMusic = () => this.audio.startMusic();
    let detach: (() => void) | null = null;
    afterNextRender(() => {
      // Browser only (never during SSR).
      // Warm the checkpoint backgrounds while the presenter is on the map, so entering one is instant.
      setTimeout(() => void prefetchScenes(), 1500);
      startMusic();
      document.addEventListener('pointerdown', startMusic, { once: true });
      document.addEventListener('keydown', startMusic, { once: true });
      detach = () => {
        document.removeEventListener('pointerdown', startMusic);
        document.removeEventListener('keydown', startMusic);
      };
    });
    inject(DestroyRef).onDestroy(() => detach?.());
    effect(() => {
      const id = this.sessionId();
      if (!id) return;
      untracked(() => {
        this.adventure.useStorageKey(`bla.live.${id}`);
        this.host.attach(id);
      });
    });
    effect(() => {
      const snap = this.host.snapshot();
      if (snap && this.sessionId()) untracked(() => this.adventure.syncCompleted(snap.completedCheckpointIds));
    });
  }

  async goNext(): Promise<void> {
    const next = this.adventure.next();
    if (!next) return;
    if (this.adventure.standingAt() === next.id) return this.enter(next.id);
    await this.travel(next.id);
  }

  async goTo(id: string): Promise<void> {
    if (this.adventure.standingAt() === id) return this.enter(id);
    await this.travel(id);
  }

  async enter(id: string): Promise<void> {
    if (this.busy || this.adventure.statusOf(id) === 'locked') return;
    this.busy = true;
    this.adventure.notice.set(null);
    if (this.sessionId()) {
      const r = await this.host.enter(id);
      if (!r.ok) {
        this.adventure.notice.set(`The server could not open this checkpoint (${r.error}).`);
        this.busy = false;
        return;
      }
    }
    this.audio.play('whoosh');
    await this.engine.zoomInto(id);
    this.engine.setPaused(true);
    this.adventure.open(id);
    this.engine.setOutfit(this.adventure.outfit()); // cowboy at the Cattle Farm
    this.announcement.set(`Entered ${this.adventure.byId(id)?.title}`);
    this.busy = false;
  }

  async exit(): Promise<void> {
    if (this.sessionId()) await this.host.exit();
    this.adventure.close();
    // John keeps the checkpoint's outfit on the map until he heads somewhere else (see travel()).
    this.engine.setPaused(false);
    await this.engine.zoomOut();
  }

  async completed(cp: CheckpointConfig): Promise<void> {
    if (this.sessionId()) await this.host.complete(cp.id);
    this.adventure.complete(cp.id);
    await this.exit();
    this.engine.celebrate();
    this.audio.play('fanfare');
    const next = this.adventure.next();
    this.announcement.set(next ? `${cp.title} completed. Next: ${next.title}.` : `${cp.title} completed.`);
    if (next) {
      await new Promise((r) => setTimeout(r, 1700));
      await this.travel(next.id);
    }
  }

  reset(): void {
    this.adventure.reset();
    this.rewards.reset();
    this.engine.placeAt(null);
  }

  protected onKey(e: KeyboardEvent): void {
    if (this.adventure.active() || (e.target as HTMLElement)?.tagName === 'INPUT') return;
    if (e.key === 'Enter' && (e.target as HTMLElement)?.tagName !== 'BUTTON') {
      const at = this.adventure.standingAt();
      if (at) void this.enter(at);
    } else if (e.key === 'n' || e.key === 'N') void this.goNext();
  }

  private async travel(id: string): Promise<void> {
    if (this.adventure.traveling() || this.adventure.statusOf(id) === 'locked') return;
    this.adventure.notice.set(null);
    this.adventure.traveling.set(true);
    this.adventure.arrive(null);
    this.announcement.set(`Traveling to ${this.adventure.byId(id)?.title}`);
    // Dressed for where he is going: cowboy on the way to the Cattle Farm, formal elsewhere.
    this.engine.setOutfit(this.adventure.byId(id)?.characterOutfit ?? 'formal');
    try {
      if (this.engine.ready()) await this.engine.travelTo(id);
      else this.adventure.arrive(id); // No renderer (still loading or no WebGL): arrive instantly.
    } finally {
      this.adventure.traveling.set(false);
    }
  }
}
