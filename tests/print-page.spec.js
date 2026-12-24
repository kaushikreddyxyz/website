import { expect, test } from '@playwright/test';
import { preparePrint } from '../scripts/print-page.mjs';

test.use({ javaScriptEnabled: false });

test('native print shows collapsed guide content without changing its screen state', async ({ page }) => {
  await page.goto('/agents/');
  const example = page.locator('[data-article-body] details pre').first();
  await expect(example).toBeHidden();
  await page.emulateMedia({ media: 'print' });
  // Playwright's WebKit visibility check treats a closed ancestor as hidden
  // even when ::details-content paints all its children for print.
  const printed = await example.evaluate(el => {
    const details = el.closest('details');
    const box = el.getBoundingClientRect();
    return getComputedStyle(details, '::details-content').contentVisibility === 'visible'
      && box.height > 0 && box.bottom <= details.getBoundingClientRect().bottom;
  });
  expect(printed).toBe(true);
  await expect(page.locator('.article-outline')).toBeHidden();
  await page.emulateMedia({ media: 'screen' });
  await expect(example).toBeHidden();
});

test('print expands every nested and mutually exclusive answer and keeps link targets', async ({ page }) => {
  await page.setContent(`
    <base href="https://example.org/guide/">
    <main><h1>Guide</h1><div data-article-body>
      <details name="ex"><summary>First</summary><p>Answer one</p></details>
      <details name="ex" id="second"><summary>Second</summary>
        <details><summary>Nested</summary><a href="../page/?a=1#heading">Answer two</a></details>
      </details>
      <a href="#second">Jump to the second answer</a>
    </div></main>`);
  await page.evaluate(preparePrint, {});
  await expect(page.locator('.pdf-summary')).toHaveText(['First', 'Second', 'Nested']);
  await expect(page.getByText('Answer one')).toBeVisible();
  await expect(page.locator('#second')).toBeVisible();
  const answer = page.getByRole('link', { name: 'Answer two' });
  await expect(answer).toBeVisible();
  expect(await answer.evaluate(a => a.href)).toBe('https://example.org/page/?a=1#heading');
});

test('homepage print keeps quick links, selected writing and an online calendar', async ({ page }) => {
  await page.goto('/');
  const calendar = 'https://example.org/book';
  const selected = await page.locator('.selected-writing a').allTextContents();
  await page.evaluate(preparePrint, { calendar });
  await expect(page.locator('.home-quick-links a')).toHaveCount(3);
  await expect(page.getByRole('link', { name: '/calendar' })).toHaveAttribute('href', calendar);
  await expect(page.locator('.selected-writing a')).toHaveText(selected);
  await expect(page.locator('.portrait')).toBeVisible();
  await expect(page.locator('button, .topbar, .site-footer')).toHaveCount(0);
});
