import { expect, test, type Browser, type Page } from '@playwright/test';
import { QUESTIONS_BY_ID } from '../../packages/adventure-config/src/bucket-list.questions';
import { BUCKET_LIST_WORLD } from '../../packages/adventure-config/src/bucket-list.world';

test.use({ reducedMotion: 'reduce' });

const academy = BUCKET_LIST_WORLD.checkpoints[0];
/** Same order the checkpoint scene plays: main, secondary, then remaining (listening). */
const gameOrder = (() => {
  const games = [...academy.miniGames].sort((a, b) => (a.role === 'main' ? -1 : b.role === 'main' ? 1 : 0));
  const used = new Set(games.flatMap((g) => g.questionIds));
  return [...games.map((g) => g.questionIds), academy.questionIds.filter((id) => !used.has(id))];
})();

async function phone(browser: Browser, pin: string, name: string): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto(`/join/${pin}`);
  await expect(page.getByLabel('Game PIN')).toHaveValue(pin);
  await page.getByLabel('Your name').fill(name);
  await page.getByRole('button', { name: /Join/ }).click();
  await expect(page.getByText("You're in!")).toBeVisible();
  return page;
}

async function answer(page: Page, questionId: string, correct: boolean) {
  const q = QUESTIONS_BY_ID.get(questionId)!;
  await expect(page.locator('#pq')).toHaveText(q.text);
  if (q.answer.kind === 'choice') {
    const key = q.answer.optionId;
    const opt = q.options.find((o) => (correct ? o.id === key : o.id !== key))!;
    await page.getByRole('button', { name: opt.text, exact: true }).click();
  } else if (q.answer.kind === 'order') {
    const words = correct ? q.answer.accepted[0] : [...q.answer.accepted[0]].reverse();
    for (const w of words) await page.getByRole('button', { name: `${w}, add`, exact: true }).first().click();
    await page.getByRole('button', { name: 'Send' }).click();
  } else if (q.answer.kind === 'buckets') {
    const map = q.answer.map;
    for (const [item, bucket] of Object.entries(map)) {
      const label = q.buckets!.find((b) => (correct ? b.id === bucket : b.id !== bucket))!.label;
      await page.getByRole('radiogroup', { name: item }).getByRole('radio', { name: label }).click();
    }
    await page.getByRole('button', { name: 'Send answer' }).click();
  }
}

test('live session: QR lobby, two phones, server-scored questions, reconnection, rewards', async ({ page: host, browser }) => {
  const errors: string[] = [];
  host.on('pageerror', (e) => errors.push(e.message));

  // Host creates the session
  await host.goto('/host');
  await host.getByRole('button', { name: /Create session/ }).click();
  await expect(host).toHaveURL(/\/host\/.+\/lobby/);
  await expect(host.getByAltText('QR code to join the session')).toBeVisible();
  const pin = (await host.locator('p.tracking-\\[0\\.15em\\]').textContent())!.replace(/\s/g, '');
  expect(pin).toMatch(/^\d{6}$/);

  // Two phones join; duplicate name refused
  const ana = await phone(browser, pin, 'Ana');
  const leo = await phone(browser, pin, 'Leo');
  await expect(host.getByText('2/60')).toBeVisible();
  const dupCtx = await browser.newContext();
  const dup = await dupCtx.newPage();
  await dup.goto(`/join/${pin}`);
  await dup.getByLabel('Your name').fill('ana');
  await dup.getByRole('button', { name: /Join/ }).click();
  await expect(dup.getByRole('alert')).toContainText('already uses that name');

  await ana.getByRole('button', { name: "I'm ready" }).click();
  await expect(host.getByText('✓ ready')).toBeVisible();

  // Start → adventure → English Academy
  await host.getByRole('button', { name: /Start Adventure/ }).click();
  await expect(host).toHaveURL(/\/adventure$/);
  await expect(host.getByText('Preparing the adventure')).toBeHidden({ timeout: 30_000 });
  await host.getByRole('button', { name: /Next: English Academy/ }).click();
  await host.getByRole('button', { name: /Enter English Academy/ }).click({ force: true });
  await expect(ana.getByText(/telling you about: English Academy/)).toBeVisible();
  await host.getByRole('button', { name: /Explore/ }).click({ force: true }).catch(() => undefined);
  await host.getByRole('button', { name: /^Play:/ }).click({ force: true });

  // Play every question: Ana always right, Leo always wrong
  let n = 0;
  for (const ids of gameOrder) {
    for (const id of ids) {
      await host.getByRole('button', { name: /Send question \d+ to phones/ }).click();
      await answer(ana, id, true);
      if (n === 1) {
        // Leo's phone reloads mid-question and comes back with its reconnect token
        await leo.reload();
      }
      await answer(leo, id, false);
      await expect(ana.getByText('Correct!')).toBeVisible();
      await expect(leo.getByText(/Incorrect/)).toBeVisible();
      await expect(host.getByRole('list', { name: 'Live ranking' })).toContainText('Ana');
      await host.getByRole('button', { name: /Next question|Finish/ }).click();
      n++;
    }
  }

  // Rewards with the server ranking; phones receive the collectible
  await expect(host.getByRole('heading', { name: 'Dream unlocked!' })).toBeVisible();
  await expect(host.getByRole('list', { name: 'Ranking' }).locator('li').first()).toContainText('Ana');
  await host.getByRole('button', { name: /Continue adventure/ }).click();
  await expect(ana.getByRole('heading', { name: 'Rewards!' })).toBeVisible();
  await expect(ana.getByText('Golden Key')).toBeVisible();
  await expect(ana.getByText(/You're #1/)).toBeVisible();
  await expect(leo.getByText(/You're #2/)).toBeVisible();

  // Map: academy completed, tech company next
  await expect(host.getByRole('button', { name: '1. English Academy — completed' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('a phone cannot open the host screens', async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto('/host/00000000-0000-0000-0000-000000000000/lobby');
  await expect(page.getByText('does not hold the host key')).toBeVisible();
});
