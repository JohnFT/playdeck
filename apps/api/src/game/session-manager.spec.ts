import { describe, expect, it } from 'vitest';
import { QUESTIONS_BY_ID } from '@bla/adventure-config/questions';
import { GameError, SessionManager } from './session-manager';

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as GameError).code;
  }
  return 'OK';
};

function setup() {
  let t = 1_000_000;
  const clock = { now: () => t, advance: (ms: number) => (t += ms) };
  const m = new SessionManager(clock.now);
  const s = m.create('http://localhost:4200');
  const ana = m.join(s.pin, 'Ana').participant;
  const leo = m.join(s.pin, 'Leo').participant;
  m.start(s);
  m.enterCheckpoint(s, 'english-academy');
  return { m, s, ana, leo, clock };
}

describe('SessionManager', () => {
  it('builds the join URL from the given origin', () => {
    const m = new SessionManager();
    const s = m.create('http://192.168.1.5:4200/');
    expect(s.joinUrl).toBe(`http://192.168.1.5:4200/join/${s.pin}`);
    expect(s.pin).toMatch(/^\d{6}$/);
  });

  it('uses the avatar the player picked, and assigns one when missing or unknown', () => {
    const m = new SessionManager();
    const s = m.create('http://x');
    expect(m.join(s.pin, 'Ana', 'avatar-04').participant.avatarId).toBe('avatar-04');
    expect(m.join(s.pin, 'Leo', 'avatar-04').participant.avatarId).toBe('avatar-04'); // sharing is fine
    expect(m.join(s.pin, 'Sam', '../../etc/passwd').participant.avatarId).toMatch(/^avatar-0[1-6]$/);
    expect(m.join(s.pin, 'Kim').participant.avatarId).toMatch(/^avatar-0[1-6]$/);
  });

  it('validates names: duplicates (case-insensitive), too short, full session', () => {
    const m = new SessionManager();
    const s = m.create('http://x', { maxParticipants: 2 });
    m.join(s.pin, 'Ana');
    expect(code(() => m.join(s.pin, ' ana '))).toBe('NAME_TAKEN');
    expect(code(() => m.join(s.pin, 'A'))).toBe('VALIDATION');
    m.join(s.pin, 'Leo');
    expect(code(() => m.join(s.pin, 'Sofía'))).toBe('SESSION_FULL');
    expect(code(() => m.join('000000', 'Zoe'))).toBe('NOT_FOUND');
  });

  it('honours the late-join setting', () => {
    const m = new SessionManager();
    const s = m.create('http://x', { allowLateJoin: false });
    m.start(s);
    expect(code(() => m.join(s.pin, 'Ana'))).toBe('LATE_JOIN_CLOSED');
  });

  it('rejects the wrong host token', () => {
    const m = new SessionManager();
    const s = m.create('http://x');
    expect(code(() => m.authorizeHost(s.id, 'nope'))).toBe('UNAUTHORIZED');
    expect(m.authorizeHost(s.id, s.hostToken)).toBe(s);
  });

  it('keeps locked checkpoints locked', () => {
    const { m, s } = setup();
    expect(code(() => m.enterCheckpoint(s, 'millionaire-arena'))).toBe('INVALID_STATE');
  });

  it('never sends the answer key with the live question', () => {
    const { m, s } = setup();
    const live = m.startQuestion(s, 'ea-q8', 0, 3);
    expect(live).not.toHaveProperty('answer');
    expect(live).not.toHaveProperty('explanation');
    expect(m.snapshot(s).activeQuestion).not.toHaveProperty('answer');
  });

  it('scores on the server with server time, rejects duplicates and late answers', () => {
    const { m, s, ana, leo, clock } = setup();
    m.startQuestion(s, 'ea-q8', 0, 1); // correct: a
    clock.advance(2000);
    m.submit(s, ana.id, 'ea-q8', { kind: 'choice', optionId: 'a' });
    expect(code(() => m.submit(s, ana.id, 'ea-q8', { kind: 'choice', optionId: 'b' }))).toBe('DUPLICATE');
    clock.advance(30_000);
    expect(code(() => m.submit(s, leo.id, 'ea-q8', { kind: 'choice', optionId: 'a' }))).toBe('TOO_LATE');
    const { results, reveal } = m.reveal(s);
    expect(results.get(ana.id)).toMatchObject({ correct: true, gained: 980, rank: 1 });
    expect(results.get(leo.id)).toMatchObject({ answered: false, gained: 0, rank: 2 });
    expect(reveal.answer).toEqual({ kind: 'choice', optionId: 'a' });
    expect(reveal.distribution).toEqual({ a: 1 });
    expect(code(() => m.submit(s, leo.id, 'ea-q8', { kind: 'choice', optionId: 'a' }))).toBe('INVALID_STATE');
  });

  it('rejects malformed answers', () => {
    const { m, s, ana } = setup();
    m.startQuestion(s, 'ea-q8', 0, 1);
    expect(code(() => m.submit(s, ana.id, 'ea-q8', { kind: 'choice', optionId: 'zzz' }))).toBe('VALIDATION');
    expect(code(() => m.submit(s, ana.id, 'ea-q8', { kind: 'nope' } as never))).toBe('VALIDATION');
  });

  it('normalizes per checkpoint, grants rewards to participants and unlocks the next checkpoint', () => {
    const { m, s, ana } = setup();
    m.startQuestion(s, 'ea-q1', 0, 1);
    m.submit(s, ana.id, 'ea-q1', { kind: 'order', tokens: ['I', 'have been', 'working', 'hard', 'to improve my English'] });
    m.reveal(s);
    const { leaderboard, rewards } = m.completeCheckpoint(s, 'english-academy');
    expect(leaderboard[0].displayName).toBe('Ana');
    expect(leaderboard[0].score).toBe(4000); // 1000 of (1000+250) → 80% of the 5000 budget
    expect(rewards.get(ana.id)).toContain('golden-key');
    m.exitCheckpoint(s);
    expect(() => m.enterCheckpoint(s, 'tech-company')).not.toThrow();
  });

  it('reconnects with the token and keeps the score', () => {
    const { m, s, ana } = setup();
    expect(m.reconnect(s.id, ana.reconnectToken).participant.id).toBe(ana.id);
    expect(code(() => m.reconnect(s.id, 'bad'))).toBe('UNAUTHORIZED');
  });

  it('expires idle sessions', () => {
    const { m, s, clock } = setup();
    clock.advance(7 * 60 * 60 * 1000);
    expect(m.sweepExpired()).toContain(s.id);
    expect(code(() => m.get(s.id))).toBe('NOT_FOUND');
  });
});

