// Typed Socket.IO contracts shared by apps/web and apps/api.
// Answer keys only travel in `answer:revealed`, after the host reveals a question.
import type { AnswerKey, AnswerResponse, MiniGameType, PublicQuestion, SessionPhase } from '@bla/game-models';

export type ErrorCode =
  | 'UNAUTHORIZED'
  | 'INVALID_STATE'
  | 'VALIDATION'
  | 'RATE_LIMITED'
  | 'NOT_FOUND'
  | 'DUPLICATE'
  | 'SESSION_FULL'
  | 'NAME_TAKEN'
  | 'LATE_JOIN_CLOSED'
  | 'TOO_LATE';

export interface Ack<T = unknown> {
  ok: boolean;
  error?: ErrorCode;
  data?: T;
}

/** Client-generated id makes commands idempotent (the server ignores repeats). */
export interface Envelope<T = Record<string, never>> {
  eventId: string;
  payload: T;
}

export interface ParticipantView {
  id: string;
  displayName: string;
  avatarId: string;
  ready: boolean;
  connected: boolean;
  score: number;
}

export interface LeaderboardEntry {
  participantId: string;
  displayName: string;
  avatarId: string;
  score: number;
  rank: number;
  /** Rank change since the previous leaderboard (positive = moved up). */
  delta: number;
  /** Millionaire ladder position (correct answers in the final). */
  finalCorrect?: number;
  /** Points won in the Millionaire final (same number the player's phone shows). */
  finalPoints?: number;
}

export type LiveQuestion = PublicQuestion & {
  startedAt: number;
  deadline: number;
  index: number;
  count: number;
  /** Which mini-game theme the phones render for this question. */
  miniGame: MiniGameType;
  /** Millionaire: ladder step (1–15) and double points. */
  level?: number;
  final?: boolean;
};

export type Lifeline = 'fifty-fifty' | 'audience-poll' | 'extra-time';

export type LifelineResult =
  | { lifeline: 'fifty-fifty'; removeOptionIds: string[] }
  | { lifeline: 'audience-poll'; poll: Record<string, number>; votes: number }
  | { lifeline: 'extra-time'; deadline: number };

/** Virtual prize ladder (coins) for the 15 Millionaire questions. */
/** Millionaire final: question n is worth 50 × n points (50, 100, 150 … 750); each level is worth 50 more. */
export const FINAL_STEP_POINTS = 50;
export const PRIZE_LADDER: readonly number[] = Array.from({ length: 15 }, (_, i) => FINAL_STEP_POINTS * (i + 1));
export const FINAL_QUESTION_COUNT = 15;

export interface SessionSnapshot {
  sessionId: string;
  pin: string;
  phase: SessionPhase;
  version: number;
  serverTime: number;
  joinUrl: string;
  currentCheckpointId: string | null;
  completedCheckpointIds: string[];
  participants: ParticipantView[];
  activeQuestion: LiveQuestion | null;
  answeredCount: number;
  leaderboard: LeaderboardEntry[];
  settings: SessionSettings;
  /** Phones show the rating form (opened by the host, or automatically when the final ends). */
  feedbackOpen?: boolean;
  /** Host only (host:attach): ratings and game ideas from the audience. */
  feedback?: FeedbackSummary;
}

/** Game ideas players can recommend at the end (plus a free-text comment). */
export const GAME_IDEAS = [
  'Travel quiz',
  'Job interview practice',
  'Movie & series trivia',
  'Sports challenge',
  'Escape room',
  'Music & lyrics',
  'Food & cooking',
  'Science lab',
] as const;

export interface FeedbackInput {
  /** 1–5 stars. */
  rating: number;
  /** Chosen from GAME_IDEAS. */
  ideas: string[];
  comment?: string;
}

export interface FeedbackSummary {
  count: number;
  /** Average stars, one decimal (0 when nobody rated yet). */
  average: number;
  /** How many players picked each idea. */
  ideas: Record<string, number>;
  /** Latest comments (newest first). */
  comments: { displayName: string; text: string }[];
  /** Every answer, newest first (host only). */
  entries: { displayName: string; avatarId: string; rating: number; ideas: string[]; comment: string }[];
}

export interface ParticipantSelf {
  id: string;
  displayName: string;
  avatarId: string;
  score: number;
  rank: number;
  streak: number;
  inventory: string[];
  answeredQuestionId: string | null;
  /** Correct answers in the current checkpoint (drives the phone's mini-game progress). */
  checkpointCorrect: number;
  /** Correct answers in the Millionaire final = ladder position. */
  finalCorrect: number;
  /** Points won in the Millionaire final (sum of the ladder values answered correctly). */
  finalPoints: number;
  lifelinesUsed: Lifeline[];
  /** This player already rated the experience. */
  feedbackSent?: boolean;
}

export interface SessionSettings {
  maxParticipants: number;
  allowLateJoin: boolean;
  questionTimeMultiplier: number;
  /** Questions played at each dream checkpoint (0 = explore the clues only, no questions). */
  questionsPerCheckpoint: number;
  lifelines: Record<Lifeline, boolean>;
}

export interface Reveal {
  questionId: string;
  answer: AnswerKey;
  explanation: string;
  /** optionId / "correct" / "incorrect" → count */
  distribution: Record<string, number>;
  answeredCount: number;
}

