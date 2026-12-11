import { expect, test } from '@playwright/test';

test('a learner can retry draft lessons and the assessment, but needs pilot approval for live practice', async ({ page }) => {
  await page.goto('/#/practice');
  await expect(page.getByText('Complete foundational learning and the assessment', { exact: false })).toBeVisible();
  await page.getByRole('link', { name: 'Foundational learning' }).click();
  await expect(page.getByRole('button', { name: 'Take the assessment' })).toBeDisabled();

  const lessons = [
    ['Respecting boundaries', 'Respect their decision and offer to check in later.'],
    ['Mental health literacy', 'I noticed you missed the meetings. How are you doing?'],
    ['Active listening', 'It sounds like there is a lot on your plate.'],
    ['Empathy without judgement', 'Would you like me to listen or help think through options?'],
    ['Connecting someone to support', 'Ask whether they would like help finding a support service.'],
  ];
  for (const [title, answer] of lessons) {
    await page.getByRole('button', { name: title, exact: true }).click();
    if (title === 'Respecting boundaries') {
      await page.getByRole('button', { name: 'Keep asking until they tell you.' }).click();
      await expect(page.getByRole('status')).toHaveText('Review the lesson and try a different answer.');
    }
    await page.getByRole('button', { name: answer, exact: true }).click();
    await expect(page.getByRole('button', { name: `${title} · Completed` })).toBeVisible();
  }

  const correct = [
    'Check in privately and describe what you noticed.',
    'It sounds like being excluded was painful.',
    'After checking whether they want ideas.',
    'Respect their choice and let them know you are available.',
    'Suggest exploring professional support together, with their permission.',
  ];
  const incorrect = [
    'Tell the classmate why you think they have changed.',
    'You should join a different group.',
    'As soon as you think of a solution.',
    'Ask them to explain before leaving.',
    'Promise to resolve the problem yourself.',
  ];
  for (const answers of [incorrect, correct]) {
    await page.getByRole('button', { name: 'Take the assessment' }).click();
    for (const answer of answers) await page.getByRole('radio', { name: answer, exact: true }).check();
    await page.getByText('Practice safety rules', { exact: true }).click();
    await page.getByRole('checkbox', { name: /I have read and agree/ }).check();
    await page.getByRole('button', { name: 'Submit assessment' }).click();
    await expect(page.getByText(answers === correct ? 'Latest assessment · 5/5' : 'Latest assessment · 0/5')).toBeVisible();
  }

  await page.reload();
  await expect(page.getByText('Foundational learning completed.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Go to live practice' })).toHaveCount(0);
  await page.goto('/#/practice');
  await expect(page.getByText('Live practice is limited to participants approved by the pilot organiser.')).toBeVisible();
});

test('solo practice and the support directory are available before eligibility', async ({ page }) => {
  await page.goto('/#/practice');
  await page.getByRole('link', { name: 'Foundational learning' }).click();
  await page.getByRole('link', { name: 'Try untimed solo practice' }).click();
  await page.getByRole('button', { name: 'Exam stress' }).click();
  await page.getByRole('button', { name: 'Acknowledge the uncertainty and ask how they are feeling.' }).click();
  await expect(page.getByRole('status')).toContainText('without guessing the result');
  await page.getByRole('link', { name: 'Find Support' }).click();
  await expect(page.getByRole('heading', { name: /find support/i }).first()).toBeVisible();
});

test('a baseline score survives reload and the follow-up waits for a completed round', async ({ page }) => {
  await page.goto('/#/learn');
  await page.getByRole('button', { name: 'Before-practice check' }).click();
  const form = page.getByRole('form', { name: 'Before-practice check' });
  for (const answer of [
    'Privately, when they have time.',
    'It sounds like the workload has been wearing you down.',
    'Acknowledge how it felt and let them lead.',
    'Give them space and say they can reach out later.',
    'Would you prefer that I listen or help think through options?',
    'Look through the support directory together if they want.',
  ]) {
    await form.getByRole('radio', { name: answer, exact: true }).check();
  }
  await form.getByRole('button', { name: 'Save practice check' }).click();
  await expect(page.getByText('Before practice · 6/6')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Before practice · 6/6')).toBeVisible();
  await expect(page.getByText('Complete a live round to open the after-practice check.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'After-practice check' })).toHaveCount(0);
});
