import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { BUCKET_LIST_WORLD } from '@bla/adventure-config';
import { QUESTIONS_BY_ID } from '@bla/adventure-config/questions';
import type { AnswerResponse, MiniGameType, QuestionDefinition, SessionPhase } from '@bla/game-models';
import { canTransition, checkpointStatus, evaluateAnswer, normalizeCheckpointScore, scoreAnswer, seededShuffle, toPublicQuestion, type Evaluation } from '@bla/game-rules';
import {
  DEFAULT_SESSION_SETTINGS,
  FINAL_QUESTION_COUNT,
  PRIZE_LADDER,
  GAME_IDEAS,
  type FeedbackInput,
  type FeedbackSummary,
  SETTINGS_LIMITS,
  type SettingsPatch,
  type Lifeline,
  type LifelineResult,
  PARTICIPANT_AVATARS,
  type AnswerResult,
  type ErrorCode,
  type LeaderboardEntry,
  type LiveQuestion,
  type ParticipantSelf,
  type ParticipantView,
  type Reveal,
  type SessionSettings,
  type SessionSnapshot,
} from '@bla/contracts';

import type { SessionStore } from './session-store';

export class GameError extends Error {
  constructor(readonly code: ErrorCode) {
    super(code);
  }
}

interface Answer {
  response: AnswerResponse;
  receivedAt: number;
  evaluation: Evaluation;
  gained: number;
}

interface Participant {
  id: string;
  displayName: string;
  avatarId: string;
  reconnectToken: string;
  connected: boolean;
  ready: boolean;
  streak: number;
  /** checkpointId → raw points */
  raw: Record<string, number>;
  inventory: string[];
  lastRank: number;
  /** checkpointId → correct answers */
  correct: Record<string, number>;
  lifelinesUsed: Lifeline[];
}

interface ActiveQuestion {
  def: QuestionDefinition;
  live: LiveQuestion;
  checkpointId: string;
  answers: Map<string, Answer>;
  revealed: boolean;
  /** Personal deadlines from the extra-time lifeline. */
  extended: Map<string, number>;
}

export interface Session {
  id: string;
  pin: string;
  hostToken: string;
  joinUrl: string;
  phase: SessionPhase;
  version: number;
  createdAt: number;
  lastActivity: number;
  settings: SessionSettings;
  participants: Map<string, Participant>;
  currentCheckpointId: string | null;
  completed: string[];
  /** checkpointId → number of questions asked */
  asked: Record<string, number>;
  question: ActiveQuestion | null;
  seenEvents: Set<string>;
  finalQuestionIds: string[];
  /** participantId → end-of-game rating (missing in sessions saved before ratings existed). */
  feedback?: Record<string, { rating: number; ideas: string[]; comment: string; at: number }>;
  /** Phones show the rating form. */
  feedbackOpen?: boolean;
}

/** Accept answers a little after the deadline to absorb network latency. */
const GRACE_MS = 600;
export const FINAL_ID = 'millionaire-arena';
const EXTRA_TIME_MS = 15_000;
/** Harder question types climb the ladder later. */
const TYPE_DIFFICULTY: Partial<Record<string, number>> = { 'grammar-correction': 1, listening: 1, dialogue: 0.5 };
const NAME_MAX = 20;
export const SESSION_TTL_MS = 6 * 60 * 60 * 1000;

/**
 * Authoritative game state for all live sessions (single instance, in memory).
 * Every rule lives here — the gateway only translates sockets ↔ method calls.
 */
export class SessionManager {
  private readonly sessions = new Map<string, Session>();
  private readonly byPin = new Map<string, string>();

  constructor(
    private readonly now: () => number = Date.now,
    private readonly store: SessionStore | null = null,
  ) {
    // Restore sessions saved before a restart (expired ones are discarded).
    for (const s of store?.loadAll() ?? []) {
      if (this.expired(s)) {
        store?.remove(s.id);
        continue;
      }
      for (const p of s.participants.values()) p.connected = false; // they reconnect with their tokens
      s.settings = { ...DEFAULT_SESSION_SETTINGS, ...s.settings }; // sessions saved before a setting existed get its default
      this.sessions.set(s.id, s);
      this.byPin.set(s.pin, s.id);
    }
  }

