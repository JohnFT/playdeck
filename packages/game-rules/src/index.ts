// Pure game rules shared by the server (authoritative) and practice mode.
import type {
  AnswerKey,
  AnswerResponse,
  CheckpointConfig,
  QuestionDefinition,
  ScoringConfig,
  SessionPhase,
} from '@bla/game-models';

// ---------------- Answer evaluation ----------------

/** Lowercases, trims, collapses spaces and drops trailing punctuation. */
export function normalizeText(s: string): string {
  return s
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/[.!?,;:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface Evaluation {
  correct: boolean;
  /** Open questions (predictions) are not graded as factual: participation only. */
  graded: boolean;
}

export function evaluateAnswer(key: AnswerKey, response: AnswerResponse): Evaluation {
  switch (key.kind) {
    case 'open':
      return { correct: true, graded: false };
    case 'choice':
      return { correct: response.kind === 'choice' && response.optionId === key.optionId, graded: true };
    case 'order': {
      if (response.kind !== 'order') return { correct: false, graded: true };
      const given = normalizeText(response.tokens.join(' '));
      return { correct: key.accepted.some((a) => normalizeText(a.join(' ')) === given), graded: true };
    }
    case 'text': {
      if (response.kind !== 'text') return { correct: false, graded: true };
      const given = normalizeText(response.value);
      return { correct: key.accepted.some((a) => normalizeText(a) === given), graded: true };
    }
    case 'buckets': {
      if (response.kind !== 'buckets') return { correct: false, graded: true };
      const ids = Object.keys(key.map);
      return {
        correct: ids.length === Object.keys(response.map).length && ids.every((k) => response.map[k] === key.map[k]),
        graded: true,
      };
    }
  }
}

// ---------------- Scoring ----------------

export const DEFAULT_SCORING: ScoringConfig = {
  maxPoints: 1000,
  accuracyShare: 0.8,
  speedShare: 0.2,
  streakBonusPerAnswer: 50,
  streakBonusCap: 250,
  finalMultiplier: 2,
  checkpointBudget: 5000,
};

export interface ScoreInput {
  evaluation: Evaluation;
  maxPoints: number;
  timeLimitMs: number;
  /** Server-measured: answer receive time minus question start time. */
  elapsedMs: number;
  /** Consecutive correct answers *before* this one. */
  streak: number;
  final?: boolean;
  /** Points for ungraded (open) answers, as a share of maxPoints. */
  participationShare?: number;
}

export interface ScoreResult {
  base: number;
  speed: number;
  streakBonus: number;
  total: number;
  newStreak: number;
}

export function scoreAnswer(input: ScoreInput, cfg: ScoringConfig = DEFAULT_SCORING): ScoreResult {
  const mult = input.final ? cfg.finalMultiplier : 1;
  if (!input.evaluation.graded) {
    const p = Math.round(input.maxPoints * (input.participationShare ?? 0.5)) * mult;
    return { base: p, speed: 0, streakBonus: 0, total: p, newStreak: input.streak };
  }
  if (!input.evaluation.correct) return { base: 0, speed: 0, streakBonus: 0, total: 0, newStreak: 0 };
  const elapsed = Math.min(Math.max(input.elapsedMs, 0), input.timeLimitMs);
  const speedFactor = input.timeLimitMs > 0 ? 1 - elapsed / input.timeLimitMs : 0;
  const base = Math.round(input.maxPoints * cfg.accuracyShare);
  const speed = Math.round(input.maxPoints * cfg.speedShare * speedFactor);
  const streakBonus = Math.min(input.streak * cfg.streakBonusPerAnswer, cfg.streakBonusCap);
  return {
    base: base * mult,
    speed: speed * mult,
    streakBonus: streakBonus * mult,
    total: (base + speed + streakBonus) * mult,
    newStreak: input.streak + 1,
  };
}

/**
 * Normalizes a raw checkpoint score so every checkpoint is worth the same budget,
 * regardless of how many questions its mini-game contains.
 */
export function normalizeCheckpointScore(raw: number, questionCount: number, cfg: ScoringConfig = DEFAULT_SCORING): number {
  if (questionCount <= 0) return 0;
  const maxRaw = questionCount * (cfg.maxPoints + cfg.streakBonusCap);
  return Math.round((Math.min(raw, maxRaw) / maxRaw) * cfg.checkpointBudget);
}

// ---------------- Session state machine ----------------

const T: Record<SessionPhase, SessionPhase[]> = {
  LOBBY: ['WORLD_MAP', 'CANCELLED'],
  WORLD_MAP: ['TRAVELING', 'FINAL_ARENA', 'LEADERBOARD'],
  TRAVELING: ['CHECKPOINT_ARRIVAL', 'WORLD_MAP'],
  CHECKPOINT_ARRIVAL: ['EXPLORING'],
  EXPLORING: ['STORYTELLING', 'MINI_GAME_READY'],
  STORYTELLING: ['EXPLORING', 'MINI_GAME_READY'],
  MINI_GAME_READY: ['MINI_GAME_ACTIVE', 'QUESTION_ACTIVE'],
  MINI_GAME_ACTIVE: ['QUESTION_ACTIVE', 'ANSWER_REVEAL', 'REWARDS'],
  QUESTION_ACTIVE: ['ANSWER_REVEAL'],
  ANSWER_REVEAL: ['QUESTION_ACTIVE', 'MINI_GAME_ACTIVE', 'LEADERBOARD', 'REWARDS'],
  REWARDS: ['LEADERBOARD', 'CHECKPOINT_COMPLETED'],
  LEADERBOARD: ['CHECKPOINT_COMPLETED', 'WORLD_MAP', 'QUESTION_ACTIVE', 'MINI_GAME_ACTIVE'],
  CHECKPOINT_COMPLETED: ['NEXT_CHECKPOINT', 'FINAL_ARENA'],
  NEXT_CHECKPOINT: ['WORLD_MAP', 'TRAVELING'],
  FINAL_ARENA: ['MILLIONAIRE_READY'],
  MILLIONAIRE_READY: ['MILLIONAIRE_ACTIVE'],
  MILLIONAIRE_ACTIVE: ['ANSWER_REVEAL', 'FINAL_RESULTS'],
  FINAL_RESULTS: ['WINNER_PODIUM'],
  WINNER_PODIUM: ['SESSION_COMPLETED'],
  SESSION_COMPLETED: [],
  PAUSED: [],
  CANCELLED: [],
};

/** Phases that may be paused/cancelled from anywhere except terminal ones. */
const TERMINAL: SessionPhase[] = ['SESSION_COMPLETED', 'CANCELLED'];

export function canTransition(from: SessionPhase, to: SessionPhase): boolean {
  if (TERMINAL.includes(from)) return false;
  if (to === 'PAUSED' || to === 'CANCELLED') return from !== 'PAUSED' || to === 'CANCELLED';
  return T[from].includes(to);
}

export class InvalidTransitionError extends Error {
  constructor(
    readonly from: SessionPhase,
    readonly to: SessionPhase,
  ) {
    super(`Invalid transition ${from} → ${to}`);
  }
}

export interface PhaseState {
  phase: SessionPhase;
  /** Phase to return to on resume. */
  pausedFrom?: SessionPhase;
  version: number;
}

export function transition(state: PhaseState, to: SessionPhase): PhaseState {
  if (!canTransition(state.phase, to)) throw new InvalidTransitionError(state.phase, to);
  if (to === 'PAUSED') return { phase: 'PAUSED', pausedFrom: state.phase, version: state.version + 1 };
  return { phase: to, version: state.version + 1 };
}

export function resume(state: PhaseState): PhaseState {
  if (state.phase !== 'PAUSED' || !state.pausedFrom) throw new InvalidTransitionError(state.phase, state.phase);
  return { phase: state.pausedFrom, version: state.version + 1 };
}

// ---------------- Progression ----------------

export type CheckpointStatus = 'locked' | 'active' | 'completed';

export function checkpointStatus(cp: CheckpointConfig, completed: ReadonlySet<string>): CheckpointStatus {
  if (completed.has(cp.id)) return 'completed';
  return cp.unlockRequirements.every((r) => completed.has(r)) ? 'active' : 'locked';
}

export function nextCheckpoint(cps: readonly CheckpointConfig[], completed: ReadonlySet<string>): CheckpointConfig | null {
  return [...cps].sort((a, b) => a.order - b.order).find((c) => checkpointStatus(c, completed) === 'active') ?? null;
}

// ---------------- Questions ----------------

/** Removes answer key and explanation before sending a question to participants. */
export function toPublicQuestion(q: QuestionDefinition) {
  const { answer: _a, explanation: _e, ...pub } = q;
  return pub;
}

/** Deterministic shuffle (mulberry32) so SSR and client agree for the same seed. */
export function seededShuffle<T>(items: readonly T[], seed: number): T[] {
  const out = [...items];
  let s = seed >>> 0;
  const rnd = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Validates question definitions: unambiguous keys, options referenced exist, etc. */
export function validateQuestion(q: QuestionDefinition): string[] {
  const errs: string[] = [];
  if (!q.id) errs.push('missing id');
  if (!q.text.trim()) errs.push(`${q.id}: empty text`);
  if (q.timeLimitSec <= 0) errs.push(`${q.id}: time limit must be positive`);
  if (q.answer.kind === 'choice') {
    const key = q.answer;
    if (!q.options.some((o) => o.id === key.optionId)) errs.push(`${q.id}: answer option not in options`);
    const texts = q.options.map((o) => normalizeText(o.text));
    if (new Set(texts).size !== texts.length) errs.push(`${q.id}: duplicate options`);
  }
  if (q.answer.kind === 'order') {
    const tokens = (q.tokens ?? []).map(normalizeText).sort().join('|');
    for (const a of q.answer.accepted)
      if (a.map(normalizeText).sort().join('|') !== tokens) errs.push(`${q.id}: accepted order uses different tokens`);
  }
  if (q.answer.kind === 'buckets') {
    const bucketIds = new Set((q.buckets ?? []).map((b) => b.id));
    for (const v of Object.values(q.answer.map)) if (!bucketIds.has(v)) errs.push(`${q.id}: unknown bucket ${v}`);
  }
  return errs;
}
