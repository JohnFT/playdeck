import { expect, test, type Browser, type Page } from '@playwright/test';
import { io } from 'socket.io-client';
import { randomUUID } from 'node:crypto';
import { QUESTIONS_BY_ID } from '../../packages/adventure-config/src/bucket-list.questions';

test.use({ reducedMotion: 'reduce' });
const SHOTS = process.env['SHOTS'];
const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Option button name: its text, optionally followed by the audience-poll percentage. */
const exact = (t: string) => new RegExp(`^${esc(t)}( poll \\d+ percent)?$`);
const DREAMS = ['english-academy', 'tech-company', 'golf-club', 'music-studio', 'summer-house', 'cattle-farm', 'european-adventure'];

async function phone(browser: Browser, pin: string, name: string): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto(`/join/${pin}`);
  await page.getByLabel('Your name').fill(name);
  await page.getByRole('button', { name: /Join/ }).click();
  await expect(page.getByText("You're in!")).toBeVisible();
  return page;
}

/** Drives the host side of the server directly (same credentials the host browser holds). */
async function fastForward(sessionId: string, hostToken: string) {
  const s = io('http://localhost:3000', { transports: ['websocket'], forceNew: true });
  // Paced like a human host so the server's rate limit (15 burst, 8/s) isn't hit.
  const call = async (ev: string, payload: unknown) => {
    await new Promise((r) => setTimeout(r, 160));
    return s.emitWithAck(ev, payload);
  };
  const env = (payload: unknown = {}) => ({ eventId: randomUUID(), payload });
  expect((await call('host:attach', { sessionId, hostToken })).ok).toBe(true);
  for (const id of DREAMS) {
    expect((await call('checkpoint:enter', env({ checkpointId: id }))).ok).toBe(true);
    expect((await call('checkpoint:complete', env({ checkpointId: id }))).ok).toBe(true);
    expect((await call('checkpoint:exit', env())).ok).toBe(true);
  }
  s.close();
}

test('Millionaire final: points ladder, lifelines on phones, podium', async ({ page: host, browser }) => {
  test.setTimeout(300_000);
  await host.goto('/host');
  await host.getByRole('button', { name: /Create session/ }).click();
  await expect(host.getByAltText('QR code to join the session')).toBeVisible();
  const sessionId = host.url().split('/host/')[1].split('/')[0];
  const hostToken = await host.evaluate((id) => sessionStorage.getItem(`bla.host.${id}`), sessionId);
  const pin = (await host.locator('p.tracking-\\[0\\.15em\\]').textContent())!.replace(/\s/g, '');

  const ana = await phone(browser, pin, 'Ana');
  const leo = await phone(browser, pin, 'Leo');
  await host.getByRole('button', { name: /Start Adventure/ }).click();
  await expect(host).toHaveURL(/\/adventure$/);
  await fastForward(sessionId, hostToken!);
  await host.reload();
  await expect(host.getByText('Preparing the adventure')).toBeHidden({ timeout: 30_000 });
  await expect(host.getByRole('button', { name: /^8\. Millionaire Arena — active/ })).toBeEnabled();

  // Enter the arena
  await host.getByRole('button', { name: /^8\. Millionaire Arena/ }).click();
  await host.getByRole('button', { name: /Enter Millionaire Arena/ }).click({ force: true });
  await host.getByRole('button', { name: /Start the final/ }).click();
  await expect(host.getByRole('list', { name: 'Prize ladder' })).toBeVisible();

  for (let i = 0; i < 15; i++) {
    await host.getByRole('button', { name: /Send to phones/ }).click();
    const text = (await ana.locator('#pq').textContent())!.trim();
    const q = [...QUESTIONS_BY_ID.values()].find((x) => x.text === text)!;
    const key = (q.answer as { optionId: string }).optionId;
    const right = exact(q.options.find((o) => o.id === key)!.text);
    const wrongOpt = q.options.find((o) => o.id !== key)!;
    const wrong = exact(wrongOpt.text);
    if (i === 0) {
      // 50:50 on Ana's phone hides two wrong options, and can't be used again
      await ana.getByRole('button', { name: 'Fifty-fifty' }).click();
      await expect(ana.getByRole('button', { name: 'Fifty-fifty (used)' })).toBeDisabled();
      await expect(ana.locator('button.mil:not(.invisible)')).toHaveCount(2);
      if (SHOTS) await ana.screenshot({ path: `${SHOTS}/m-phone.png` });
      if (SHOTS) await host.screenshot({ path: `${SHOTS}/m-host-q.png` });
    }
    if (i === 1) {
      await leo.getByRole('button', { name: wrong }).click();
      await ana.getByRole('button', { name: 'Audience poll' }).click();
      await expect(ana.getByText(/Audience poll: 1 vote/)).toBeVisible();
      await ana.getByRole('button', { name: right }).click();
    } else {
      await ana.getByRole('button', { name: right }).click();
      await leo.getByRole('button', { name: wrong }).click();
    }
    await expect(ana.getByText('Correct!')).toBeVisible();
    // Ladder points: question 1 of the final is worth 50 points (question n = 50 × n).
    await expect(ana.getByText(`+${50 * (i + 1)}`, { exact: true })).toBeVisible();
    await expect(leo.getByText(/Incorrect/)).toBeVisible();
    if (i < 14) await host.getByRole('button', { name: /Next question/ }).click();
  }

  if (SHOTS) await host.screenshot({ path: `${SHOTS}/m-host-reveal.png` });
  await host.getByRole('button', { name: /Final results/ }).click();
  await expect(host.getByText('Winner: Ana')).toBeVisible();
  await expect(ana.getByText('Final results')).toBeVisible();
  await expect(ana.getByText(/You finished #1/)).toBeVisible();
  await expect(ana.getByText('Level 15 / 15')).toBeVisible();
  if (SHOTS) await host.screenshot({ path: `${SHOTS}/m-podium.png` });
});
