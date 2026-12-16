import { expect, test, type Browser, type Page } from '@playwright/test';

test.use({ reducedMotion: 'reduce' });

async function tryJoin(browser: Browser, pin: string, name: string): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
  const page = await ctx.newPage();
  await page.goto(`/join/${pin}`);
  await page.getByLabel('Your name').fill(name);
  await page.getByRole('button', { name: /Join/ }).click();
  return page;
}

test('host controls session settings from the lobby', async ({ page: host, browser }) => {
  await host.goto('/host');
  await host.getByRole('button', { name: /Create session/ }).click();
  await expect(host.getByAltText('QR code to join the session')).toBeVisible();
  const pin = (await host.locator('p.tracking-\\[0\\.15em\\]').textContent())!.replace(/\s/g, '');

  await host.getByRole('button', { name: 'Session settings' }).click();
  const panel = host.getByRole('region', { name: 'Session settings' });
  await expect(panel).toBeVisible();

  // Max players: type 1 → clamped to the minimum 2; the 3rd phone is refused
  const max = panel.getByRole('spinbutton', { name: 'Maximum players' });
  await max.fill('1');
  await max.press('Enter');
  await expect(max).toHaveValue('2');
  await expect(host.getByText(/Up to 2 players/)).toBeVisible();
  await expect((await tryJoin(browser, pin, 'Ana')).getByText("You're in!")).toBeVisible();
  await expect((await tryJoin(browser, pin, 'Leo')).getByText("You're in!")).toBeVisible();
  await expect((await tryJoin(browser, pin, 'Sofía')).getByRole('alert')).toContainText('full');

  // Can't go below the players already in
  await expect(panel.getByRole('button', { name: 'Fewer players' })).toBeDisabled();

  // Raise to 3, turn late joining off, relaxed timers
  await panel.getByRole('button', { name: 'More players' }).click();
  await expect(max).toHaveValue('3');
  await panel.getByLabel(/Late joining/).uncheck();
  await panel.getByRole('radio', { name: 'Relaxed' }).click();
  await expect(panel.getByText('A 20-second question gets 30 s')).toBeVisible();
  await expect(host.getByText('Up to 3 players · no late joining · Relaxed timers')).toBeVisible();

  // After the start, nobody new can join
  await host.getByRole('button', { name: /Start Adventure/ }).click();
  await expect(host).toHaveURL(/\/adventure$/);
  await expect((await tryJoin(browser, pin, 'Zoe')).getByRole('alert')).toContainText('already started');
});
