import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateQuestion } from '@bla/game-rules';
import { ASSET_MANIFEST, BUCKET_LIST_WORLD, hasAsset, questionsPerPlay } from './index';
import { BUCKET_LIST_QUESTIONS, QUESTIONS_BY_ID } from './questions';

const cps = BUCKET_LIST_WORLD.checkpoints;

describe('bucket list world', () => {
  it('has seven dreams and a final arena locked behind all of them', () => {
    expect(cps.filter((c) => !c.isFinal)).toHaveLength(7);
    const final = cps.find((c) => c.isFinal)!;
    expect(new Set(final.unlockRequirements)).toEqual(new Set(cps.filter((c) => !c.isFinal).map((c) => c.id)));
  });

  it('gives every dream four story stages, clues, a distinct main mini-game and a collectible', () => {
    const mainTypes = new Set<string>();
    for (const c of cps.filter((c) => !c.isFinal)) {
      expect(c.story.map((s) => s.type)).toEqual(['dream', 'motivation', 'progress', 'future']);
      expect(c.clues.length).toBeGreaterThanOrEqual(5);
      const main = c.miniGames.find((g) => g.role === 'main')!;
      expect(mainTypes.has(main.type)).toBe(false);
      mainTypes.add(main.type);
      expect(c.rewards.some((r) => r.kind === 'collectible')).toBe(true);
    }
  });

  it('equips the cowboy outfit only at the cattle farm', () => {
    expect(cps.filter((c) => c.characterOutfit === 'cowboy').map((c) => c.id)).toEqual(['cattle-farm']);
  });

  it('references only existing clues from story stages', () => {
    for (const c of cps) {
      const ids = new Set(c.clues.map((k) => k.id));
      for (const s of c.story) for (const id of s.clueIds) expect(ids.has(id), `${s.id} → ${id}`).toBe(true);
      for (const k of c.clues) expect(c.story.some((s) => s.id === k.storyStageId), k.id).toBe(true);
    }
  });

  it('references only known asset ids (pending assets excepted)', () => {
    for (const l of BUCKET_LIST_WORLD.environment.layers) expect(hasAsset(l.assetId), l.assetId).toBe(true);
    for (const c of cps) {
      if (c.environment.sceneAssetId) expect(hasAsset(c.environment.sceneAssetId), c.environment.sceneAssetId).toBe(true);
      for (const k of c.clues) expect(hasAsset(k.assetId), k.assetId).toBe(true);
      for (const r of c.rewards) expect(hasAsset(r.assetId), r.assetId).toBe(true);
    }
  });
});

describe('question bank', () => {
  it('is valid and unambiguous', () => {
    const errors = BUCKET_LIST_QUESTIONS.flatMap(validateQuestion);
    expect(errors).toEqual([]);
    expect(new Set(BUCKET_LIST_QUESTIONS.map((q) => q.id)).size).toBe(BUCKET_LIST_QUESTIONS.length);
  });
  it('covers every question id referenced by checkpoints and mini-games', () => {
    for (const c of cps) {
      for (const id of c.questionIds) expect(QUESTIONS_BY_ID.has(id), id).toBe(true);
      for (const g of c.miniGames) for (const id of g.questionIds) expect(c.questionIds, `${g.id}/${id}`).toContain(id);
    }
  });
  it('has an explanation for every question', () => {
    for (const q of BUCKET_LIST_QUESTIONS) expect(q.explanation.length, q.id).toBeGreaterThan(5);
  });
});

describe('asset manifest', () => {
  it('points at files that exist on disk', () => {
    const pub = fileURLToPath(new URL('../../../apps/web/public', import.meta.url));
    for (const a of ASSET_MANIFEST) expect(existsSync(join(pub, a.path)), a.path).toBe(true);
  });
  it('anchors character sprites at the feet', () => {
    const sprite = ASSET_MANIFEST.find((a) => a.category === 'sprite-sheet')!;
    expect(sprite.anchor).toEqual({ x: 0.5, y: 1 });
    expect(sprite.frames).toContain('walk-1');
  });
});

describe('questionsPerPlay', () => {
  it('splits 0–5 questions between the main and the secondary mini-game', () => {
    expect(questionsPerPlay()).toEqual({ main: 3, secondary: 2 });
    expect(questionsPerPlay(5)).toEqual({ main: 3, secondary: 2 });
    expect(questionsPerPlay(4)).toEqual({ main: 2, secondary: 2 });
    expect(questionsPerPlay(1)).toEqual({ main: 1, secondary: 0 });
    expect(questionsPerPlay(0)).toEqual({ main: 0, secondary: 0 });
    expect(questionsPerPlay(9)).toEqual({ main: 3, secondary: 2 });
  });
});
