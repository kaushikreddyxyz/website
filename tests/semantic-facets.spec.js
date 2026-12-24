import { expect, test } from '@playwright/test';

const atlas = {
  t: 'Atlas', u: '/blog/atlas/#intro', h: 'Intro', o: 'Finding a needle in a haystack.',
  g: ['math'], d: '2024-01-01', w: 600, l: 6, v: 'AA==',
};
const note = {
  t: 'Field notes', u: '/notes/field/', h: null, o: 'Needle and beacon.',
  g: ['tools'], d: '2025-05-04', w: 3, l: 3, v: 'AA==',
};

test.beforeEach(async ({ page }) => {
  await page.route('**/search/{vocab.json,m2v.bin}', route => route.fulfill({ status: 404 }));
  await page.route('**/search/index.json', route => route.fulfill({
    json: { dims: 1, entries: [atlas, note] },
  }));
  await page.route('**/api/rerank', route => {
    const { docs } = route.request().postDataJSON();
    return route.fulfill({ json: { scores: docs.map(doc => doc.startsWith(note.t) ? 0.81 : 0.0025) } });
  });
});

test('Semantic facets retain the results they count before and after filtering', async ({ page }) => {
  await page.goto('/search/?mode=semantic&q=needle');
  const rows = page.locator('#sp-results > li');
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText(note.t);
  const facet = page.locator('#sp-facet-tag-math');
  await expect(facet).toContainText('1 page');
  await facet.click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText(atlas.t);
  await expect(facet).toContainText('1 page');
  await page.getByRole('button', { name: 'Flat', exact: true }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText(atlas.t);

  await page.goto('/search/?mode=semantic&q=needle&tags=math');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText(atlas.t);
  await expect(facet).toContainText('1 page');
});

test('the Semantic palette retains tagged results and passes the query to Full search', async ({ page }) => {
  await page.goto('/search/?mode=semantic');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  const palette = page.getByRole('dialog');
  const query = palette.getByRole('combobox');
  const removeTag = palette.getByRole('button', { name: 'Remove #math' });
  const options = palette.getByRole('option');
  // Browse links and tag suggestions are also options.
  const results = options.filter({ has: page.locator('.kbar-title') });

  await query.fill('#math');
  await expect(options.filter({ hasText: '#math' }).first()).toBeVisible();
  await query.press('Tab');
  await expect(removeTag).toBeVisible();

  await query.fill('beacon');
  await expect(palette.getByText('No results.', { exact: true })).toBeVisible();
  await expect(results).toHaveCount(0);
  await removeTag.click();
  await expect(removeTag).toHaveCount(0);
  await expect(results).toHaveCount(1);
  await expect(results.first()).toContainText(note.t);
  await expect(results.first().locator('.search-result-score')).toHaveText('81% match');

  await query.fill('#math');
  await expect(options.filter({ hasText: '#math' }).first()).toBeVisible();
  await query.press('Tab');
  await expect(removeTag).toBeVisible();
  await query.fill('needle');
  await expect(results).toHaveCount(1);
  await expect(results.first()).toContainText(atlas.t);
  // Wait for the reason rather than matching a transient keyword preview.
  await expect(palette.getByText('No strong semantic matches. Showing keyword matches.')).toBeVisible();
  await expect(results.first().locator('.search-result-score')).toHaveCount(0);

  await palette.getByRole('link', { name: 'Full search' }).click();
  await expect(page).toHaveURL(/[?&]tags=math(?:&|$)/);
  await expect(page.locator('#sp-input')).toHaveValue('needle');
  await expect(page.getByRole('button', { name: 'Remove #math' })).toBeVisible();
  const rows = page.locator('#sp-results > li');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText(atlas.t);
  await expect(page.locator('#sp-message')).toHaveText('No strong semantic matches. Showing keyword matches.');
  await expect(rows.first().locator('.search-result-score')).toHaveCount(0);
});
