import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function scan(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(tags).analyze();
  expect(violations.map(({ id, nodes }) => ({
    id, targets: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })),
  }))).toEqual([]);
}

const screens = [
  { route: '/', ready: 'Foundational learning' },
  { route: '/#/support', ready: 'Find Support' },
  { route: '/#/learn', ready: 'Take the assessment' },
  { route: '/#/solo', ready: 'Exam stress' },
  { route: '/#/practice', ready: 'Foundational learning' },
  { route: '/#/settings', ready: 'Practice safety' },
  { route: '/#/register', ready: 'Username' },
  { route: '/#/about', ready: 'How to get started' },
];

for (const { route, ready } of screens) {
  test(`axe WCAG 2.2 AA scan ${route}`, async ({ page }) => {
    await page.goto(route);
    await expect(page.getByText(ready, { exact: true }).first()).toBeVisible();
    if (route !== '/#/support') await expect(page.locator('.splash')).toHaveCount(0);
    if (route === '/#/support') {
      await expect(page.getByText(/options? for you/)).toBeVisible();
      await page.getByRole('button', { name: /get urgent help/i }).press('Enter');
    }
    await scan(page);
  });
}

test('keyboard opens and exits the forum information dialog', async ({ page }) => {
  await page.goto('/');
  const opener = page.getByRole('button', { name: /community forum/i });
  await expect(opener).toBeVisible();
  await expect(page.locator('.splash')).toHaveCount(0);
  await opener.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Community forum' });
  await expect(dialog.getByRole('button', { name: 'OK' })).toBeFocused();
  await scan(page);
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: 'OK' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(opener).toBeFocused();
});

test('keyboard navigation places focus on the destination title', async ({ page }) => {
  await page.goto('/');
  const learning = page.getByRole('link', { name: 'Foundational learning' });
  await expect(learning).toBeVisible();
  await expect(page.locator('.splash')).toHaveCount(0);
  await learning.press('Enter');
  await expect(page.getByRole('heading', { name: 'MindAlly Learning', exact: true })).toBeFocused();
  await expect(page.getByRole('main').getByRole('heading', { name: 'Learn to listen' })).toBeVisible();
});

test('the launch animation clears when a keyboard user focuses the app', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const profile = page.getByRole('button', { name: 'Your profile and settings' });
  await expect(page.locator('.splash')).toBeVisible();
  await expect(profile).toBeEnabled();
  await page.keyboard.press('Tab');
  await expect(profile).toBeFocused();
  await expect(page.locator('.splash')).toHaveCount(0);
});

test('urgent support remains reachable by keyboard when the directory fails', async ({ page }) => {
  await page.route('**/api/support', (route) => route.abort());
  await page.goto('/#/support');
  await expect(page.getByRole('alert')).toBeVisible();
  const urgent = page.getByRole('button', { name: /get urgent help/i });
  await urgent.press('Enter');
  await expect(urgent).toHaveAttribute('aria-expanded', 'true');
  const action = page.getByRole('link', { name: /^Call / }).first();
  await expect(action).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(action).toBeFocused();
});

test('urgent support remains reachable with doubled text at 320 CSS pixels', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 650 });
  await page.goto('/#/support');
  await expect(page.getByText(/options? for you/)).toBeVisible();
  await page.getByRole('button', { name: /get urgent help/i }).press('Enter');
  await page.locator('.guide').evaluate((guide) => {
    for (const node of guide.querySelectorAll<HTMLElement>('*')) {
      const ownText = [...node.childNodes].some((child) => child.nodeType === Node.TEXT_NODE && child.textContent?.trim());
      if (ownText) node.style.fontSize = `${Number.parseFloat(getComputedStyle(node).fontSize) * 2}px`;
    }
  });
  const action = page.getByRole('link', { name: /^Call / }).first();
  await action.scrollIntoViewIfNeeded();
  await expect(action).toBeInViewport();
  const box = await action.boundingBox();
  expect(box!.width).toBeGreaterThanOrEqual(24);
  expect(box!.height).toBeGreaterThanOrEqual(24);
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(320);
});
