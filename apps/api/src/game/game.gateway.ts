import { networkInterfaces } from 'node:os';
import { Inject, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { ConnectedSocket, MessageBody, type OnGatewayDisconnect, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import type { AnswerResponse, MiniGameType } from '@bla/game-models';
import type { Ack, Envelope, FeedbackInput, Lifeline, ServerEvents, SessionSettings, SettingsPatch } from '@bla/contracts';
import { GameError, SessionManager, type Session } from './session-manager';

type Role = { role: 'host'; sessionId: string } | { role: 'participant'; sessionId: string; participantId: string };
type Sock = Socket & { data: Partial<Role> & { bucket?: { tokens: number; at: number } } };

const room = (sessionId: string) => `s:${sessionId}`;
const hostRoom = (sessionId: string) => `h:${sessionId}`;

/** Socket.IO gateway: authenticates, rate-limits, calls SessionManager, broadcasts. No game rules here. */
@WebSocketGateway({ cors: { origin: true, credentials: true } })
export class GameGateway implements OnGatewayDisconnect, OnModuleDestroy, OnApplicationBootstrap {
  @WebSocketServer() private io!: Server;
  private readonly log = new Logger('Game');
  private readonly timers = new Map<string, NodeJS.Timeout>();
  private readonly sweeper = setInterval(() => this.games.sweepExpired(), 10 * 60 * 1000);

  constructor(@Inject(SessionManager) private readonly games: SessionManager) {}

  /** After a restart: re-arm the auto-reveal of any question that was open. */
  onApplicationBootstrap(): void {
    const restored = this.games.all();
    if (restored.length) this.log.log(`restored ${restored.length} session(s) from disk`);
    for (const s of restored)
      if (s.question && !s.question.revealed) {
        const at = Math.max(s.question.live.deadline, ...s.question.extended.values());
        this.schedule(s, at - Date.now() + 800, () => this.doReveal(s));
      }
  }

  onModuleDestroy(): void {
    this.games.flush();
    clearInterval(this.sweeper);
    for (const t of this.timers.values()) clearTimeout(t);
  }

  // ------------------------------------------------------------------ host

  @SubscribeMessage('session:create')
  create(@ConnectedSocket() c: Sock, @MessageBody() p: { webOrigin: string; settings?: Partial<SessionSettings> }): Ack {
    return this.run(c, () => {
      const s = this.games.create(lanOrigin(p?.webOrigin), p?.settings);
      this.bindHost(c, s);
      this.log.log(`session ${s.pin} created`);
      return { sessionId: s.id, pin: s.pin, hostToken: s.hostToken };
    });
  }

  @SubscribeMessage('host:attach')
  attach(@ConnectedSocket() c: Sock, @MessageBody() p: { sessionId: string; hostToken: string }): Ack {
    return this.run(c, () => {
      const s = this.games.authorizeHost(p?.sessionId, p?.hostToken);
      this.bindHost(c, s);
      return { ...this.games.snapshot(s), feedback: this.games.feedbackSummary(s) };
    });
  }

  @SubscribeMessage('session:start')
  start(@ConnectedSocket() c: Sock, @MessageBody() e: Envelope): Ack {
    return this.host(c, e, (s) => {
      this.games.start(s);
      this.broadcastSnapshot(s);
    });
  }

  @SubscribeMessage('session:settings')
  settings(@ConnectedSocket() c: Sock, @MessageBody() e: Envelope<SettingsPatch>): Ack {
    return this.host(c, e, (s) => {
      const settings = this.games.updateSettings(s, e.payload);
      this.broadcastSnapshot(s);
      return settings;
    });
  }

  @SubscribeMessage('participant:remove')
  removeParticipant(@ConnectedSocket() c: Sock, @MessageBody() e: Envelope<{ participantId: string }>): Ack {
    return this.host(c, e, (s) => {
      const id = e.payload.participantId;
      this.games.remove(s, id);
      for (const sock of this.socketsOf(s, id)) {
        sock.emit('participant:removed');
        sock.leave(room(s.id));
        sock.data = {};
      }
      this.emit(s, 'participant:left', { participantId: id });
      this.broadcastSnapshot(s);
    });
  }

  @SubscribeMessage('checkpoint:enter')
  enter(@ConnectedSocket() c: Sock, @MessageBody() e: Envelope<{ checkpointId: string }>): Ack {
    return this.host(c, e, (s) => {
      this.games.enterCheckpoint(s, e.payload.checkpointId);
      this.broadcastSnapshot(s);
    });
  }

  @SubscribeMessage('question:start')
  question(@ConnectedSocket() c: Sock, @MessageBody() e: Envelope<{ questionId: string; index: number; count: number; miniGame: MiniGameType }>): Ack {
    return this.host(c, e, (s) => {
      const live = this.games.startQuestion(s, e.payload.questionId, e.payload.index, e.payload.count, e.payload.miniGame);
      this.emit(s, 'question:started', live);
      // Auto-reveal at the deadline (+grace) if the host hasn't revealed yet.
      this.schedule(s, live.deadline - Date.now() + 800, () => this.doReveal(s));
      return live;
    });
  }

  @SubscribeMessage('answer:reveal')
  reveal(@ConnectedSocket() c: Sock, @MessageBody() e: Envelope): Ack {
    return this.host(c, e, (s) => this.doReveal(s));
  }

  @SubscribeMessage('checkpoint:complete')
  complete(@ConnectedSocket() c: Sock, @MessageBody() e: Envelope<{ checkpointId: string }>): Ack {
    return this.host(c, e, (s) => {
      const { leaderboard, rewards } = this.games.completeCheckpoint(s, e.payload.checkpointId);
      for (const [pid, rewardIds] of rewards) for (const sock of this.socketsOf(s, pid)) sock.emit('reward:earned', { rewardIds, checkpointId: e.payload.checkpointId });
      this.emit(s, 'leaderboard:updated', { entries: leaderboard });
      this.pushSelves(s);
      this.broadcastSnapshot(s);
      return { leaderboard };
    });
  }

  @SubscribeMessage('checkpoint:exit')
  exit(@ConnectedSocket() c: Sock, @MessageBody() e: Envelope): Ack {
    return this.host(c, e, (s) => {
      this.games.exitCheckpoint(s);
      this.broadcastSnapshot(s);
    });
  }

  @SubscribeMessage('final:start')
  finalStart(@ConnectedSocket() c: Sock, @MessageBody() e: Envelope): Ack {
    return this.host(c, e, (s) => {
      const questionIds = this.games.startFinal(s);
      this.broadcastSnapshot(s);
      return { questionIds };
    });
  }

  @SubscribeMessage('session:complete')
  finish(@ConnectedSocket() c: Sock, @MessageBody() e: Envelope): Ack {
    return this.host(c, e, (s) => {
      const podium = this.games.complete(s);
      this.emit(s, 'final:completed', { podium });
      this.broadcastSnapshot(s);
      return { podium };
    });
  }

  // ------------------------------------------------------------------ participants

  @SubscribeMessage('session:join')
  join(@ConnectedSocket() c: Sock, @MessageBody() p: { pin: string; displayName: string; avatarId?: string }): Ack {
    return this.run(c, () => {
      const { session: s, participant } = this.games.join(String(p?.pin ?? ''), String(p?.displayName ?? ''), typeof p?.avatarId === 'string' ? p.avatarId : undefined);
      this.bindParticipant(c, s, participant.id);
      this.emitHost(s, 'participant:joined', this.games.view(s, participant));
      this.broadcastSnapshot(s);
      return { participantId: participant.id, reconnectToken: participant.reconnectToken, sessionId: s.id };
    });
  }

  @SubscribeMessage('session:reconnect')
  rejoin(@ConnectedSocket() c: Sock, @MessageBody() p: { sessionId: string; reconnectToken: string }): Ack {
    return this.run(c, () => {
      const { session: s, participant } = this.games.reconnect(p?.sessionId, p?.reconnectToken);
      this.bindParticipant(c, s, participant.id);
      this.broadcastSnapshot(s);
      return { self: this.games.self(s, participant), snapshot: this.games.snapshot(s) };
    });
  }

  @SubscribeMessage('participant:ready')
  ready(@ConnectedSocket() c: Sock, @MessageBody() e: Envelope<{ ready: boolean }>): Ack {
    return this.participant(c, e, (s, pid) => {
      this.games.setReady(s, pid, !!e.payload.ready);
      this.broadcastSnapshot(s);
    });
  }

  @SubscribeMessage('answer:submit')
  submit(@ConnectedSocket() c: Sock, @MessageBody() e: Envelope<{ questionId: string; response: AnswerResponse }>): Ack {
    return this.participant(c, e, (s, pid) => {
      const r = this.games.submit(s, pid, e.payload.questionId, e.payload.response);
      this.emitHost(s, 'answer:accepted', { questionId: e.payload.questionId, ...r });
      if (this.games.allAnswered(s)) this.schedule(s, 700, () => this.doReveal(s));
      return { accepted: true };
    });
  }

  @SubscribeMessage('feedback:open')
  openFeedback(@ConnectedSocket() c: Sock, @MessageBody() e: Envelope): Ack {
    return this.host(c, e, (s) => {
      const summary = this.games.openFeedback(s);
      this.broadcastSnapshot(s);
      return summary;
    });
  }

  @SubscribeMessage('feedback:submit')
  feedback(@ConnectedSocket() c: Sock, @MessageBody() e: Envelope<FeedbackInput>): Ack {
    return this.participant(c, e, (s, pid) => {
      this.emitHost(s, 'feedback:updated', this.games.submitFeedback(s, pid, e.payload));
    });
  }

  @SubscribeMessage('lifeline:use')
  lifeline(@ConnectedSocket() c: Sock, @MessageBody() e: Envelope<{ questionId: string; lifeline: Lifeline }>): Ack {
    return this.participant(c, e, (s, pid) => {
      const { result, revealAt } = this.games.useLifeline(s, pid, e.payload.questionId, e.payload.lifeline);
      // Extra time pushes the automatic reveal for everyone (the host can still reveal manually).
      if (result.lifeline === 'extra-time') this.schedule(s, revealAt - Date.now() + 800, () => this.doReveal(s));
      this.pushSelves(s);
      return result;
    });
  }

  handleDisconnect(c: Sock): void {
    const d = c.data;
    if (d.role !== 'participant' || !d.sessionId || !d.participantId) return;
    try {
      const s = this.games.get(d.sessionId);
      if (this.socketsOf(s, d.participantId).length > 0) return;
      this.games.setConnected(s, d.participantId, false);
      this.broadcastSnapshot(s);
    } catch {
      /* session gone */
    }
  }

  // ------------------------------------------------------------------ helpers

  private doReveal(s: Session): Ack['data'] {
    this.clearTimer(s);
    if (!s.question || s.question.revealed) return undefined;
    const { reveal, results, leaderboard } = this.games.reveal(s);
    this.emit(s, 'answer:revealed', reveal);
    for (const [pid, r] of results) for (const sock of this.socketsOf(s, pid)) sock.emit('answer:result', r);
    this.emit(s, 'leaderboard:updated', { entries: leaderboard });
    return reveal;
  }

  private bindHost(c: Sock, s: Session): void {
    c.data = { role: 'host', sessionId: s.id };
    void c.join([room(s.id), hostRoom(s.id)]);
  }

  private bindParticipant(c: Sock, s: Session, participantId: string): void {
    c.data = { role: 'participant', sessionId: s.id, participantId };
    void c.join(room(s.id));
  }

  private host<T>(c: Sock, e: Envelope<T>, fn: (s: Session) => unknown): Ack {
    return this.run(c, () => {
      if (c.data.role !== 'host' || !c.data.sessionId) throw new GameError('UNAUTHORIZED');
      const s = this.games.get(c.data.sessionId);
      if (!this.games.firstTime(s, e?.eventId)) return undefined; // duplicate command: already applied
      return fn(s);
    });
  }

  private participant<T>(c: Sock, e: Envelope<T>, fn: (s: Session, pid: string) => unknown): Ack {
    return this.run(c, () => {
      if (c.data.role !== 'participant' || !c.data.sessionId || !c.data.participantId) throw new GameError('UNAUTHORIZED');
      const s = this.games.get(c.data.sessionId);
      if (!this.games.participant(s, c.data.participantId)) throw new GameError('UNAUTHORIZED');
      if (!this.games.firstTime(s, e?.eventId)) throw new GameError('DUPLICATE');
      return fn(s, c.data.participantId);
    });
  }

  private run(c: Sock, fn: () => unknown): Ack {
    if (!this.allow(c)) return { ok: false, error: 'RATE_LIMITED' };
    try {
      return { ok: true, data: fn() };
    } catch (err) {
      if (err instanceof GameError) return { ok: false, error: err.code };
      this.log.error(err);
      return { ok: false, error: 'VALIDATION' };
    }
  }

  /** Token bucket: 15 commands burst, 8/s refill, per socket. */
  private allow(c: Sock): boolean {
    const now = Date.now();
    const b = (c.data.bucket ??= { tokens: 15, at: now });
    b.tokens = Math.min(15, b.tokens + ((now - b.at) / 1000) * 8);
    b.at = now;
    if (b.tokens < 1) return false;
    b.tokens -= 1;
    return true;
  }

  private emit<E extends keyof ServerEvents>(s: Session, ev: E, ...args: Parameters<ServerEvents[E]>): void {
    this.io.to(room(s.id)).emit(ev, ...args);
  }

  private emitHost<E extends keyof ServerEvents>(s: Session, ev: E, ...args: Parameters<ServerEvents[E]>): void {
    this.io.to(hostRoom(s.id)).emit(ev, ...args);
  }

  private broadcastSnapshot(s: Session): void {
    this.emit(s, 'session:snapshot', this.games.snapshot(s));
  }

  private pushSelves(s: Session): void {
    for (const sock of this.io.sockets.sockets.values() as Iterable<Sock>) {
      const d = sock.data;
      if (d.role !== 'participant' || d.sessionId !== s.id || !d.participantId) continue;
      const p = this.games.participant(s, d.participantId);
      if (p) sock.emit('self:updated', this.games.self(s, p));
    }
  }

  private socketsOf(s: Session, participantId: string): Sock[] {
    return [...(this.io.sockets.sockets.values() as Iterable<Sock>)].filter(
      (x) => x.data.role === 'participant' && x.data.sessionId === s.id && x.data.participantId === participantId,
    );
  }

  private schedule(s: Session, ms: number, fn: () => void): void {
    this.clearTimer(s);
    this.timers.set(s.id, setTimeout(fn, Math.max(0, ms)));
  }

  private clearTimer(s: Session): void {
    const t = this.timers.get(s.id);
    if (t) clearTimeout(t);
    this.timers.delete(s.id);
  }
}

/** Phones can't open "localhost": swap it for this machine's LAN address so the QR code works. */
export function lanOrigin(origin: string | undefined): string {
  // PUBLIC_WEB_URL may be a bare host name (Render's fromService host): assume https.
  const pub = process.env['PUBLIC_WEB_URL']?.trim().replace(/\/$/, '');
  if (pub) return /^https?:\/\//.test(pub) ? pub : `https://${pub}`;
  const fallback = 'http://localhost:4200';
  let url: URL;
  try {
    url = new URL(origin ?? fallback);
  } catch {
    return fallback;
  }
  if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') {
    const ip = Object.values(networkInterfaces())
      .flat()
      .find((i) => i && i.family === 'IPv4' && !i.internal)?.address;
    if (ip) url.hostname = ip;
  }
  return url.origin;
}
