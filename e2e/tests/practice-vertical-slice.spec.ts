import { expect, test, type Page } from '@playwright/test';
import { QUESTIONS_BY_ID } from '../../packages/adventure-config/src/bucket-list.questions';
import { BUCKET_LIST_WORLD, QUESTIONS_PER_PLAY } from '../../packages/adventure-config/src/bucket-list.world';

const academy = BUCKET_LIST_WORLD.checkpoints[0];

async function answerCurrentQuestion(page: Page, previous: string | null): Promise<string> {
  if (previous) await expect(page.locator('#q-text')).not.toHaveText(previous);
  const text = (await page.locator('#q-text').textContent())!.trim();
  const q = [...QUESTIONS_BY_ID.values()].find((x) => x.text === text)!;
  expect(q, `question for "${text}"`).toBeTruthy();
  if (q.answer.kind === 'choice') {
    const key = q.answer.optionId;
    await page.getByRole('button', { name: q.options.find((o) => o.id === key)!.text, exact: true }).click();
  }
  return text;
}

test.use({ reducedMotion: 'reduce' });

test('SSR delivers the practice shell without starting the game engine', async ({ request }) => {
  const html = await (await request.get('/practice')).text();
  expect(html).toContain('Preparing the adventure');
  expect(html).not.toContain('<canvas');
});

test('English Academy vertical slice: travel, clues, story, sentence builder, quiz, reward, continue', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => localStorage.clear());
  await page.goto('/practice');
  await expect(page.getByText('Preparing the adventure')).toBeHidden({ timeout: 30_000 });

  // Travel and enter
  await page.getByRole('button', { name: /Next: English Academy/ }).click();
  await page.getByRole('button', { name: /Enter English Academy/ }).click({ force: true });
  await expect(page.getByRole('heading', { name: 'English Academy' })).toBeVisible();
  await page.getByRole('button', { name: /Explore/ }).click({ force: true }).catch(() => undefined);

  // Discover every clue
  for (const c of academy.clues) await page.getByRole('button', { name: new RegExp(`^Clue: ${c.title}`) }).click();
  await expect(page.getByText(`Clues ${academy.clues.length}/${academy.clues.length}`)).toBeVisible();

  // Progressive hints on the Future stage
  await page.getByRole('tab', { name: 'My Future Plans' }).click();
  await page.getByRole('button', { name: 'Reveal hint' }).click();
  await expect(page.getByText('additional online courses')).toBeVisible();

  // Sentence builder — tap tiles in the accepted order
  await page.getByRole('button', { name: /^Play:/ }).click({ force: true });
  // Each play shows a random subset: identify the sentence from its tiles.
  for (let i = 0; i < QUESTIONS_PER_PLAY.main; i++) {
    const tiles = page.getByRole('button', { name: /, add to sentence$/ });
    await expect(tiles.first()).toBeVisible();
    const key = (await tiles.evaluateAll((els) => els.map((e) => (e.getAttribute('aria-label') ?? '').replace(/, add to sentence$/, '')))).sort().join('|');
    const q = [...QUESTIONS_BY_ID.values()].find((x) => x.checkpointId === academy.id && x.answer.kind === 'order' && [...(x.tokens ?? [])].sort().join('|') === key)!;
    if (q?.answer.kind !== 'order') throw new Error('expected order question');
    for (const word of q.answer.accepted[0]) await page.getByRole('button', { name: `${word}, add to sentence`, exact: true }).first().click();
    await page.getByRole('button', { name: 'Check' }).click();
    await expect(page.getByText(/Unlocked!/)).toBeVisible();
    await page.getByRole('button', { name: /Next sentence|Finish/ }).click();
  }

  // Secondary + listening questions
  let previous: string | null = null;
  const remaining = QUESTIONS_PER_PLAY.secondary;
  for (let i = 0; i < remaining; i++) {
    previous = await answerCurrentQuestion(page, previous);
    await expect(page.getByText(/Correct! \+/)).toBeVisible();
    await page.getByRole('button', { name: /^(Next|Finish) ▶$/ }).click();
  }

  // Rewards
  await expect(page.getByRole('heading', { name: 'Dream unlocked!' })).toBeVisible();
  await expect(page.getByText('Golden Key')).toBeVisible();
  await expect(page.getByLabel('3 of 3 stars')).toBeVisible();
  if (process.env['SHOTS']) await page.screenshot({ path: `${process.env['SHOTS']}/r-rewards.png` });
  await page.getByRole('button', { name: /Continue adventure/ }).click();

  // Back on the map: academy completed, tech company unlocked and reachable
  await expect(page.getByRole('button', { name: '1. English Academy — completed' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^2\. International Tech Company — active/ })).toBeEnabled();
  await expect(page.getByRole('button', { name: /Enter International Tech Company/ })).toBeVisible({ timeout: 20_000 });
  if (process.env['SHOTS']) await page.screenshot({ path: `${process.env['SHOTS']}/r-map-after.png` });
  expect(errors).toEqual([]);
});

test('locked checkpoints cannot be entered', async ({ page }) => {
  await page.addInitScript(() => localStorage.clear());
  await page.goto('/practice');
  await expect(page.getByText('Preparing the adventure')).toBeHidden({ timeout: 30_000 });
  await expect(page.getByRole('button', { name: /^8\. Millionaire Arena — locked/ })).toBeDisabled();
});
