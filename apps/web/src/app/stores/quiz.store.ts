import { Injectable, computed, signal } from '@angular/core';
import type { AnswerResponse, QuestionDefinition } from '@bla/game-models';
import { type ScoreResult, evaluateAnswer, scoreAnswer } from '@bla/game-rules';

export interface AnswerOutcome {
  questionId: string;
  correct: boolean;
  graded: boolean;
  score: ScoreResult;
  response: AnswerResponse | null;
}

/**
 * Local (practice-mode) question runner. In live sessions the same rules run on the server
 * and the client only receives the outcome.
 */
@Injectable()
export class QuizStore {
  readonly questions = signal<readonly QuestionDefinition[]>([]);
  readonly index = signal(0);
  readonly outcome = signal<AnswerOutcome | null>(null);
  readonly outcomes = signal<AnswerOutcome[]>([]);
  readonly startedAt = signal(0);
  readonly streak = signal(0);

  readonly current = computed(() => this.questions()[this.index()] ?? null);
  readonly done = computed(() => this.index() >= this.questions().length);
  readonly points = computed(() => this.outcomes().reduce((a, o) => a + o.score.total, 0));
  readonly correctCount = computed(() => this.outcomes().filter((o) => o.correct && o.graded).length);

  start(questions: readonly QuestionDefinition[], now: number): void {
    this.questions.set(questions);
    this.index.set(0);
    this.outcomes.set([]);
    this.outcome.set(null);
    this.streak.set(0);
    this.startedAt.set(now);
  }

  /** Idempotent: a second submit for the same question is ignored. */
  submit(response: AnswerResponse | null, now: number): AnswerOutcome | null {
    const q = this.current();
    if (!q || this.outcome()) return null;
    const evaluation = response ? evaluateAnswer(q.answer, response) : { correct: false, graded: true };
    const score = scoreAnswer({
      evaluation,
      maxPoints: q.maxPoints,
      timeLimitMs: q.timeLimitSec * 1000,
      elapsedMs: now - this.startedAt(),
      streak: this.streak(),
    });
    const outcome: AnswerOutcome = { questionId: q.id, correct: evaluation.correct, graded: evaluation.graded, score, response };
    this.streak.set(score.newStreak);
    this.outcome.set(outcome);
    this.outcomes.update((o) => [...o, outcome]);
    return outcome;
  }

  next(now: number): void {
    this.outcome.set(null);
    this.index.update((i) => i + 1);
    this.startedAt.set(now);
  }
}
