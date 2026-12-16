import type { Type } from '@angular/core';
import type { MiniGameType } from '@bla/game-models';

type Loader = () => Promise<Type<unknown>>;

const quiz: Loader = () => import('../quiz-runner/quiz-runner.component').then((m) => m.QuizRunnerComponent);

/**
 * Resolves the component for a mini-game type from checkpoint configuration.
 * Types not yet built fall back to the generic quiz runner (flagged in the UI and BACKLOG.md).
 */
export const MINI_GAME_REGISTRY: Partial<Record<MiniGameType, Loader>> = {
  'sentence-builder': () => import('../sentence-builder/sentence-builder.component').then((m) => m.SentenceBuilderComponent),
  // Themed question games: the runner draws each game's own pad and progress (golf holes, drum pads, …).
  dialogue: quiz,
  'grammar-golf': quiz,
  rhythm: quiz,
  'house-builder': quiz,
  'cattle-collector': quiz,
  'passport-collector': quiz,
  'multiple-choice': quiz,
  'true-or-false': quiz,
  'memory-match': quiz,
  timeline: quiz,
};

export function resolveMiniGame(type: MiniGameType): { load: Loader; fallback: boolean } {
  const load = MINI_GAME_REGISTRY[type];
  return load ? { load, fallback: false } : { load: quiz, fallback: true };
}
