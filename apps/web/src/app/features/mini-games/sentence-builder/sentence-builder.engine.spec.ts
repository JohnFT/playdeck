import { describe, expect, it } from 'vitest';
import { QUESTIONS_BY_ID } from '@bla/adventure-config/questions';
import { SentenceBuilderEngine } from './sentence-builder.engine';

const qs = ['ea-q1', 'ea-q4'].map((id) => QUESTIONS_BY_ID.get(id)!);

async function engine() {
  const e = new SentenceBuilderEngine();
  await e.initialize({ questions: qs, seed: 7, now: 0 });
  e.start();
  return e;
}

function placeInOrder(e: SentenceBuilderEngine, words: string[]) {
  for (const w of words) e.handleAction({ type: 'place', tileId: e.getState().pool.find((t) => t.text === w)!.id });
}

describe('SentenceBuilderEngine', () => {
  it('unlocks a key for a correct sentence and scores it', async () => {
    const e = await engine();
    placeInOrder(e, ['I', 'have been', 'working', 'hard', 'to improve my English']);
    e.handleAction({ type: 'check', now: 0 });
    const s = e.getState();
    expect(s.status).toBe('correct');
    expect(s.unlocked).toEqual([true, false]);
    expect(s.points).toBe(1000);
  });

  it('scores zero for a wrong order and advances to the end', async () => {
    const e = await engine();
    placeInOrder(e, ['have been', 'I', 'working', 'hard', 'to improve my English']);
    e.handleAction({ type: 'check', now: 1000 });
    expect(e.getState()).toMatchObject({ status: 'wrong', points: 0 });
    e.handleAction({ type: 'next', now: 1000 });
    expect(e.getState().index).toBe(1);
    e.handleAction({ type: 'check', now: 1000 });
    e.handleAction({ type: 'next', now: 1000 });
    expect(e.getState().status).toBe('done');
    expect(e.result()).toEqual({ correct: 0, total: 2, points: 0 });
  });

  it('ignores edits after checking (answers are final)', async () => {
    const e = await engine();
    placeInOrder(e, ['I', 'have been', 'working', 'hard', 'to improve my English']);
    e.handleAction({ type: 'check', now: 0 });
    e.handleAction({ type: 'clear' });
    expect(e.getState().placed).toHaveLength(5);
  });

  it('never starts with the tiles already solved', async () => {
    for (let seed = 0; seed < 50; seed++) {
      const e = new SentenceBuilderEngine();
      await e.initialize({ questions: qs, seed, now: 0 });
      e.start();
      expect(e.getState().pool.map((t) => t.text).join(' ')).not.toBe('I have been working hard to improve my English');
    }
  });
});
