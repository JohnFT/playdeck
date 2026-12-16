import { expect, test, type Browser, type Page } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { io } from 'socket.io-client';
import { randomUUID } from 'node:crypto';

// Own API so the test runs the current server code.
const PORT = 3323;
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

test('after the final, phones rate the experience (also after a reload) and the host reads every answer', async ({ browser }) => {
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
  s.close();
  await host.setViewportSize({ width: 1440, height: 810 });
  await host.reload();
  await expect(host.getByText('Preparing the adventure')).toBeHidden({ timeout: 30_000 });
  await host.getByRole('button', { name: /^8\. Millionaire Arena/ }).click();
  await host.getByRole('button', { name: /Enter Millionaire Arena/ }).click({ force: true });
  await host.getByRole('button', { name: /Start the final/ }).click();
  for (let i = 0; i < 15; i++) {
    await host.getByRole('button', { name: /Send to phones/ }).click();
    await host.getByRole('button', { name: /Reveal answer/ }).click();
    if (i < 14) await host.getByRole('button', { name: /Next question/ }).click();
  }
  await host.getByRole('button', { name: /Final results/ }).click();
  await expect(host.getByRole('button', { name: /Ask for feedback/ })).toBeVisible();
  // A phone that reloads after the final still gets the form.
  await ana.reload();
  await expect(ana.getByText('How was the experience?')).toBeVisible();
  await ana.getByRole('radio', { name: '4 stars' }).click();
  await ana.getByRole('button', { name: /Science lab/ }).click();
  await ana.getByLabel('Any other idea or comment?').fill('Great game!');
  await ana.getByRole('button', { name: 'Send feedback' }).click();
  await expect(ana.getByText('Thanks for your feedback!')).toBeVisible();
  await host.getByRole('button', { name: /Ask for feedback/ }).click();
  const [page2] = await Promise.all([host.context().waitForEvent('page'), host.getByRole('link', { name: /Read all feedback/ }).click()]);
  await expect(page2.getByText('“Great game!”')).toBeVisible({ timeout: 20_000 });
  await expect(page2.getByText(/Wants: Science lab/)).toBeVisible();
  await page2.setViewportSize({ width: 1270, height: 800 });
});
