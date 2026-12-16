import { expect, test } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { QUESTIONS_BY_ID } from '../../packages/adventure-config/src/bucket-list.questions';

/** The checkpoint plays a random subset: find the sentence-builder question from the tiles on the phone. */
async function answerFor(phone: import('@playwright/test').Page): Promise<string[]> {
  await expect(phone.getByRole('button', { name: /, add$/ }).first()).toBeVisible();
  const tiles = (await phone.getByRole('button', { name: /, add$/ }).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? ''))).map((l) => l.replace(/, add.*$/, ''));
  const key = [...tiles].sort().join('|');
  const q = [...QUESTIONS_BY_ID.values()].find((x) => x.answer.kind === 'order' && [...(x.tokens ?? [])].sort().join('|') === key)!;
  return (q.answer as { accepted: string[][] }).accepted[0];
}

test.use({ reducedMotion: 'reduce' });

// A private API instance (own port + data folder) so the test can kill and restart it.
const PORT = 3311;
const API = `http://localhost:${PORT}`;
const dataDir = mkdtempSync(join(tmpdir(), 'bla-e2e-'));
let api: ChildProcess | null = null;

async function startApi() {
  api = spawn('node', ['--import', 'tsx', 'src/main.ts'], { cwd: '../apps/api', env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir }, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`${API}/health`)).ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('API did not start');
}
async function stopApi() {
  const p = api!;
  const exited = new Promise((r) => p.once('exit', r));
  p.kill('SIGTERM'); // graceful: pending saves are flushed
  await exited;
}

test.afterAll(async () => {
  if (api && api.exitCode === null) await stopApi();
});

test('the game survives a server restart: big screen and phone reconnect, score kept', async ({ page: host, browser }) => {
  await startApi();
  const useApi = (url: string) => `window.BLA_API_URL = ${JSON.stringify(url)};`;
  await host.addInitScript(useApi(API));

  await host.goto('/host');
  await host.getByRole('button', { name: /Create session/ }).click();
  await expect(host.getByAltText('QR code to join the session')).toBeVisible();
  const pin = (await host.locator('p.tracking-\\[0\\.15em\\]').textContent())!.replace(/\s/g, '');

  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, reducedMotion: 'reduce' });
  await ctx.addInitScript(useApi(API));
  const phone = await ctx.newPage();
  await phone.goto(`/join/${pin}`);
  await phone.getByLabel('Your name').fill('Ana');
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(phone.getByText("You're in!")).toBeVisible();

  await host.getByRole('button', { name: /Start Adventure/ }).click();
  await expect(host.getByText('Preparing the adventure')).toBeHidden({ timeout: 30_000 });
  await host.getByRole('button', { name: /Next: English Academy/ }).click();
  await host.getByRole('button', { name: /Enter English Academy/ }).click({ force: true });
  await host.getByRole('button', { name: /Explore/ }).click({ force: true }).catch(() => undefined);
  await host.getByRole('button', { name: /^Play:/ }).click({ force: true });

  // Question 1: Ana answers correctly
  await host.getByRole('button', { name: /Send question 1/ }).click();
  for (const w of await answerFor(phone)) await phone.getByRole('button', { name: `${w}, add`, exact: true }).click();
  await phone.getByRole('button', { name: 'Send' }).click();
  await expect(phone.getByText('Correct!')).toBeVisible();
  const score = (await phone.getByText(/You're #1 · \d+ points/).textContent())!.match(/(\d+) points/)![1];

  // Question 2 is sent… and the server goes down
  await host.getByRole('button', { name: /Next question/ }).click();
  await host.getByRole('button', { name: /Send question 2/ }).click();
  await expect(phone.locator('#pq')).toBeVisible();
  await stopApi();
  await expect(phone.getByText('Reconnecting…')).toBeVisible();
  await expect(host.getByText('reconnecting…')).toBeVisible();

  // …and comes back: both screens recover on their own, the score is intact, the open question still works
  await startApi();
  await expect(phone.getByText('Reconnecting…')).toBeHidden({ timeout: 15_000 });
  await expect(phone.getByText(new RegExp(`${score} pts`))).toBeVisible();
  await expect(host.getByText('reconnecting…')).toBeHidden({ timeout: 15_000 });
  for (const w of await answerFor(phone)) await phone.getByRole('button', { name: `${w}, add`, exact: true }).click();
  await phone.getByRole('button', { name: 'Send' }).click();
  await expect(phone.getByText('Correct!')).toBeVisible({ timeout: 45_000 });
  await expect(host.getByRole('list', { name: 'Live ranking' })).toContainText('Ana');
});
