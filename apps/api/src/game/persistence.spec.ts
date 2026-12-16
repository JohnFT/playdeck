import 'reflect-metadata';
import { afterEach, describe, expect, it } from 'vitest';
import { Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { io, type Socket } from 'socket.io-client';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Ack } from '@bla/contracts';
import { SessionManager } from './session-manager';
import { FileSessionStore, deserialize, serialize } from './session-store';
import { GameGateway } from './game.gateway';

const tmp = () => mkdtempSync(join(tmpdir(), 'bla-'));

describe('session serialization', () => {
  it('round-trips Maps and Sets, including an open question with answers', () => {
    const m = new SessionManager();
    const s = m.create('http://x');
    const { participant } = m.join(s.pin, 'Ana');
    m.start(s);
    m.enterCheckpoint(s, 'english-academy');
    m.startQuestion(s, 'ea-q8', 0, 1);
    m.submit(s, participant.id, 'ea-q8', { kind: 'choice', optionId: 'a' });
    const back = deserialize(serialize(s));
    expect(back.participants.get(participant.id)?.displayName).toBe('Ana');
    expect(back.question?.answers.get(participant.id)?.response).toEqual({ kind: 'choice', optionId: 'a' });
    expect(back.question?.extended).toBeInstanceOf(Map);
    expect(back.seenEvents).toBeInstanceOf(Set);
  });
});

describe('FileSessionStore', () => {
  it('keeps saving when its folder is deleted while the server runs', () => {
    const dir = tmp();
    const store = new FileSessionStore(dir, 0);
    const m = new SessionManager(Date.now, store);
    const s = m.create('http://x');
    store.flush();
    rmSync(dir, { recursive: true, force: true });
    m.join(s.pin, 'Ana');
    store.flush();
    store.saveResults(s, { ok: true });
    expect(readdirSync(join(dir, 'sessions'))).toEqual([`${s.id}.json`]);
    expect(readdirSync(join(dir, 'results'))).toHaveLength(1);
  });

  it('restores sessions after a restart and keeps playing', () => {
    const dir = tmp();
    const m1 = new SessionManager(Date.now, new FileSessionStore(dir, 0));
    const s = m1.create('http://x');
    const ana = m1.join(s.pin, 'Ana').participant;
    m1.start(s);
    m1.enterCheckpoint(s, 'english-academy');
    m1.startQuestion(s, 'ea-q8', 0, 1);
    m1.submit(s, ana.id, 'ea-q8', { kind: 'choice', optionId: 'a' });
    m1.flush();

    const m2 = new SessionManager(Date.now, new FileSessionStore(dir, 0)); // "restart"
    const s2 = m2.authorizeHost(s.id, s.hostToken);
    expect(m2.reconnect(s.id, ana.reconnectToken).participant.displayName).toBe('Ana');
    const { results } = m2.reveal(s2);
    expect(results.get(ana.id)?.correct).toBe(true);
  });

  it('archives final results and survives a corrupt file', () => {
    const dir = tmp();
    const m = new SessionManager(Date.now, new FileSessionStore(dir, 0));
    const s = m.create('http://x');
    m.join(s.pin, 'Ana');
    m.complete(s);
    const files = readdirSync(join(dir, 'results'));
    expect(files).toHaveLength(1);
    expect(JSON.parse(readFileSync(join(dir, 'results', files[0]), 'utf8')).ranking[0].displayName).toBe('Ana');
    writeFileSync(join(dir, 'sessions', `${randomUUID()}.json`), '{broken');
    expect(() => new SessionManager(Date.now, new FileSessionStore(dir, 0))).not.toThrow();
  });
});

describe('server restart during a live game', () => {
  let app: INestApplication | null = null;
  const socks: Socket[] = [];
  afterEach(async () => {
    socks.forEach((s) => s.close());
    await app?.close();
  });

  async function boot(dir: string, port: number) {
    @Module({ providers: [{ provide: SessionManager, useFactory: () => new SessionManager(Date.now, new FileSessionStore(dir, 0)) }, GameGateway] })
    class TestModule {}
    app = await NestFactory.create(TestModule, { logger: false, abortOnError: false });
    await app.listen(port);
    return `http://localhost:${port}`;
  }
  const connect = async (url: string) => {
    const s = io(url, { transports: ['websocket'], forceNew: true, reconnectionDelay: 100 });
    socks.push(s);
    await new Promise<void>((r) => s.once('connect', () => r()));
    return s;
  };
  const call = <T = unknown>(s: Socket, ev: string, p: unknown) => s.timeout(3000).emitWithAck(ev, p) as Promise<Ack<T>>;
  const env = (payload: unknown = {}) => ({ eventId: randomUUID(), payload });

  it('host and phones get back in with their keys; scores and the open question survive', async () => {
    const dir = tmp();
    const port = 3900 + Math.floor(Math.random() * 90);
    let url = await boot(dir, port);
    const host = await connect(url);
    const { data } = await call<{ sessionId: string; pin: string; hostToken: string }>(host, 'session:create', { webOrigin: 'http://x' });
    const phone = await connect(url);
    const joined = await call<{ reconnectToken: string }>(phone, 'session:join', { pin: data!.pin, displayName: 'Ana' });
    await call(host, 'session:start', env());
    await call(host, 'checkpoint:enter', env({ checkpointId: 'english-academy' }));
    await call(host, 'question:start', env({ questionId: 'ea-q8', index: 0, count: 2, miniGame: 'multiple-choice' }));
    await call(phone, 'answer:submit', env({ questionId: 'ea-q8', response: { kind: 'choice', optionId: 'a' } }));
    await call(host, 'answer:reveal', env());
    await call(host, 'question:start', env({ questionId: 'ea-q3', index: 1, count: 2, miniGame: 'sentence-builder' }));

    // --- the API process stops and starts again
    await app!.close();
    socks.forEach((s) => s.close());
    url = await boot(dir, port);

    const host2 = await connect(url);
    const snap = await call<{ phase: string; activeQuestion: { id: string } | null }>(host2, 'host:attach', { sessionId: data!.sessionId, hostToken: data!.hostToken });
    expect(snap.ok).toBe(true);
    expect(snap.data!.activeQuestion?.id).toBe('ea-q3');
    const phone2 = await connect(url);
    const back = await call<{ self: { score: number; displayName: string } }>(phone2, 'session:reconnect', { sessionId: data!.sessionId, reconnectToken: joined.data!.reconnectToken });
    expect(back.data!.self.displayName).toBe('Ana');
    expect(back.data!.self.score).toBeGreaterThan(0);
    const ans = await call(phone2, 'answer:submit', env({ questionId: 'ea-q3', response: { kind: 'order', tokens: ['I', "haven't", 'reached', 'a C1 level', 'yet'] } }));
    expect(ans.ok).toBe(true);
  });
});
