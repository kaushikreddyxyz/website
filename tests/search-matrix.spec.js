import { expect, test } from '@playwright/test';

const article = '/blog/repeated-headings/';
const first = '#details';
const second = '#details-1';
const passage = {
  t: 'Field guide', h: 'Details', o: 'A needle in the field.',
  g: ['mechanisms'], d: '2025-05-04', w: 12, l: 6, v: 'AA==',
};

test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });

test.beforeEach(async ({ page }) => {
  await page.route('**/search/{vocab.json,m2v.bin}', route => route.fulfill({ status: 404 }));
  await page.route('**/search/index.json', route => route.fulfill({
    json: { dims: 1, entries: [
      { ...passage, u: article + first },
      { ...passage, u: article + second },
    ] },
  }));
});

test('the palette shows the Complete hint when Tab can complete an input', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('/');
  const palette = page.getByRole('dialog');
  const query = palette.getByRole('combobox');
  const complete = palette.getByText('Complete', { exact: true });
  const selected = palette.getByRole('option', { selected: true });

  await expect(query).toBeFocused();
  await expect(query).toHaveValue('');
  await query.press('ArrowDown');
  await expect(selected).toHaveCount(1);
  await expect(complete).toBeHidden();
  await query.press('Tab');
  await expect(palette.getByRole('button', { name: 'Semantic', exact: true })).toBeFocused();
  await expect(query).toHaveValue('');

  await query.fill('#me');
  await expect(selected).toContainText('#mechanisms');
  await expect(complete).toBeVisible();
  await query.press('Tab');
  await expect(query).toHaveValue('');
  await expect(palette.getByRole('button', { name: 'Remove #mechanisms' })).toBeVisible();
  await expect(complete).toBeHidden();

  await query.fill('/pat');
  await expect(selected).toContainText('/pattern');
  await expect(complete).toBeVisible();
  await query.press('Tab');
  await expect(query).toHaveValue('/pattern');
  await expect(selected).toContainText('/pattern');
  await expect(complete).toBeHidden();
});

test('Backspace at the start removes the last visible filter in both search fields', async ({ page }) => {
  for (const palette of [false, true]) {
    await page.goto(palette ? '/' : '/search/?mode=pattern');
    if (palette) await page.keyboard.press('/');
    const input = palette ? page.getByRole('dialog').getByRole('combobox') : page.locator('#sp-input');
    const scope = page.getByRole('button', { name: 'Remove @blog' });
    const tag = page.getByRole('button', { name: 'Remove #mechanisms' });
    for (const prefix of ['@blog', '#me']) {
      await input.fill(prefix);
      await expect(input).toHaveAttribute('aria-activedescendant', /.+/);
      await input.press('Tab');
    }
    await expect(tag).toBeVisible();
    if (palette) {
      await input.fill('/pat');
      await input.evaluate(el => el.setSelectionRange(0, 0));
      await input.press('Backspace');
      await input.press('Escape');
    }
    await input.fill('needle');
    await input.selectText();
    await input.press('Backspace');
    await expect(input).toHaveValue('');
    await expect(tag).toBeVisible();
    await input.press('Backspace');
    await expect(tag).toHaveCount(0);
    await scope.click();
    await expect(scope).toHaveCount(0);
    await expect(input).toBeFocused();
  }
});

test('palette links start fresh and page edits preserve unrelated parameters and fragments', async ({ page }) => {
  await page.goto('/search/?mode=pattern&word=1&view=grouped&sort=newest&ref=reader#sp-input');
  await page.locator('#sp-input').fill('a+b & c');
  await page.getByRole('button', { name: 'Semantic', exact: true }).click();
  await expect(page).toHaveURL('/search/?mode=semantic&sort=newest&ref=reader&q=a%2Bb+%26+c#sp-input');

  await page.keyboard.press('Control+K');
  const palette = page.getByRole('dialog');
  await palette.getByRole('button', { name: 'Pattern', exact: true }).click();
  await palette.getByRole('combobox').fill('a+b & c');
  const full = palette.getByRole('link', { name: 'Full search' });
  const destination = '/search/?q=a%2Bb+%26+c&mode=pattern&word=1';
  await expect(full).toHaveAttribute('href', destination);
  await full.click();
  await expect(page.locator('#sp-input')).toHaveValue('a+b & c');
  await expect(page).toHaveURL(destination);
});

test('Pattern palette distinguishes repeated headings and opens each original anchor', async ({ page }) => {
  await page.route('**/blog/repeated-headings/', route => route.fulfill({
    contentType: 'text/html',
    body: '<h1>Field guide</h1><h2 id="details">Details</h2><h2 id="details-1">Details</h2>',
  }));

  for (const [index, hash] of [first, second].entries()) {
    await page.goto('/');
    await page.keyboard.press('/');
    const palette = page.getByRole('dialog');
    const query = palette.getByRole('combobox');
    await palette.getByRole('button', { name: 'Pattern', exact: true }).click();
    await query.fill('needle');
    const rows = palette.getByRole('option');
    await expect(rows).toHaveCount(2);
    const titles = rows.locator('.kbar-title');
    await expect(titles.nth(0)).toContainText('Details');
    await expect(titles.nth(1)).toContainText('Details');
    expect(await titles.nth(0).innerText()).not.toBe(await titles.nth(1).innerText());
    if (index === 1) await query.press('ArrowDown');
    await expect(rows.nth(index)).toHaveAttribute('aria-selected', 'true');
    await query.press('Enter');
    await expect(page).toHaveURL(article + hash);
  }
});

test('mobile excerpts format simple subscripts but preserve matches in the source', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const o = String.raw`MLP layers use $W_{\text{fc}}$ and $W_{\text{proj}}$.`;
  await page.route('**/search/index.json', route => route.fulfill({
    json: { dims: 1, entries: [{ ...passage, o, u: article + first }] },
  }));
  await page.goto('/search/?mode=pattern&regex=1&q=MLP');
  const result = page.locator('#sp-results .sp-item-link');
  await page.getByRole('button', { name: 'Date', exact: true }).click();
  await expect(result.locator('sub')).toHaveText(['fc', 'proj']);
  await expect(result.locator('mark')).toHaveText('MLP');
  await expect(result).toHaveAttribute('href', article + first);
  await page.locator('#sp-input').fill('fc');
  await expect(result.locator('mark')).toHaveText('fc');
  await expect(result).toContainText(String.raw`$W_{\text{fc}}$`);
  await expect(result.locator('sub')).toHaveText('proj');
});