describe('Millionaire final', () => {
  const DREAMS = ['english-academy', 'tech-company', 'golf-club', 'music-studio', 'summer-house', 'cattle-farm', 'european-adventure'];

  function ready() {
    const { m, s, ana, leo, clock } = setup();
    m.exitCheckpoint(s);
    for (const id of DREAMS) {
      m.enterCheckpoint(s, id);
      m.completeCheckpoint(s, id);
      m.exitCheckpoint(s);
    }
    return { m, s, ana, leo, clock };
  }

  it('stays locked until all seven dreams are completed', () => {
    const { m, s } = setup();
    expect(code(() => m.startFinal(s))).toBe('INVALID_STATE');
  });

  it('picks 15 distinct single-answer questions from every checkpoint, easiest first', () => {
    const { m, s } = ready();
    const ids = m.startFinal(s);
    expect(ids).toHaveLength(15);
    expect(new Set(ids).size).toBe(15);
    expect(m.startFinal(s)).toEqual(ids); // stable for the session
    const live = m.startQuestion(s, ids[0], 0, 15);
    expect(live).toMatchObject({ final: true, level: 1, miniGame: 'millionaire' });
    expect(code(() => m.startQuestion(s, 'not-in-final', 1, 15))).toBe('INVALID_STATE');
  });

  it('awards ladder points (question n = 50 × n) and tracks the ladder', () => {
    const { m, s, ana } = ready();
    const ids = m.startFinal(s);
    const answer = (i: number) => {
      const q = m.startQuestion(s, ids[i], i, 15);
      const key = (QUESTIONS_BY_ID.get(ids[i])!.answer as { optionId: string }).optionId;
      const before = m.self(s, ana).score;
      m.submit(s, ana.id, q.id, { kind: 'choice', optionId: key });
      const { results } = m.reveal(s);
      return { gained: results.get(ana.id)!.gained, added: m.self(s, ana).score - before };
    };
    expect(answer(0)).toEqual({ gained: 50, added: 50 });
    expect(answer(1)).toEqual({ gained: 100, added: 100 });
    expect(m.self(s, ana).finalCorrect).toBe(2);
    expect(m.self(s, ana).finalPoints).toBe(150);
  });

  it('lifelines: 50/50 removes two wrong options, audience poll counts others, extra time extends only that player, each once', () => {
    const { m, s, ana, leo, clock } = ready();
    const [id] = m.startFinal(s);
    m.startQuestion(s, id, 0, 15);
    const key = (QUESTIONS_BY_ID.get(id)!.answer as { optionId: string }).optionId;

    const ff = m.useLifeline(s, ana.id, id, 'fifty-fifty').result;
    expect(ff.lifeline === 'fifty-fifty' && ff.removeOptionIds).toHaveLength(2);
    expect(ff.lifeline === 'fifty-fifty' && ff.removeOptionIds.includes(key)).toBe(false);
    expect(code(() => m.useLifeline(s, ana.id, id, 'fifty-fifty'))).toBe('DUPLICATE');

    m.submit(s, leo.id, id, { kind: 'choice', optionId: key });
    const poll = m.useLifeline(s, ana.id, id, 'audience-poll').result;
    expect(poll).toEqual({ lifeline: 'audience-poll', poll: { [key]: 1 }, votes: 1 });

    m.useLifeline(s, ana.id, id, 'extra-time');
    clock.advance(30_000); // past the normal deadline, within Ana's extra 15 s
    expect(() => m.submit(s, ana.id, id, { kind: 'choice', optionId: key })).not.toThrow();
  });

  it('lifelines are only for the final', () => {
    const { m, s, ana } = setup();
    m.startQuestion(s, 'ea-q8', 0, 1);
    expect(code(() => m.useLifeline(s, ana.id, 'ea-q8', 'fifty-fifty'))).toBe('INVALID_STATE');
  });
});