  /** Sessions restored from disk, for the gateway to resume timers. */
  all(): Session[] {
    return [...this.sessions.values()];
  }

  flush(): void {
    this.store?.flush();
  }

  // ------------------------------------------------------------------ sessions

  create(webOrigin: string, settings: Partial<SessionSettings> = {}): Session {
    let pin: string;
    do pin = String(randomInt(100000, 1000000));
    while (this.byPin.has(pin));
    const s: Session = {
      id: randomUUID(),
      pin,
      hostToken: randomBytes(24).toString('base64url'),
      joinUrl: `${webOrigin.replace(/\/$/, '')}/join/${pin}`,
      phase: 'LOBBY',
      version: 0,
      createdAt: this.now(),
      lastActivity: this.now(),
      settings: { ...DEFAULT_SESSION_SETTINGS, ...settings },
      participants: new Map(),
      currentCheckpointId: null,
      completed: [],
      asked: {},
      question: null,
      seenEvents: new Set(),
      finalQuestionIds: [],
    };
    this.sessions.set(s.id, s);
    this.byPin.set(pin, s.id);
    return s;
  }

  get(sessionId: string): Session {
    const s = this.sessions.get(sessionId);
    if (!s || this.expired(s)) throw new GameError('NOT_FOUND');
    return s;
  }

  authorizeHost(sessionId: string, hostToken: string): Session {
    const s = this.get(sessionId);
    if (!safeEqual(s.hostToken, hostToken)) throw new GameError('UNAUTHORIZED');
    return s;
  }

  /** Returns false if this eventId was already processed (idempotency). */
  firstTime(s: Session, eventId: string): boolean {
    if (!eventId || s.seenEvents.has(eventId)) return false;
    s.seenEvents.add(eventId);
    if (s.seenEvents.size > 5000) s.seenEvents = new Set([...s.seenEvents].slice(-2500));
    return true;
  }

  sweepExpired(): string[] {
    const gone: string[] = [];
    for (const s of this.sessions.values())
      if (this.expired(s)) {
        this.sessions.delete(s.id);
        this.store?.remove(s.id);
        this.byPin.delete(s.pin);
        gone.push(s.id);
      }
    return gone;
  }

  /** Host changes settings. Invalid values are rejected; time changes apply from the next question. */
  updateSettings(s: Session, patch: SettingsPatch): SessionSettings {
    if (!patch || typeof patch !== 'object') throw new GameError('VALIDATION');
    const next: SessionSettings = { ...s.settings, lifelines: { ...s.settings.lifelines } };
    if (patch.maxParticipants !== undefined) {
      const n = patch.maxParticipants;
      const { min, max } = SETTINGS_LIMITS.maxParticipants;
      if (!Number.isInteger(n) || n < min || n > max || n < s.participants.size) throw new GameError('VALIDATION');
      next.maxParticipants = n;
    }
    if (patch.allowLateJoin !== undefined) {
      if (typeof patch.allowLateJoin !== 'boolean') throw new GameError('VALIDATION');
      next.allowLateJoin = patch.allowLateJoin;
    }
    if (patch.questionTimeMultiplier !== undefined) {
      if (!(SETTINGS_LIMITS.questionTimeMultiplier as readonly number[]).includes(patch.questionTimeMultiplier)) throw new GameError('VALIDATION');
      next.questionTimeMultiplier = patch.questionTimeMultiplier;
    }
    if (patch.questionsPerCheckpoint !== undefined) {
      const n = patch.questionsPerCheckpoint;
      const { min, max } = SETTINGS_LIMITS.questionsPerCheckpoint;
      if (!Number.isInteger(n) || n < min || n > max) throw new GameError('VALIDATION');
      next.questionsPerCheckpoint = n;
    }
    if (patch.lifelines !== undefined) {
      for (const [k, v] of Object.entries(patch.lifelines)) {
        if (!(k in next.lifelines) || typeof v !== 'boolean') throw new GameError('VALIDATION');
        next.lifelines[k as Lifeline] = v;
      }
    }
    s.settings = next;
    this.bump(s);
    return next;
  }

  // ------------------------------------------------------------------ participants

