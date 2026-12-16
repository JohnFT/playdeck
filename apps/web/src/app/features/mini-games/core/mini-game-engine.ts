import type { MiniGameConfig, QuestionDefinition } from '@bla/game-models';

/** Common lifecycle every mini-game's rules implement (rendering lives in a separate component). */
export interface MiniGameEngine<TConfig, TAction, TState> {
  initialize(config: TConfig): Promise<void>;
  start(): void;
  handleAction(action: TAction): void;
  getState(): TState;
  pause(): void;
  resume(): void;
  complete(): void;
  destroy(): void;
}

export interface MiniGameResult {
  correct: number;
  total: number;
  points: number;
}

/** Injected into every mini-game component by MiniGameHostComponent. */
export abstract class MiniGameContext {
  abstract readonly game: MiniGameConfig;
  abstract readonly questions: readonly QuestionDefinition[];
  abstract finish(result: MiniGameResult): void;
}