export interface AnswerResult {
  questionId: string;
  answered: boolean;
  correct: boolean;
  graded: boolean;
  gained: number;
  score: number;
  rank: number;
  streak: number;
}

// ------------------------------------------------ Host → server
export interface HostCommands {
  'session:create': (p: { webOrigin: string; settings?: Partial<SessionSettings> }, ack: (a: Ack<{ sessionId: string; pin: string; hostToken: string }>) => void) => void;
  'host:attach': (p: { sessionId: string; hostToken: string }, ack: (a: Ack<SessionSnapshot>) => void) => void;
  'session:start': (e: Envelope, ack: (a: Ack) => void) => void;
  'session:settings': (e: Envelope<SettingsPatch>, ack: (a: Ack<SessionSettings>) => void) => void;
  'participant:remove': (e: Envelope<{ participantId: string }>, ack: (a: Ack) => void) => void;
  'checkpoint:enter': (e: Envelope<{ checkpointId: string }>, ack: (a: Ack) => void) => void;
  'question:start': (e: Envelope<{ questionId: string; index: number; count: number; miniGame: MiniGameType }>, ack: (a: Ack<LiveQuestion>) => void) => void;
  'final:start': (e: Envelope, ack: (a: Ack<{ questionIds: string[] }>) => void) => void;
  'answer:reveal': (e: Envelope, ack: (a: Ack<Reveal>) => void) => void;
  'checkpoint:complete': (e: Envelope<{ checkpointId: string }>, ack: (a: Ack<{ leaderboard: LeaderboardEntry[] }>) => void) => void;
  'checkpoint:exit': (e: Envelope, ack: (a: Ack) => void) => void;
  'session:complete': (e: Envelope, ack: (a: Ack<{ podium: LeaderboardEntry[] }>) => void) => void;
  /** Ask every phone to rate the experience. */
  'feedback:open': (e: Envelope, ack: (a: Ack<FeedbackSummary>) => void) => void;
}

// ------------------------------------------------ Participant → server
export interface ParticipantCommands {
  'session:join': (p: { pin: string; displayName: string; /** One of PARTICIPANT_AVATARS; the server picks one if missing. */ avatarId?: string }, ack: (a: Ack<{ participantId: string; reconnectToken: string; sessionId: string }>) => void) => void;
  'session:reconnect': (p: { sessionId: string; reconnectToken: string }, ack: (a: Ack<{ self: ParticipantSelf; snapshot: SessionSnapshot }>) => void) => void;
  'participant:ready': (e: Envelope<{ ready: boolean }>, ack: (a: Ack) => void) => void;
  'answer:submit': (e: Envelope<{ questionId: string; response: AnswerResponse }>, ack: (a: Ack<{ accepted: true }>) => void) => void;
  'lifeline:use': (e: Envelope<{ questionId: string; lifeline: Lifeline }>, ack: (a: Ack<LifelineResult>) => void) => void;
  'feedback:submit': (e: Envelope<FeedbackInput>, ack: (a: Ack) => void) => void;
}

export type ClientCommands = HostCommands & ParticipantCommands;

// ------------------------------------------------ Server → clients
export interface ServerEvents {
  'session:snapshot': (s: SessionSnapshot) => void;
  'participant:joined': (p: ParticipantView) => void;
  'participant:left': (p: { participantId: string }) => void;
  'participant:removed': () => void;
  'question:started': (q: LiveQuestion) => void;
  'answer:accepted': (p: { questionId: string; answeredCount: number; total: number }) => void;
  'answer:revealed': (r: Reveal) => void;
  'answer:result': (r: AnswerResult) => void;
  'leaderboard:updated': (p: { entries: LeaderboardEntry[] }) => void;
  'reward:earned': (p: { rewardIds: string[]; checkpointId: string }) => void;
  'self:updated': (s: ParticipantSelf) => void;
  'final:completed': (p: { podium: LeaderboardEntry[] }) => void;
  /** Host only: ratings and game ideas so far. */
  'feedback:updated': (f: FeedbackSummary) => void;
}

export type SettingsPatch = Partial<Omit<SessionSettings, 'lifelines'>> & { lifelines?: Partial<Record<Lifeline, boolean>> };

/** Limits the host can choose from (also enforced by the server). */
export const SETTINGS_LIMITS = {
  maxParticipants: { min: 2, max: 200 },
  questionTimeMultiplier: [0.75, 1, 1.5, 2] as const,
  questionsPerCheckpoint: { min: 0, max: 5 },
};

export const DEFAULT_SESSION_SETTINGS: SessionSettings = {
  maxParticipants: 60,
  allowLateJoin: true,
  questionTimeMultiplier: 1,
  questionsPerCheckpoint: 5,
  lifelines: { 'fifty-fifty': true, 'audience-poll': true, 'extra-time': true },
};

export const PARTICIPANT_AVATARS = ['avatar-01', 'avatar-02', 'avatar-03', 'avatar-04', 'avatar-05', 'avatar-06'] as const;
/** `?v=2`: the 2026-12-15 avatars replaced older files with the same names that browsers had cached for a year. */
export const avatarUrl = (id: string) => `/assets/characters/participants/${id}.png?v=2`;