  /** `avatarId` is the player's pick; unknown or missing → the next one in turn (several players may share one). */
  join(pin: string, rawName: string, avatarId?: string): { session: Session; participant: Participant } {
    const id = this.byPin.get(String(pin).trim());
    if (!id) throw new GameError('NOT_FOUND');
    const s = this.get(id);
    if (s.phase === 'SESSION_COMPLETED' || s.phase === 'CANCELLED') throw new GameError('NOT_FOUND');
    if (s.phase !== 'LOBBY' && !s.settings.allowLateJoin) throw new GameError('LATE_JOIN_CLOSED');
    const displayName = rawName.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
    if (displayName.length < 2) throw new GameError('VALIDATION');
    if (s.participants.size >= s.settings.maxParticipants) throw new GameError('SESSION_FULL');
    const taken = [...s.participants.values()].some((p) => p.displayName.toLowerCase() === displayName.toLowerCase());
    if (taken) throw new GameError('NAME_TAKEN');
    const p: Participant = {
      id: randomUUID(),
      displayName,
      avatarId: (PARTICIPANT_AVATARS as readonly string[]).includes(avatarId ?? '') ? avatarId! : PARTICIPANT_AVATARS[s.participants.size % PARTICIPANT_AVATARS.length],
      reconnectToken: randomBytes(24).toString('base64url'),
      connected: true,
      ready: false,
      streak: 0,
      raw: {},
      inventory: [],
      lastRank: 0,
      correct: {},
      lifelinesUsed: [],
    };
    s.participants.set(p.id, p);
    this.touch(s);
    return { session: s, participant: p };
  }

  reconnect(sessionId: string, token: string): { session: Session; participant: Participant } {
    const s = this.get(sessionId);
    const p = [...s.participants.values()].find((x) => safeEqual(x.reconnectToken, token));
    if (!p) throw new GameError('UNAUTHORIZED');
    p.connected = true;
    return { session: s, participant: p };
  }

  setConnected(s: Session, participantId: string, connected: boolean): void {
    const p = s.participants.get(participantId);
    if (p) p.connected = connected;
    this.touch(s);
  }

  setReady(s: Session, participantId: string, ready: boolean): void {
    const p = s.participants.get(participantId);
    if (!p) throw new GameError('NOT_FOUND');
    p.ready = ready;
    this.touch(s);
  }

  remove(s: Session, participantId: string): void {
    if (!s.participants.delete(participantId)) throw new GameError('NOT_FOUND');
    s.question?.answers.delete(participantId);
    this.touch(s);
  }

  // ------------------------------------------------------------------ flow (host)

  start(s: Session): void {
    this.go(s, 'WORLD_MAP');
  }

  enterCheckpoint(s: Session, checkpointId: string): void {
    const cp = BUCKET_LIST_WORLD.checkpoints.find((c) => c.id === checkpointId);
    if (!cp) throw new GameError('NOT_FOUND');
    if (checkpointStatus(cp, new Set(s.completed)) === 'locked') throw new GameError('INVALID_STATE');
    if (s.phase === 'LOBBY') throw new GameError('INVALID_STATE');
    s.currentCheckpointId = checkpointId;
    s.phase = 'EXPLORING';
    this.bump(s);
  }

  startQuestion(s: Session, questionId: string, index: number, count: number, miniGame: MiniGameType = 'multiple-choice'): LiveQuestion {
    if (!s.currentCheckpointId) throw new GameError('INVALID_STATE');
    if (s.question && !s.question.revealed) throw new GameError('INVALID_STATE');
    const def = QUESTIONS_BY_ID.get(questionId);
    const final = s.currentCheckpointId === FINAL_ID;
    const allowed = final ? s.finalQuestionIds : BUCKET_LIST_WORLD.checkpoints.find((c) => c.id === s.currentCheckpointId)?.questionIds;
    if (!def || !allowed?.includes(questionId)) throw new GameError('NOT_FOUND');
    const startedAt = this.now();
    const pub = toPublicQuestion(def);
    const live: LiveQuestion = {
      ...pub,
      // The bank lists the right answer first; shuffle so it isn't always A (ids, and so grading, are unchanged).
      options: pub.options.length > 2 ? seededShuffle(pub.options, randomInt(0x7fffffff)) : pub.options,
      startedAt,
      deadline: startedAt + def.timeLimitSec * 1000 * s.settings.questionTimeMultiplier,
      index,
      count,
      miniGame: final ? 'millionaire' : miniGame,
      ...(final ? { final: true, level: s.finalQuestionIds.indexOf(questionId) + 1 } : {}),
    };
    s.question = { def, live, checkpointId: s.currentCheckpointId, answers: new Map(), revealed: false, extended: new Map() };
    s.phase = final ? 'MILLIONAIRE_ACTIVE' : 'QUESTION_ACTIVE';
    this.bump(s);
    return live;
  }