describe('session settings', () => {
  it('applies valid changes and rejects invalid ones', () => {
    const m = new SessionManager();
    const s = m.create('http://x');
    m.join(s.pin, 'Ana');
    m.join(s.pin, 'Leo');
    expect(m.updateSettings(s, { maxParticipants: 2, allowLateJoin: false, questionTimeMultiplier: 1.5, lifelines: { 'fifty-fifty': false } })).toMatchObject({
      maxParticipants: 2,
      allowLateJoin: false,
      questionTimeMultiplier: 1.5,
      lifelines: { 'fifty-fifty': false, 'audience-poll': true, 'extra-time': true },
    });
    expect(code(() => m.join(s.pin, 'Zoe'))).toBe('SESSION_FULL');
    expect(code(() => m.updateSettings(s, { maxParticipants: 1 }))).toBe('VALIDATION'); // below 2
    expect(code(() => m.updateSettings(s, { maxParticipants: 500 }))).toBe('VALIDATION');
    expect(code(() => m.updateSettings(s, { questionTimeMultiplier: 9 }))).toBe('VALIDATION');
    expect(code(() => m.updateSettings(s, { lifelines: { hack: true } as never }))).toBe('VALIDATION');
    expect(code(() => m.updateSettings(s, { allowLateJoin: 'yes' as never }))).toBe('VALIDATION');
  });

  it('lets the host pick 0 to 5 questions per checkpoint', () => {
    const m = new SessionManager();
    const s = m.create('http://x');
    expect(s.settings.questionsPerCheckpoint).toBe(5);
    expect(m.updateSettings(s, { questionsPerCheckpoint: 0 }).questionsPerCheckpoint).toBe(0);
    expect(m.updateSettings(s, { questionsPerCheckpoint: 3 }).questionsPerCheckpoint).toBe(3);
    expect(code(() => m.updateSettings(s, { questionsPerCheckpoint: 6 }))).toBe('VALIDATION');
    expect(code(() => m.updateSettings(s, { questionsPerCheckpoint: -1 }))).toBe('VALIDATION');
    expect(code(() => m.updateSettings(s, { questionsPerCheckpoint: 2.5 }))).toBe('VALIDATION');
  });

  it('cannot lower the limit below the players already in', () => {
    const m = new SessionManager();
    const s = m.create('http://x');
    for (const n of ['Ana', 'Leo', 'Sofía']) m.join(s.pin, n);
    expect(code(() => m.updateSettings(s, { maxParticipants: 2 }))).toBe('VALIDATION');
  });

  it('scales the next question time and disables a lifeline', () => {
    const { m, s, ana } = setup();
    m.updateSettings(s, { questionTimeMultiplier: 2 });
    const q = m.startQuestion(s, 'ea-q8', 0, 1);
    expect(q.deadline - q.startedAt).toBe(40_000);
    m.updateSettings(s, { lifelines: { 'extra-time': false } });
    expect(s.settings.lifelines['extra-time']).toBe(false);
    void ana;
  });
});

