import type { QuestionDefinition } from '@bla/game-models';
import { evaluateAnswer, scoreAnswer, seededShuffle } from '@bla/game-rules';
import type { MiniGameEngine, MiniGameResult } from '../core/mini-game-engine';

export interface Tile {
  id: number;
  text: string;
}

export interface SentenceBuilderState {
  index: number;
  total: number;
  pool: Tile[];
  placed: Tile[];
  status: 'idle' | 'playing' | 'correct' | 'wrong' | 'done';
  unlocked: boolean[];
  points: number;
  lastGained: number;
  paused: boolean;
}

export type SentenceBuilderAction =
  | { type: 'place'; tileId: number; at?: number }
  | { type: 'remove'; tileId: number }
  | { type: 'reorder'; from: number; to: number }
  | { type: 'clear' }
  | { type: 'check'; now: number }
  | { type: 'next'; now: number };

export interface SentenceBuilderConfig {
  questions: readonly QuestionDefinition[];
  seed: number;
  now: number;
}

/** "Unlock the Words": pure rules for ordering scrambled words into a sentence. */
export class SentenceBuilderEngine implements MiniGameEngine<SentenceBuilderConfig, SentenceBuilderAction, SentenceBuilderState> {
  private cfg!: SentenceBuilderConfig;
  private state!: SentenceBuilderState;
  private startedAt = 0;
  private streak = 0;
  private correctCount = 0;

  async initialize(config: SentenceBuilderConfig): Promise<void> {
    this.cfg = config;
    this.state = { index: 0, total: config.questions.length, pool: [], placed: [], status: 'idle', unlocked: config.questions.map(() => false), points: 0, lastGained: 0, paused: false };
  }

  start(): void {
    this.load(0, this.cfg.now);
  }

  handleAction(a: SentenceBuilderAction): void {
    const s = this.state;
    if (s.paused || s.status === 'done') return;
    switch (a.type) {
      case 'place': {
        if (s.status !== 'playing') return;
        const t = s.pool.find((x) => x.id === a.tileId);
        if (!t) return;
        s.pool = s.pool.filter((x) => x.id !== t.id);
        const at = a.at ?? s.placed.length;
        s.placed = [...s.placed.slice(0, at), t, ...s.placed.slice(at)];
        break;
      }
      case 'remove': {
        if (s.status !== 'playing') return;
        const t = s.placed.find((x) => x.id === a.tileId);
        if (!t) return;
        s.placed = s.placed.filter((x) => x.id !== t.id);
        s.pool = [...s.pool, t];
        break;
      }
      case 'reorder': {
        if (s.status !== 'playing') return;
        const p = [...s.placed];
        const [m] = p.splice(a.from, 1);
        if (m) p.splice(a.to, 0, m);
        s.placed = p;
        break;
      }
      case 'clear':
        if (s.status !== 'playing') return;
        s.pool = [...s.pool, ...s.placed];
        s.placed = [];
        break;
      case 'check': {
        if (s.status !== 'playing') return;
        const q = this.cfg.questions[s.index];
        const evaluation = evaluateAnswer(q.answer, { kind: 'order', tokens: s.placed.map((t) => t.text) });
        const score = scoreAnswer({ evaluation, maxPoints: q.maxPoints, timeLimitMs: q.timeLimitSec * 1000, elapsedMs: a.now - this.startedAt, streak: this.streak });
        this.streak = score.newStreak;
        s.lastGained = score.total;
        s.points += score.total;
        s.status = evaluation.correct ? 'correct' : 'wrong';
        if (evaluation.correct) {
          this.correctCount++;
          s.unlocked = s.unlocked.map((u, i) => (i === s.index ? true : u));
        }
        break;
      }
      case 'next':
        if (s.status !== 'correct' && s.status !== 'wrong') return;
        if (s.index + 1 >= s.total) s.status = 'done';
        else this.load(s.index + 1, a.now);
        break;
    }
  }

  getState(): SentenceBuilderState {
    return { ...this.state, pool: [...this.state.pool], placed: [...this.state.placed], unlocked: [...this.state.unlocked] };
  }

  /** The accepted sentence for the current question — only used after checking. */
  solution(): string {
    const q = this.cfg.questions[this.state.index];
    return q.answer.kind === 'order' ? q.answer.accepted[0].join(' ') + '.' : '';
  }

  explanation(): string {
    return this.cfg.questions[this.state.index]?.explanation ?? '';
  }

  pause(): void {
    this.state.paused = true;
  }

  resume(): void {
    this.state.paused = false;
  }

  complete(): void {
    this.state.status = 'done';
  }

  result(): MiniGameResult {
    return { correct: this.correctCount, total: this.state.total, points: this.state.points };
  }

  destroy(): void {
    /* no resources */
  }

  private load(index: number, now: number): void {
    const q = this.cfg.questions[index];
    const tokens = q.tokens ?? [];
    let tiles = seededShuffle(tokens.map((text, id) => ({ id, text })), this.cfg.seed + index);
    // Never start already solved.
    if (q.answer.kind === 'order' && tiles.map((t) => t.text).join(' ') === q.answer.accepted[0].join(' ')) tiles = [...tiles.slice(1), tiles[0]];
    this.state = { ...this.state, index, pool: tiles, placed: [], status: 'playing', lastGained: 0 };
    this.startedAt = now;
  }
}
