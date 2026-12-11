import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const demoPractice = 'http://127.0.0.1:18874/#/practice';

async function findPartner(page: Page) {
  await page.getByRole('button', { name: 'Find a partner' }).click();
  const promises = page.getByRole('checkbox');
  await expect(promises).toHaveCount(3);
  for (const checkbox of await promises.all()) await checkbox.press('Space');
  await page.getByRole('button', { name: 'I agree', exact: true }).click();
}

test('keyboard stays inside room code dialog when the join button is disabled', async ({ page }) => {
  await page.goto(demoPractice);
  const opener = page.getByRole('button', { name: 'Enter a room code' });
  await expect(opener).toBeEnabled();
  await opener.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Enter a room code' });
  const code = dialog.getByRole('textbox', { name: 'Enter a room code' });
  const cancel = dialog.getByRole('button', { name: 'Cancel' });
  await expect(code).toBeFocused();
  await expect(code).toHaveCSS('outline-style', 'solid');
  await expect(code).toHaveCSS('outline-width', '3px');
  await expect(dialog.getByRole('button', { name: 'Join' })).toBeDisabled();
  await page.keyboard.press('Shift+Tab');
  await expect(cancel).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(code).toBeFocused();
  await page.keyboard.type('III222');
  await expect(dialog.getByText(/Codes never use I, O, 0 or 1/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(opener).toBeFocused();
});

test('practice duration is operable with keyboard commands', async ({ page }) => {
  await page.goto(demoPractice);
  const duration = page.getByRole('slider', { name: 'Minutes per round' });
  await expect(duration).toHaveAttribute('aria-valuenow', '5');
  await duration.press('ArrowRight');
  await expect(duration).toHaveCSS('outline-style', 'solid');
  await expect(duration).toHaveAttribute('aria-valuetext', '6 minutes per round');
  await duration.press('End');
  const maximum = await duration.getAttribute('aria-valuemax');
  await expect(duration).toHaveAttribute('aria-valuenow', maximum!);
});

test('two browsers complete pairing, send a message and end practice', async ({ page, browser }) => {
  const second = await browser.newContext({ reducedMotion: 'reduce' });
  try {
    const partner = await second.newPage();
    await test.step('Pair independent learners and start practice', async () => {
      await Promise.all([page.goto(demoPractice), partner.goto(demoPractice)]);
      await findPartner(page);
      await findPartner(partner);
      await page.getByRole('button', { name: 'Ready', exact: true }).click();
      await partner.getByRole('button', { name: 'Ready', exact: true }).click();
      await expect(page.getByRole('textbox', { name: 'Your message' })).toBeVisible();
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(violations.map(({ id, nodes }) => ({ id, targets: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })) }))).toEqual([]);
    });
    await test.step('Send a fictional message and verify it appears in the partner log', async () => {
      const message = 'Would you like to talk about the exam?';
      await page.getByRole('textbox', { name: 'Your message' }).fill(message);
      await page.getByRole('button', { name: 'Send', exact: true }).click();
      await expect(partner.getByRole('log', { name: 'Conversation' })).toContainText(message);
      await page.getByRole('button', { name: 'Decline', exact: true }).press('Enter');
      await expect(partner.getByRole('heading', { name: 'The practice has ended' })).toBeVisible();
    });
  } finally {
    await second.close();
  }
});