  submit(s: Session, participantId: string, questionId: string, response: AnswerResponse): { answeredCount: number; total: number } {
    const p = s.participants.get(participantId);
    const q = s.question;
    if (!p) throw new GameError('UNAUTHORIZED');
    if (!q || q.def.id !== questionId || q.revealed) throw new GameError('INVALID_STATE');
    if (q.answers.has(participantId)) throw new GameError('DUPLICATE');
    const receivedAt = this.now();
    if (receivedAt > (q.extended.get(participantId) ?? q.live.deadline) + GRACE_MS) throw new GameError('TOO_LATE');
    if (!validResponse(q.def, response)) throw new GameError('VALIDATION');
    const evaluation = evaluateAnswer(q.def.answer, response);
    q.answers.set(participantId, { response, receivedAt, evaluation, gained: 0 });
    this.touch(s);
    return { answeredCount: q.answers.size, total: this.activeCount(s) };
  }

  allAnswered(s: Session): boolean {
    return !!s.question && s.question.answers.size >= this.activeCount(s) && this.activeCount(s) > 0;
  }

  /** Scores every answer (server time only) and returns the public reveal + private results. */
  reveal(s: Session): { reveal: Reveal; results: Map<string, AnswerResult>; leaderboard: LeaderboardEntry[] } {
    const q = s.question;
    if (!q || q.revealed) throw new GameError('INVALID_STATE');
    q.revealed = true;
    // Normalize over revealed questions only, so scores don't dip while a question is open.
    s.asked[q.checkpointId] = (s.asked[q.checkpointId] ?? 0) + 1;
    const distribution: Record<string, number> = {};
    for (const p of s.participants.values()) {
      const a = q.answers.get(p.id);
      if (!a) {
        p.streak = 0;
        continue;
      }
      const limit = (q.extended.get(p.id) ?? q.live.deadline) - q.live.startedAt;
      // Millionaire final: a right answer is worth exactly its ladder value (question n = 50 × n points).
      const ladder = q.live.final ? PRIZE_LADDER[Math.min(15, q.live.level ?? q.live.index + 1) - 1] : null;
      const sc = scoreAnswer({
        evaluation: a.evaluation,
        maxPoints: q.def.maxPoints,
        timeLimitMs: limit,
        elapsedMs: a.receivedAt - q.live.startedAt,
        streak: p.streak,
        final: !!q.live.final,
      });
      a.gained = ladder !== null ? (a.evaluation.correct && a.evaluation.graded ? ladder : 0) : sc.total;
      p.streak = sc.newStreak;
      p.raw[q.checkpointId] = (p.raw[q.checkpointId] ?? 0) + a.gained;
      if (a.evaluation.correct && a.evaluation.graded) p.correct[q.checkpointId] = (p.correct[q.checkpointId] ?? 0) + 1;
      const key = a.response.kind === 'choice' ? a.response.optionId : a.evaluation.correct ? 'correct' : 'incorrect';
      distribution[key] = (distribution[key] ?? 0) + 1;
    }
    const leaderboard = this.leaderboard(s, true);
    const rankOf = new Map(leaderboard.map((e) => [e.participantId, e.rank]));
    const results = new Map<string, AnswerResult>();
    for (const p of s.participants.values()) {
      const a = q.answers.get(p.id);
      results.set(p.id, {
        questionId: q.def.id,
        answered: !!a,
        correct: !!a?.evaluation.correct,
        graded: a?.evaluation.graded ?? true,
        gained: a?.gained ?? 0,
        score: this.score(s, p),
        rank: rankOf.get(p.id) ?? 0,
        streak: p.streak,
      });
    }
    s.phase = 'ANSWER_REVEAL';
    this.bump(s);
    return {
      reveal: { questionId: q.def.id, answer: q.def.answer, explanation: q.def.explanation, distribution, answeredCount: q.answers.size },
      results,
      leaderboard,
    };
  }

