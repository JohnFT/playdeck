import { expect, test, type Browser, type Page } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { io } from 'socket.io-client';
import { randomUUID } from 'node:crypto';

// Own API so the test runs the current server code.
const PORT = 3313;
const API = `http://localhost:${PORT}`;
const useApi = `window.BLA_API_URL = ${JSON.stringify(API)};`;
let api: ChildProcess | null = null;
const DREAMS = ['english-academy', 'tech-company', 'golf-club', 'music-studio', 'summer-house', 'cattle-farm', 'european-adventure'];

test.beforeAll(async () => {
  api = spawn('node', ['--import', 'tsx', 'src/main.ts'], { cwd: '../apps/api', env: { ...process.env, PORT: String(PORT), DATA_DIR: mkdtempSync(join(tmpdir(), 'bla-e2e-')) }, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`${API}/health`)).ok) return; } catch { /* */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('API did not start');
});
test.afterAll(() => api?.kill('SIGTERM'));

async function phone(browser: Browser, pin: string, name: string): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  await ctx.addInitScript(useApi);
  const page = await ctx.newPage();
  await page.goto(`/join/${pin}`);
  await page.getByLabel('Your name').fill(name);
  await page.getByRole('button', { name: /Join/ }).click();
  await expect(page.getByText("You're in!")).toBeVisible();
  return page;
}

test('a question id seen before can be answered again (final reuses checkpoint questions)', async ({ browser }) => {
  test.setTimeout(240_000);
  const hctx = await browser.newContext({ reducedMotion: 'reduce' });
  await hctx.addInitScript(useApi);
  const host = await hctx.newPage();
  await host.goto('/host');
  await host.getByRole('button', { name: /Create session/ }).click();
  await expect(host.getByAltText('QR code to join the session')).toBeVisible();
  const sessionId = host.url().split('/host/')[1].split('/')[0];
  const hostToken = await host.evaluate((id) => sessionStorage.getItem(`bla.host.${id}`), sessionId);
  const pin = (await host.locator('p.tracking-\\[0\\.15em\\]').textContent())!.replace(/\s/g, '');
  const ana = await phone(browser, pin, 'Ana');
  await host.getByRole('button', { name: /Start Adventure/ }).click();
  await expect(host).toHaveURL(/\/adventure$/);
  const s = io(API, { transports: ['websocket'], forceNew: true });
  const call = async (ev: string, payload: unknown) => { await new Promise((r) => setTimeout(r, 160)); return s.emitWithAck(ev, payload); };
  const env = (payload: unknown = {}) => ({ eventId: randomUUID(), payload });
  expect((await call('host:attach', { sessionId, hostToken })).ok).toBe(true);
  for (const id of DREAMS) {
    expect((await call('checkpoint:enter', env({ checkpointId: id }))).ok).toBe(true);
    expect((await call('checkpoint:complete', env({ checkpointId: id }))).ok).toBe(true);
    expect((await call('checkpoint:exit', env())).ok).toBe(true);
  }
  // Same question id twice in a row (what happens when the final reuses the last checkpoint question).
  const ids = (await call('final:start', env())).data.questionIds as string[];
  for (const round of [1, 2]) {
    expect((await call('question:start', env({ questionId: ids[0], index: 0, count: 15, miniGame: 'millionaire' }))).ok).toBe(true);
    await expect(ana.locator('button.mil').first()).toBeVisible();
    await ana.locator('button.mil').nth(1).tap();
    await expect(ana.getByText('Answer locked in!')).toBeVisible();
    expect((await call('answer:reveal', env())).ok).toBe(true);
  }
  s.close();
});
