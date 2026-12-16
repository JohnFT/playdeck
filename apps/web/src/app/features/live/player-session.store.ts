import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import type { AnswerResult, FeedbackInput, Lifeline, LiveQuestion, ParticipantSelf, Reveal, SessionSnapshot, LeaderboardEntry } from '@bla/contracts';
import type { AnswerResponse } from '@bla/game-models';
import { LiveSocket, eventId } from '../../core/websocket/live-socket.service';

export interface PlayerCredentials {
  sessionId: string;
  participantId: string;
  reconnectToken: string;
}
const KEY = 'bla.player';

/** Participant (phone) state. The phone never decides correctness or points. */
@Injectable()
export class PlayerSessionStore {
  readonly socket = inject(LiveSocket);
  private readonly platform = inject(PLATFORM_ID);
  readonly self = signal<ParticipantSelf | null>(null);
  readonly snapshot = signal<SessionSnapshot | null>(null);
  readonly question = signal<LiveQuestion | null>(null);
  readonly submittedFor = signal<string | null>(null);
  readonly result = signal<AnswerResult | null>(null);
  readonly reveal = signal<Reveal | null>(null);
  readonly rewards = signal<string[]>([]);
  readonly leaderboard = signal<LeaderboardEntry[]>([]);
  readonly podium = signal<LeaderboardEntry[] | null>(null);
  readonly status = signal<'connecting' | 'ok' | 'invalid' | 'removed'>('connecting');
  /** Lifeline effects for the current question (this phone only). */
  readonly removedOptions = signal<string[]>([]);
  readonly poll = signal<{ poll: Record<string, number>; votes: number } | null>(null);
  readonly personalDeadline = signal<number | null>(null);
  /** Why the last answer didn't go through (shown on the phone so it never fails silently). */
  readonly answerError = signal<string | null>(null);

  readonly answered = computed(() => {
    const q = this.question();
    return !!q && this.submittedFor() === q.id;
  });

  static save(c: PlayerCredentials): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(c));
    } catch {
      /* private mode: reconnection after reload won't work */
    }
  }

  static load(): PlayerCredentials | null {
    try {
      return JSON.parse(localStorage.getItem(KEY) ?? 'null') as PlayerCredentials | null;
    } catch {
      return null;
    }
  }

  start(sessionId: string): void {
    if (!isPlatformBrowser(this.platform)) return; // sockets and storage are browser-only
    const cred = PlayerSessionStore.load();
    if (!cred || cred.sessionId !== sessionId) {
      this.status.set('invalid');
      return;
    }
    const s = this.socket;
    s.on('session:snapshot', (snap) => {
      s.syncClock(snap.serverTime);
      this.snapshot.set(snap);
      if (!snap.activeQuestion && this.question() && !this.reveal()) this.question.set(null);
    });
    s.on('question:started', (q) => {
      // A fresh question is always unanswered, even with an id seen before: the final reuses
      // checkpoint questions, and the last one answered there must not stay locked.
      this.submittedFor.set(null);
      this.answerError.set(null);
      this.removedOptions.set([]);
      this.poll.set(null);
      this.personalDeadline.set(null);
      this.question.set(q);
      this.result.set(null);
      this.reveal.set(null);
    });
    s.on('answer:revealed', (r) => this.reveal.set(r));
    s.on('answer:result', (r) => {
      this.result.set(r);
      const final = !!this.question()?.final;
      const won = r.correct && r.graded ? 1 : 0;
      this.self.update((me) =>
        me
          ? {
              ...me,
              score: r.score,
              rank: r.rank,
              streak: r.streak,
              checkpointCorrect: final ? me.checkpointCorrect : me.checkpointCorrect + won,
              finalCorrect: final ? me.finalCorrect + won : me.finalCorrect,
              finalPoints: final ? (me.finalPoints ?? 0) + r.gained : me.finalPoints,
            }
          : me,
      );
    });
    s.on('reward:earned', (r) => {
      // The checkpoint is over: leave the last result and show the rewards.
      this.question.set(null);
      this.result.set(null);
      this.reveal.set(null);
      this.rewards.set(r.rewardIds);
      this.self.update((me) => (me ? { ...me, inventory: [...new Set([...me.inventory, ...r.rewardIds])] } : me));
    });
    s.on('self:updated', (me) => this.self.set(me));
    s.on('leaderboard:updated', (l) => this.leaderboard.set(l.entries));
    s.on('final:completed', (f) => this.podium.set(f.podium));
    s.on('participant:removed', () => {
      this.status.set('removed');
      try {
        localStorage.removeItem(KEY);
      } catch {
        /* ignore */
      }
      s.disconnect();
    });
    // Authenticate on every (re)connect — this is the reconnection path.
    s.onConnect(async () => {
      const r = await s.call('session:reconnect', { sessionId, reconnectToken: cred.reconnectToken });
      if (!r.ok || !r.data) {
        this.status.set('invalid');
        return;
      }
      this.status.set('ok');
      s.syncClock(r.data.snapshot.serverTime);
      this.self.set(r.data.self);
      this.snapshot.set(r.data.snapshot);
      const q = r.data.snapshot.activeQuestion;
      this.question.set(q);
      if (q && r.data.self.answeredQuestionId === q.id) this.submittedFor.set(q.id);
    });
    void s.connect();
  }

  async answer(response: AnswerResponse): Promise<boolean> {
    const q = this.question();
    if (!q || this.answered()) return false;
    this.submittedFor.set(q.id); // optimistic lock-in; the server is authoritative
    const r = await this.socket.call('answer:submit', { eventId: eventId(), payload: { questionId: q.id, response } });
    if (!r.ok && r.error !== 'DUPLICATE') {
      this.submittedFor.set(null);
      this.answerError.set(r.error ?? 'NETWORK');
      return false;
    }
    this.answerError.set(null);
    return true;
  }

  async useLifeline(lifeline: Lifeline): Promise<void> {
    const q = this.question();
    if (!q?.final || this.answered() || this.self()?.lifelinesUsed.includes(lifeline)) return;
    const r = await this.socket.call('lifeline:use', { eventId: eventId(), payload: { questionId: q.id, lifeline } });
    if (!r.ok || !r.data) return;
    this.self.update((me) => (me ? { ...me, lifelinesUsed: [...me.lifelinesUsed, lifeline] } : me));
    const d = r.data;
    if (d.lifeline === 'fifty-fifty') this.removedOptions.set(d.removeOptionIds);
    else if (d.lifeline === 'audience-poll') this.poll.set({ poll: d.poll, votes: d.votes });
    else this.personalDeadline.set(d.deadline);
  }

  /** End-of-game rating (stars, recommended game ideas, comment). */
  async sendFeedback(input: FeedbackInput): Promise<boolean> {
    const r = await this.socket.call('feedback:submit', { eventId: eventId(), payload: input });
    if (r.ok) this.self.update((me) => (me ? { ...me, feedbackSent: true } : me));
    return r.ok;
  }

  setReady = (ready: boolean) => this.socket.send('participant:ready', { ready });
}
