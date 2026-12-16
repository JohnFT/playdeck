import { expect, test } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Own API instance so this test always runs the current server code (the shared :3000 may be an older `npm run live`).
const PORT = 3312;
const API = `http://localhost:${PORT}`;
let api: ChildProcess | null = null;

test.beforeAll(async () => {
  api = spawn('node', ['--import', 'tsx', 'src/main.ts'], {
    cwd: '../apps/api',
    env: { ...process.env, PORT: String(PORT), DATA_DIR: mkdtempSync(join(tmpdir(), 'bla-e2e-')) },
    stdio: 'ignore',
  });
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`${API}/health`)).ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('API did not start');
});
test.afterAll(() => {
  api?.kill('SIGTERM');
});

test('players pick their own avatar when joining; the big screen shows it', async ({ browser }) => {
  const useApi = `window.BLA_API_URL = ${JSON.stringify(API)};`;
  const hostCtx = await browser.newContext({ reducedMotion: 'reduce' });
  await hostCtx.addInitScript(useApi);
  const host = await hostCtx.newPage();
  await host.goto('/host');
  await host.getByRole('button', { name: /Create session/ }).click();
  await expect(host.getByAltText('QR code to join the session')).toBeVisible();
  const pin = (await host.locator('p.tracking-\\[0\\.15em\\]').textContent())!.replace(/\s/g, '');

  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, reducedMotion: 'reduce' });
  await ctx.addInitScript(useApi);
  const phone = await ctx.newPage();
  await phone.goto(`/join/${pin}`);
  // The form fits a phone screen (no horizontal overflow from the avatar grid).
  expect(await phone.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  // …and the card itself is fully on screen (the page hides overflow, so check the box, not the scroll width).
  const box = (await phone.locator('form').boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  await phone.getByLabel('Your name').fill('Juan');
  await phone.getByRole('button', { name: 'Avatar 5' }).click();
  await expect(phone.getByRole('button', { name: 'Avatar 5' })).toHaveAttribute('aria-pressed', 'true');
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(phone.getByText("You're in!")).toBeVisible();
  await expect(host.locator('img[src*="avatar-05.png"]')).toBeVisible();
});