  completeCheckpoint(s: Session, checkpointId: string): { leaderboard: LeaderboardEntry[]; rewards: Map<string, string[]> } {
    if (s.currentCheckpointId !== checkpointId) throw new GameError('INVALID_STATE');
    if (s.question && !s.question.revealed) throw new GameError('INVALID_STATE');
    const cp = BUCKET_LIST_WORLD.checkpoints.find((c) => c.id === checkpointId)!;
    if (!s.completed.includes(checkpointId)) s.completed.push(checkpointId);
    const rewards = new Map<string, string[]>();
    for (const p of s.participants.values()) {
      // Anyone who took part earns the checkpoint's rewards.
      if ((p.raw[checkpointId] ?? 0) > 0 || s.question?.answers.has(p.id)) {
        const ids = cp.rewards.map((r) => r.id);
        p.inventory = [...new Set([...p.inventory, ...ids])];
        rewards.set(p.id, ids);
      }
    }
    s.question = null;
    s.phase = 'CHECKPOINT_COMPLETED';
    this.bump(s);
    return { leaderboard: this.leaderboard(s, true), rewards };
  }

  exitCheckpoint(s: Session): void {
    if (s.question && !s.question.revealed) throw new GameError('INVALID_STATE');
    s.question = null;
    s.currentCheckpointId = null;
    s.phase = 'WORLD_MAP';
    this.bump(s);
  }