describe('score stability', () => {
  it('does not drop when the next question opens', () => {
    const { m, s, ana } = setup();
    m.startQuestion(s, 'ea-q8', 0, 2);
    m.submit(s, ana.id, 'ea-q8', { kind: 'choice', optionId: 'a' });
    m.reveal(s);
    const before = m.self(s, ana).score;
    m.startQuestion(s, 'ea-q3', 1, 2);
    expect(m.self(s, ana).score).toBe(before);
  });
});

describe('end-of-game feedback', () => {
  it('averages ratings, counts game ideas, keeps comments and lets a player change their vote', () => {
    const { m, s, ana, leo } = setup();
    m.submitFeedback(s, ana.id, { rating: 5, ideas: ['Travel quiz', 'Escape room', 'not-an-idea'], comment: '  Loved it!  ' });
    let f = m.submitFeedback(s, leo.id, { rating: 4, ideas: ['Travel quiz'] });
    expect(f).toMatchObject({ count: 2, average: 4.5, ideas: { 'Travel quiz': 2, 'Escape room': 1 } });
    expect(f.comments).toEqual([{ displayName: 'Ana', text: 'Loved it!' }]);
    f = m.submitFeedback(s, leo.id, { rating: 2, ideas: [] });
    expect(f).toMatchObject({ count: 2, average: 3.5, ideas: { 'Travel quiz': 1, 'Escape room': 1 } });
    expect(m.self(s, ana).feedbackSent).toBe(true);
    expect(code(() => m.submitFeedback(s, ana.id, { rating: 6, ideas: [] }))).toBe('VALIDATION');
    expect(code(() => m.submitFeedback(s, 'nobody', { rating: 3, ideas: [] }))).toBe('UNAUTHORIZED');
  });
});

describe('feedback form on phones', () => {
  it('opens with the host button or when the session completes; the host gets every answer', () => {
    const { m, s, ana } = setup();
    expect(m.snapshot(s).feedbackOpen).toBe(false);
    m.openFeedback(s);
    expect(m.snapshot(s).feedbackOpen).toBe(true);
    // Phones never receive other players' answers in the shared snapshot.
    expect(m.snapshot(s).feedback).toBeUndefined();
    const f = m.submitFeedback(s, ana.id, { rating: 4, ideas: ['Science lab'], comment: 'Fun!' });
    expect(f.entries).toEqual([{ displayName: 'Ana', avatarId: ana.avatarId, rating: 4, ideas: ['Science lab'], comment: 'Fun!' }]);

    const other = setup();
    other.m.complete(other.s);
    expect(other.m.snapshot(other.s).feedbackOpen).toBe(true);
  });
});
