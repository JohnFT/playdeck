import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import { io, type Socket } from 'socket.io-client';
import { randomUUID } from 'node:crypto';
import type { Ack } from '@bla/contracts';
import { AppModule } from '../app.module';

let app: INestApplication;
let url = '';
const sockets: Socket[] = [];

const connect = async () => {
  const s = io(url, { transports: ['websocket'], forceNew: true });
  sockets.push(s);
  await new Promise<void>((r) => s.on('connect', () => r()));
  return s;
};
const call = <T = unknown>(s: Socket, ev: string, payload: unknown) => s.timeout(3000).emitWithAck(ev, payload) as Promise<Ack<T>>;
const env = (payload: unknown = {}) => ({ eventId: randomUUID(), payload });
const next = <T>(s: Socket, ev: string) => new Promise<T>((r) => s.once(ev, r));

beforeAll(async () => {
  app = await NestFactory.create(AppModule, { logger: false });
  await app.listen(0);
  url = `http://localhost:${(app.getHttpServer().address() as { port: number }).port}`;
});
afterAll(async () => {
  sockets.forEach((s) => s.close());
  await app.close();
});

describe('live session over Socket.IO', () => {
  it('runs lobby → question → reveal → rewards with three phones, and enforces permissions', async () => {
    const host = await connect();
    const created = await call<{ sessionId: string; pin: string; hostToken: string }>(host, 'session:create', { webOrigin: 'http://localhost:4200' });
    expect(created.ok).toBe(true);
    const { pin, sessionId, hostToken } = created.data!;

    // Three phones join; duplicate name rejected
    const phones = await Promise.all([connect(), connect(), connect()]);
    const names = ['Ana', 'Leo', 'Sofía'];
    const joins = await Promise.all(phones.map((p, i) => call<{ participantId: string; reconnectToken: string }>(p, 'session:join', { pin, displayName: names[i] })));
    expect(joins.every((j) => j.ok)).toBe(true);
    const dup = await call(await connect(), 'session:join', { pin, displayName: 'ana' });
    expect(dup.error).toBe('NAME_TAKEN');

    // A participant cannot drive the adventure
    expect((await call(phones[0], 'session:start', env())).error).toBe('UNAUTHORIZED');
    expect((await call(phones[0], 'session:settings', env({ maxParticipants: 99 }))).error).toBe('UNAUTHORIZED');
    expect((await call<{ maxParticipants: number }>(host, 'session:settings', env({ maxParticipants: 10 }))).data!.maxParticipants).toBe(10);
    // Another socket can't attach as host without the token
    expect((await call(await connect(), 'host:attach', { sessionId, hostToken: 'x' })).error).toBe('UNAUTHORIZED');

    expect((await call(host, 'session:start', env())).ok).toBe(true);
    expect((await call(host, 'checkpoint:enter', env({ checkpointId: 'english-academy' }))).ok).toBe(true);

    // Question goes to the phones without the answer key
    const started = next<Record<string, unknown>>(phones[0], 'question:started');
    await call(host, 'question:start', env({ questionId: 'ea-q8', index: 0, count: 1 }));
    const q = await started;
    expect(q['answer']).toBeUndefined();

    // Answers: Ana right, Leo wrong, Sofía right; Ana's duplicate (same eventId) rejected
    const results = phones.map((p) => next<{ correct: boolean; gained: number; rank: number }>(p, 'answer:result'));
    const anaEnv = env({ questionId: 'ea-q8', response: { kind: 'choice', optionId: 'a' } });
    expect((await call(phones[0], 'answer:submit', anaEnv)).ok).toBe(true);
    expect((await call(phones[0], 'answer:submit', anaEnv)).error).toBe('DUPLICATE');
    expect((await call(phones[0], 'answer:submit', env({ questionId: 'ea-q8', response: { kind: 'choice', optionId: 'b' } }))).error).toBe('DUPLICATE');
    await call(phones[1], 'answer:submit', env({ questionId: 'ea-q8', response: { kind: 'choice', optionId: 'b' } }));
    const revealed = next<{ answer: unknown; distribution: Record<string, number> }>(host, 'answer:revealed');
    await call(phones[2], 'answer:submit', env({ questionId: 'ea-q8', response: { kind: 'choice', optionId: 'a' } }));

    // Everyone answered → auto-reveal
    const reveal = await revealed;
    expect(reveal.answer).toEqual({ kind: 'choice', optionId: 'a' });
    expect(reveal.distribution).toEqual({ a: 2, b: 1 });
    const [ana, leo, sofia] = await Promise.all(results);
    expect(ana.correct && sofia.correct).toBe(true);
    expect(leo).toMatchObject({ correct: false, gained: 0, rank: 3 });

    // Rewards
    const reward = next<{ rewardIds: string[] }>(phones[0], 'reward:earned');
    const done = await call<{ leaderboard: { displayName: string }[] }>(host, 'checkpoint:complete', env({ checkpointId: 'english-academy' }));
    expect(done.data!.leaderboard).toHaveLength(3);
    expect((await reward).rewardIds).toContain('golden-key');

    // Phone drops and reconnects with its token
    phones[1].close();
    const again = await connect();
    const back = await call<{ self: { displayName: string } }>(again, 'session:reconnect', { sessionId, reconnectToken: joins[1].data!.reconnectToken });
    expect(back.data!.self.displayName).toBe('Leo');

    // Host screen reload: re-attach with the token
    const host2 = await connect();
    const snap = await call<{ participants: unknown[]; completedCheckpointIds: string[] }>(host2, 'host:attach', { sessionId, hostToken });
    expect(snap.data!.participants).toHaveLength(3);
    expect(snap.data!.completedCheckpointIds).toEqual(['english-academy']);
  });
});