  /** Opens the Millionaire Arena: picks 15 single-answer questions from every checkpoint, easiest first. */
  startFinal(s: Session): string[] {
    const arena = BUCKET_LIST_WORLD.checkpoints.find((c) => c.id === FINAL_ID)!;
    if (checkpointStatus(arena, new Set(s.completed)) === 'locked') throw new GameError('INVALID_STATE');
    // Already in the final (e.g. host reloaded): just hand back the questions.
    if (s.currentCheckpointId === FINAL_ID && s.finalQuestionIds.length) return [...s.finalQuestionIds];
    if (s.question && !s.question.revealed) throw new GameError('INVALID_STATE');
    if (!s.finalQuestionIds.length) {
      // The final has its own questions (never asked in the checkpoints), easiest first;
      // ties are shuffled per session for variety.
      const seed = [...s.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
      const pool = seededShuffle([...QUESTIONS_BY_ID.values()].filter((q) => q.checkpointId === FINAL_ID && q.answer.kind === 'choice'), seed);
      s.finalQuestionIds = pool
        .sort((a, b) => a.difficulty - b.difficulty)
        .slice(0, FINAL_QUESTION_COUNT)
        .map((q) => q.id);
    }
    s.currentCheckpointId = FINAL_ID;
    s.question = null;
    s.phase = 'MILLIONAIRE_READY';
    this.bump(s);
    return [...s.finalQuestionIds];
  }

  /** Lifelines: once per participant per final, only on an open Millionaire question. */
  useLifeline(s: Session, participantId: string, questionId: string, lifeline: Lifeline): { result: LifelineResult; revealAt: number } {
    const p = s.participants.get(participantId);
    const q = s.question;
    if (!p) throw new GameError('UNAUTHORIZED');
    if (!q || q.def.id !== questionId || q.revealed || !q.live.final) throw new GameError('INVALID_STATE');
    if (!s.settings.lifelines[lifeline]) throw new GameError('VALIDATION');
    if (p.lifelinesUsed.includes(lifeline)) throw new GameError('DUPLICATE');
    if (q.answers.has(participantId)) throw new GameError('INVALID_STATE');
    if (q.def.answer.kind !== 'choice') throw new GameError('VALIDATION');
    const key = q.def.answer.optionId;
    let result: LifelineResult;
    if (lifeline === 'fifty-fifty') {
      const wrong = seededShuffle(q.def.options.filter((o) => o.id !== key).map((o) => o.id), this.now() & 0xffff);
      result = { lifeline, removeOptionIds: wrong.slice(0, Math.max(0, q.def.options.length - 2)) };
    } else if (lifeline === 'audience-poll') {
      const poll: Record<string, number> = {};
      let votes = 0;
      for (const [pid, a] of q.answers)
        if (pid !== participantId && a.response.kind === 'choice') {
          poll[a.response.optionId] = (poll[a.response.optionId] ?? 0) + 1;
          votes++;
        }
      result = { lifeline, poll, votes };
    } else {
      const deadline = Math.max(this.now(), q.live.deadline) + EXTRA_TIME_MS;
      q.extended.set(participantId, deadline);
      result = { lifeline, deadline };
    }
    p.lifelinesUsed.push(lifeline);
    this.touch(s);
    return { result, revealAt: Math.max(q.live.deadline, ...q.extended.values()) };
  }

  complete(s: Session): LeaderboardEntry[] {
    s.question = null;
    s.phase = 'SESSION_COMPLETED';
    s.feedbackOpen = true; // phones ask for a rating right after the final results
    this.bump(s);
    const ranking = this.leaderboard(s, true);
    this.store?.saveResults(s, {
      pin: s.pin,
      sessionId: s.id,
      finishedAt: new Date(this.now()).toISOString(),
      completedCheckpoints: s.completed,
      ranking: ranking.map((e) => ({ ...e, inventory: s.participants.get(e.participantId)?.inventory ?? [] })),
    });
    return ranking.slice(0, 3);
  }

  // ------------------------------------------------------------------ views

  /** Sum of per-checkpoint normalized scores: every checkpoint weighs the same. */
  score(s: Session, p: Participant): number {
    return Object.entries(p.raw).reduce((sum, [cp, raw]) => {
      // The final adds its ladder points as they are (50, 100, 150 … per right answer).
      if (cp === FINAL_ID) return sum + raw;
      return sum + normalizeCheckpointScore(raw, s.asked[cp] ?? 0);
    }, 0);
  }

  /** `commit` stores ranks so the next leaderboard can show movement. */
  leaderboard(s: Session, commit = false): LeaderboardEntry[] {
    const rows = [...s.participants.values()]
      .map((p) => ({ p, score: this.score(s, p) }))
      .sort((a, b) => b.score - a.score || a.p.displayName.localeCompare(b.p.displayName));
    let rank = 0;
    let prev = -1;
    return rows.map(({ p, score }, i) => {
      if (score !== prev) rank = i + 1;
      prev = score;
      const delta = p.lastRank ? p.lastRank - rank : 0;
      if (commit) p.lastRank = rank;
      return { participantId: p.id, displayName: p.displayName, avatarId: p.avatarId, score, rank, delta, finalCorrect: p.correct[FINAL_ID] ?? 0, finalPoints: p.raw[FINAL_ID] ?? 0 };
    });
  }

  snapshot(s: Session): SessionSnapshot {
    return {
      sessionId: s.id,
      pin: s.pin,
      phase: s.phase,
      version: s.version,
      serverTime: this.now(),
      joinUrl: s.joinUrl,
      currentCheckpointId: s.currentCheckpointId,
      completedCheckpointIds: [...s.completed],
      participants: [...s.participants.values()].map((p) => this.view(s, p)),
      activeQuestion: s.question && !s.question.revealed ? s.question.live : null,
      answeredCount: s.question?.answers.size ?? 0,
      leaderboard: [...s.participants.values()]
        .map((p) => ({ participantId: p.id, displayName: p.displayName, avatarId: p.avatarId, score: this.score(s, p), rank: p.lastRank, delta: 0, finalCorrect: p.correct[FINAL_ID] ?? 0, finalPoints: p.raw[FINAL_ID] ?? 0 }))
        .sort((a, b) => b.score - a.score),
      settings: s.settings,
      feedbackOpen: !!s.feedbackOpen,
    };
  }

  /** End-of-game rating: 1–5 stars, recommended game ideas and an optional comment (one per player; resending replaces it). */
  submitFeedback(s: Session, participantId: string, input: FeedbackInput): FeedbackSummary {
    if (!s.participants.has(participantId)) throw new GameError('UNAUTHORIZED');
    const rating = Number(input?.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new GameError('VALIDATION');
    const ideas = Array.isArray(input.ideas) ? [...new Set(input.ideas.filter((i) => (GAME_IDEAS as readonly string[]).includes(i)))] : [];
    const comment = typeof input.comment === 'string' ? input.comment.trim().slice(0, 280) : '';
    (s.feedback ??= {})[participantId] = { rating, ideas, comment, at: this.now() };
    this.touch(s);
    return this.feedbackSummary(s);
  }

  /** Host button: show the rating form on every phone (any time, e.g. right after the Millionaire final). */
  openFeedback(s: Session): FeedbackSummary {
    s.feedbackOpen = true;
    this.bump(s);
    return this.feedbackSummary(s);
  }

  feedbackSummary(s: Session): FeedbackSummary {
    const all = Object.entries(s.feedback ?? {});
    const ideas: Record<string, number> = {};
    for (const [, f] of all) for (const i of f.ideas) ideas[i] = (ideas[i] ?? 0) + 1;
    const avg = all.length ? all.reduce((sum, [, f]) => sum + f.rating, 0) / all.length : 0;
    return {
      count: all.length,
      average: Math.round(avg * 10) / 10,
      ideas,
      comments: all
        .filter(([, f]) => f.comment)
        .sort((a, b) => b[1].at - a[1].at)
        .slice(0, 12)
        .map(([pid, f]) => ({ displayName: s.participants.get(pid)?.displayName ?? 'Player', text: f.comment })),
      entries: all
        .sort((a, b) => b[1].at - a[1].at)
        .map(([pid, f]) => {
          const p = s.participants.get(pid);
          return { displayName: p?.displayName ?? 'Player', avatarId: p?.avatarId ?? '', rating: f.rating, ideas: [...f.ideas], comment: f.comment };
        }),
    };
  }

  view(s: Session, p: Participant): ParticipantView {
    return { id: p.id, displayName: p.displayName, avatarId: p.avatarId, ready: p.ready, connected: p.connected, score: this.score(s, p) };
  }

  self(s: Session, p: Participant): ParticipantSelf {
    const lb = this.leaderboard(s);
    return {
      id: p.id,
      displayName: p.displayName,
      avatarId: p.avatarId,
      score: this.score(s, p),
      rank: lb.find((e) => e.participantId === p.id)?.rank ?? 0,
      streak: p.streak,
      inventory: [...p.inventory],
      answeredQuestionId: s.question?.answers.has(p.id) ? s.question.def.id : null,
      checkpointCorrect: s.currentCheckpointId ? (p.correct[s.currentCheckpointId] ?? 0) : 0,
      finalCorrect: p.correct[FINAL_ID] ?? 0,
      finalPoints: p.raw[FINAL_ID] ?? 0,
      lifelinesUsed: [...p.lifelinesUsed],
      feedbackSent: !!s.feedback?.[p.id],
    };
  }

  participant(s: Session, id: string): Participant | undefined {
    return s.participants.get(id);
  }

  // ------------------------------------------------------------------ internals

  private activeCount(s: Session): number {
    return [...s.participants.values()].filter((p) => p.connected).length;
  }

  private go(s: Session, to: SessionPhase): void {
    if (!canTransition(s.phase, to)) throw new GameError('INVALID_STATE');
    s.phase = to;
    this.bump(s);
  }

  private bump(s: Session): void {
    s.version++;
    this.touch(s);
  }

  private touch(s: Session): void {
    s.lastActivity = this.now();
    this.store?.save(s);
  }

  private expired(s: Session): boolean {
    return this.now() - s.lastActivity > SESSION_TTL_MS;
  }
}

function safeEqual(a: string, b: string): boolean {
  if (typeof b !== 'string' || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

/** Shape validation so malformed payloads never reach the rules. */
function validResponse(q: QuestionDefinition, r: AnswerResponse): boolean {
  if (!r || typeof r !== 'object') return false;
  switch (r.kind) {
    case 'choice':
      return typeof r.optionId === 'string' && q.options.some((o) => o.id === r.optionId);
    case 'order':
      return Array.isArray(r.tokens) && r.tokens.length <= 30 && r.tokens.every((t) => typeof t === 'string' && t.length <= 60);
    case 'text':
      return typeof r.value === 'string' && r.value.length <= 300;
    case 'buckets':
      return !!r.map && typeof r.map === 'object' && Object.keys(r.map).length <= 30 && Object.values(r.map).every((v) => typeof v === 'string');
    default:
      return false;
  }
}
