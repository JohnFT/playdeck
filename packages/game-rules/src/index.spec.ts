import { describe, expect, it } from 'vitest';
import type { CheckpointConfig } from '@bla/game-models';
import {
  DEFAULT_SCORING,
  InvalidTransitionError,
  canTransition,
  checkpointStatus,
  evaluateAnswer,
  nextCheckpoint,
  normalizeCheckpointScore,
  resume,
  scoreAnswer,
  seededShuffle,
  toPublicQuestion,
  transition,
} from './index';

describe('evaluateAnswer', () => {
  it('accepts sentence order ignoring case and final punctuation', () => {
    const key = { kind: 'order', accepted: [['I', 'have', 'been', 'studying', 'English']] } as const;
    expect(evaluateAnswer(key, { kind: 'order', tokens: ['i', 'have', 'been', 'studying', 'English.'] }).correct).toBe(true);
    expect(evaluateAnswer(key, { kind: 'order', tokens: ['I', 'been', 'have', 'studying', 'English'] }).correct).toBe(false);
  });
  it('rejects mismatched response kinds', () => {
    expect(evaluateAnswer({ kind: 'choice', optionId: 'a' }, { kind: 'text', value: 'a' }).correct).toBe(false);
  });
  it('does not grade open predictions', () => {
    expect(evaluateAnswer({ kind: 'open' }, { kind: 'text', value: 'anything' })).toEqual({ correct: true, graded: false });
  });
  it('requires every bucket to match', () => {
    const key = { kind: 'buckets', map: { x: '1', y: '2' } } as const;
    expect(evaluateAnswer(key, { kind: 'buckets', map: { x: '1', y: '2' } }).correct).toBe(true);
    expect(evaluateAnswer(key, { kind: 'buckets', map: { x: '1', y: '1' } }).correct).toBe(false);
    expect(evaluateAnswer(key, { kind: 'buckets', map: { x: '1' } }).correct).toBe(false);
  });
});

describe('scoreAnswer', () => {
  const ok = { correct: true, graded: true };
  it('gives 80% for accuracy and up to 20% for speed', () => {
    expect(scoreAnswer({ evaluation: ok, maxPoints: 1000, timeLimitMs: 20000, elapsedMs: 0, streak: 0 }).total).toBe(1000);
    expect(scoreAnswer({ evaluation: ok, maxPoints: 1000, timeLimitMs: 20000, elapsedMs: 20000, streak: 0 }).total).toBe(800);
    expect(scoreAnswer({ evaluation: ok, maxPoints: 1000, timeLimitMs: 20000, elapsedMs: 10000, streak: 0 }).total).toBe(900);
  });
  it('gives zero and resets streak when wrong', () => {
    expect(scoreAnswer({ evaluation: { correct: false, graded: true }, maxPoints: 1000, timeLimitMs: 1, elapsedMs: 0, streak: 4 })).toMatchObject({ total: 0, newStreak: 0 });
  });
  it('clamps negative or late elapsed times (no client-trusted timing)', () => {
    expect(scoreAnswer({ evaluation: ok, maxPoints: 1000, timeLimitMs: 1000, elapsedMs: -500, streak: 0 }).total).toBe(1000);
    expect(scoreAnswer({ evaluation: ok, maxPoints: 1000, timeLimitMs: 1000, elapsedMs: 9999, streak: 0 }).total).toBe(800);
  });
  it('caps the streak bonus and doubles the final round', () => {
    expect(scoreAnswer({ evaluation: ok, maxPoints: 1000, timeLimitMs: 1000, elapsedMs: 1000, streak: 99 }).streakBonus).toBe(DEFAULT_SCORING.streakBonusCap);
    expect(scoreAnswer({ evaluation: ok, maxPoints: 1000, timeLimitMs: 1000, elapsedMs: 1000, streak: 0, final: true }).total).toBe(1600);
  });
  it('awards participation for ungraded answers without touching streak', () => {
    expect(scoreAnswer({ evaluation: { correct: true, graded: false }, maxPoints: 1000, timeLimitMs: 1, elapsedMs: 0, streak: 3 })).toMatchObject({ total: 500, newStreak: 3 });
  });
});

describe('normalizeCheckpointScore', () => {
  it('makes checkpoints with different question counts worth the same budget', () => {
    const perfect = (n: number) => n * (DEFAULT_SCORING.maxPoints + DEFAULT_SCORING.streakBonusCap);
    expect(normalizeCheckpointScore(perfect(3), 3)).toBe(DEFAULT_SCORING.checkpointBudget);
    expect(normalizeCheckpointScore(perfect(10), 10)).toBe(DEFAULT_SCORING.checkpointBudget);
    expect(normalizeCheckpointScore(0, 0)).toBe(0);
  });
});

describe('state machine', () => {
  it('follows the checkpoint lifecycle', () => {
    let s = { phase: 'LOBBY' as const, version: 0 } as ReturnType<typeof transition>;
    for (const to of ['WORLD_MAP', 'TRAVELING', 'CHECKPOINT_ARRIVAL', 'EXPLORING', 'STORYTELLING', 'MINI_GAME_READY', 'MINI_GAME_ACTIVE', 'QUESTION_ACTIVE', 'ANSWER_REVEAL', 'REWARDS', 'LEADERBOARD', 'CHECKPOINT_COMPLETED', 'NEXT_CHECKPOINT'] as const)
      s = transition(s, to);
    expect(s).toMatchObject({ phase: 'NEXT_CHECKPOINT', version: 13 });
  });
  it('rejects skipping phases', () => {
    expect(() => transition({ phase: 'LOBBY', version: 0 }, 'QUESTION_ACTIVE')).toThrow(InvalidTransitionError);
  });
  it('pauses and resumes to the same phase', () => {
    const paused = transition({ phase: 'QUESTION_ACTIVE', version: 5 }, 'PAUSED');
    expect(resume(paused)).toMatchObject({ phase: 'QUESTION_ACTIVE', version: 7 });
  });
  it('blocks everything after completion', () => {
    expect(canTransition('SESSION_COMPLETED', 'PAUSED')).toBe(false);
  });
});

describe('progression', () => {
  const cp = (id: string, order: number, req: string[]) => ({ id, order, unlockRequirements: req }) as unknown as CheckpointConfig;
  const cps = [cp('a', 1, []), cp('b', 2, ['a']), cp('final', 3, ['a', 'b'])];
  it('unlocks in order and keeps the final locked until all are done', () => {
    expect(checkpointStatus(cps[1], new Set())).toBe('locked');
    expect(nextCheckpoint(cps, new Set(['a']))?.id).toBe('b');
    expect(checkpointStatus(cps[2], new Set(['a']))).toBe('locked');
    expect(checkpointStatus(cps[2], new Set(['a', 'b']))).toBe('active');
  });
});

describe('helpers', () => {
  it('strips answer keys from public questions', () => {
    const pub = toPublicQuestion({ id: 'q', answer: { kind: 'choice', optionId: 'a' }, explanation: 'x' } as never);
    expect(pub).not.toHaveProperty('answer');
    expect(pub).not.toHaveProperty('explanation');
  });
  it('shuffles deterministically', () => {
    expect(seededShuffle([1, 2, 3, 4, 5], 42)).toEqual(seededShuffle([1, 2, 3, 4, 5], 42));
  });
});
