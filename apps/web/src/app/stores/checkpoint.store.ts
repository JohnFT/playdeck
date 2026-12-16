import { Injectable, computed, signal } from '@angular/core';
import type { CheckpointConfig, InteractiveClue, StoryStage } from '@bla/game-models';

export type CheckpointStep = 'arrival' | 'explore' | 'minigame' | 'quiz' | 'rewards';

export interface MiniGameResult {
  correct: number;
  total: number;
  points: number;
}

/** State of one checkpoint visit: clues, storytelling stages, step and results. */
@Injectable()
export class CheckpointStore {
  readonly checkpoint = signal<CheckpointConfig | null>(null);
  readonly step = signal<CheckpointStep>('arrival');
  readonly revealed = signal<ReadonlySet<string>>(new Set());
  readonly focusedClueId = signal<string | null>(null);
  readonly stageIndex = signal(0);
  /** How many hints (keywords, then the starter) are shown per stage. */
  readonly hintsShown = signal<Record<string, number>>({});
  readonly presenterNotes = signal(false);
  readonly results = signal<MiniGameResult[]>([]);

  readonly clues = computed(() => this.checkpoint()?.clues ?? []);
  readonly stages = computed(() => this.checkpoint()?.story ?? []);
  readonly stage = computed<StoryStage | null>(() => this.stages()[this.stageIndex()] ?? null);
  readonly focusedClue = computed<InteractiveClue | null>(() => this.clues().find((c) => c.id === this.focusedClueId()) ?? null);
  readonly requiredFound = computed(() => this.clues().filter((c) => c.required && this.revealed().has(c.id)).length);
  readonly requiredTotal = computed(() => this.clues().filter((c) => c.required).length);
  readonly allFound = computed(() => this.requiredFound() === this.requiredTotal());
  readonly totalPoints = computed(() => this.results().reduce((a, r) => a + r.points, 0));
  readonly totalCorrect = computed(() => this.results().reduce((a, r) => a + r.correct, 0));
  readonly totalQuestions = computed(() => this.results().reduce((a, r) => a + r.total, 0));

  /** Hints available for a stage: keywords, then the optional sentence starter. */
  hintsFor(stage: StoryStage): string[] {
    return [...stage.keywords, ...(stage.speakingStarter ? [stage.speakingStarter] : [])];
  }

  shownFor(stage: StoryStage): number {
    return this.hintsShown()[stage.id] ?? 0;
  }

  load(cp: CheckpointConfig): void {
    this.checkpoint.set(cp);
    this.step.set('arrival');
    this.revealed.set(new Set());
    this.focusedClueId.set(null);
    this.stageIndex.set(0);
    this.hintsShown.set({});
    this.results.set([]);
  }

  reveal(clue: InteractiveClue): void {
    const first = !this.revealed().has(clue.id);
    this.revealed.update((s) => new Set([...s, clue.id]));
    this.focusedClueId.set(clue.id);
    const idx = this.stages().findIndex((s) => s.id === clue.storyStageId);
    if (idx >= 0) {
      this.stageIndex.set(idx);
      // Discovering a clue reveals its keywords in the story stage.
      const stage = this.stages()[idx];
      if (first) this.hintsShown.update((h) => ({ ...h, [stage.id]: Math.min((h[stage.id] ?? 0) + 1, stage.keywords.length) }));
    }
  }

  revealNextHint(): void {
    const s = this.stage();
    if (!s) return;
    const max = this.hintsFor(s).length;
    this.hintsShown.update((h) => ({ ...h, [s.id]: Math.min((h[s.id] ?? 0) + 1, max) }));
  }

  goToStage(i: number): void {
    this.stageIndex.set(Math.min(Math.max(i, 0), this.stages().length - 1));
  }

  addResult(r: MiniGameResult): void {
    this.results.update((rs) => [...rs, r]);
  }
}
