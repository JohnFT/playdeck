import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import type { FeedbackSummary, LeaderboardEntry, LiveQuestion, ParticipantView, Reveal, SessionSnapshot, SettingsPatch } from '@bla/contracts';
import type { MiniGameType } from '@bla/game-models';
import { LiveSocket } from '../../core/websocket/live-socket.service';

const tokenKey = (id: string) => `bla.host.${id}`;

/** Host-side view of a live session. All authority stays on the server. */
@Injectable()
export class HostSessionStore {
  readonly socket = inject(LiveSocket);
  private readonly platform = inject(PLATFORM_ID);
  readonly snapshot = signal<SessionSnapshot | null>(null);
  readonly question = signal<LiveQuestion | null>(null);
  readonly answered = signal(0);
  readonly reveal = signal<Reveal | null>(null);
  readonly leaderboard = signal<LeaderboardEntry[]>([]);
  readonly error = signal<string | null>(null);
  /** Audience ratings and game ideas (end of the game). */
  readonly feedback = signal<FeedbackSummary | null>(null);

  readonly participants = computed<ParticipantView[]>(() => this.snapshot()?.participants ?? []);
  readonly connectedCount = computed(() => this.participants().filter((p) => p.connected).length);
  private sessionId: string | null = null;

  static saveToken(sessionId: string, token: string): void {
    try {
      sessionStorage.setItem(tokenKey(sessionId), token);
      localStorage.setItem(tokenKey(sessionId), token);
    } catch {
      /* ignore */
    }
  }

  private static readToken(sessionId: string): string | null {
    try {
      return sessionStorage.getItem(tokenKey(sessionId)) ?? localStorage.getItem(tokenKey(sessionId));
    } catch {
      return null;
    }
  }

  /** Connects and (re)attaches as host on every connect. Returns false without a valid token. */
  attach(sessionId: string): void {
    if (!isPlatformBrowser(this.platform)) return; // sockets and storage are browser-only
    this.sessionId = sessionId;
    const token = HostSessionStore.readToken(sessionId);
    if (!token) {
      this.error.set('This browser does not hold the host key for this session.');
      return;
    }
    this.socket.on('session:snapshot', (s) => this.applySnapshot(s));
    this.socket.on('question:started', (q) => {
      this.question.set(q);
      this.answered.set(0);
      this.reveal.set(null);
    });
    this.socket.on('answer:accepted', (a) => this.answered.set(a.answeredCount));
    this.socket.on('answer:revealed', (r) => this.reveal.set(r));
    this.socket.on('leaderboard:updated', (l) => this.leaderboard.set(l.entries));
    this.socket.on('feedback:updated', (f) => this.feedback.set(f));
    this.socket.onConnect(async () => {
      const r = await this.socket.call('host:attach', { sessionId, hostToken: token });
      if (r.ok && r.data) this.applySnapshot(r.data);
      else this.error.set(r.error === 'NOT_FOUND' ? 'This session no longer exists.' : 'Not authorized to host this session.');
    });
    void this.socket.connect();
  }

  private applySnapshot(s: SessionSnapshot): void {
    if (s.sessionId !== this.sessionId) return;
    this.socket.syncClock(s.serverTime);
    this.snapshot.set(s);
    if (s.leaderboard.length && !this.leaderboard().length) this.leaderboard.set(s.leaderboard);
    if (s.feedback) this.feedback.set(s.feedback);
    if (s.activeQuestion) {
      this.question.set(s.activeQuestion);
      this.answered.set(s.answeredCount);
    }
  }

  start = () => this.socket.send('session:start', {});
  updateSettings = (patch: SettingsPatch) => this.socket.send('session:settings', patch);
  remove = (participantId: string) => this.socket.send('participant:remove', { participantId });
  enter = (checkpointId: string) => this.socket.send('checkpoint:enter', { checkpointId });
  exit = () => this.socket.send('checkpoint:exit', {});
  complete = (checkpointId: string) => this.socket.send('checkpoint:complete', { checkpointId });
  finish = () => this.socket.send('session:complete', {});

  async ask(questionId: string, index: number, count: number, miniGame: MiniGameType) {
    this.reveal.set(null);
    this.answered.set(0);
    const r = await this.socket.send('question:start', { questionId, index, count, miniGame });
    if (r.ok && r.data) this.question.set(r.data);
    return r;
  }

  revealNow = () => this.socket.send('answer:reveal', {});
  startFinal = () => this.socket.send('final:start', {});

  /** Show the rating form on every phone; returns the current summary. */
  async openFeedback() {
    const r = await this.socket.send('feedback:open', {});
    if (r.ok && r.data) this.feedback.set(r.data);
    return r;
  }
}
