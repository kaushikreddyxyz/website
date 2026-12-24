import { expect, test } from '@playwright/test';
import { articleAuthors, articleCredits } from '../src/lib/publication';
import { bibtex } from '../src/lib/citation';

test('homepage quick links fit one line and selected writing links to the article', async ({ page }) => {
  await page.goto('/');
  const links = page.locator('.home-quick-links .link-target');
  await expect(links).toHaveText(['/calendar', '/now', '/feedback']);
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 375, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 820 });
    const rows = await links.evaluateAll(items => new Set(items.map(link => link.offsetTop)).size);
    expect(rows).toBe(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  const writing = page.getByRole('region', { name: 'Selected Writing' });
  const first = writing.getByRole('link').first();
  const title = await first.locator('span').innerText();
  await first.click();
  await expect(page.locator('.post-header h1')).toHaveText(title);
});

test('the theme button clears the portrait and name when the home layout stacks', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  for (const width of [175, 320, 860, 861, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    const button = await page.locator('.home-theme').boundingBox();
    expect(button.width).toBeGreaterThanOrEqual(44);
    expect(button.height).toBeGreaterThanOrEqual(44);
    expect(button.x + button.width).toBeLessThanOrEqual(width);
    const edge = await page.locator(width > 860 ? '.home h1' : '.portrait').evaluate(el => {
      const range = document.createRange();
      if (el.matches('img')) range.selectNode(el);
      else range.selectNodeContents(el);
      return range.getBoundingClientRect().right;
    });
    expect(edge).toBeLessThanOrEqual(button.x);
  }
});

test('collection and tag indexes stack dates over word counts', async ({ page }) => {
  for (const path of ['/blog/', '/notes/', '/research/', '/tags/mech-interp/']) {
    await page.goto(path);
    const rows = page.locator('.blog-entry-meta');
    await expect(rows.first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    for (const width of [1024, 501, 500, 390, 360, 359, 320]) {
      await page.setViewportSize({ width, height: 800 });
      const positions = await rows.evaluateAll(items => items.map(item => {
        const date = item.querySelector('time').getBoundingClientRect();
        const words = item.querySelector('span').getBoundingClientRect();
        return { gap: words.top - date.bottom, left: date.left - words.left, right: date.right - words.right };
      }));
      for (const row of positions) {
        expect(row.gap).toBeGreaterThanOrEqual(-0.5);
        expect(width >= 360 ? row.right : row.left).toBeCloseTo(0, 0);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
  }
});

test('research listings leave author metadata and exports on the article', async ({ page }) => {
  await page.goto('/research/');
  const paper = page.locator('.blog-entry').first();
  await expect(paper.getByRole('link')).toHaveCount(1);
  await expect(paper).not.toContainText('Kaushik Reddy');
  await paper.locator('.blog-entry-link').click();
  await expect(page.locator('meta[name="author"]')).toHaveAttribute('content', 'Kaushik Reddy');
  await expect(page.locator('.post-actions')).toContainText('Citation');
  await expect(page.locator('.paper-byline')).toHaveCount(0);
  await page.goto('/blog/localizing-factual-recall/');
  await expect(page.locator('.paper-byline')).toHaveCount(0);
});

test('collection and date precede the title, then tags and actions follow', async ({ page }) => {
  for (const path of ['/blog/localizing-factual-recall/', '/research/sae-feature-geometry/']) {
    await page.goto(path);
    await expect(page.locator('.post-kicker time')).toHaveText(/^\d{4}-\d{2}-\d{2}$/);
    await expect(page.locator('.post-title-group > .post-kicker + h1 + .tags')).toBeVisible();
    await expect(page.locator('.post-title-group + .post-meta')).toBeVisible();
    await expect(page.locator('.post-header')).not.toContainText('·');
  }
});

test('only the credits block opts in and shared affiliations get a single number', () => {
  expect(articleCredits({})).toBeUndefined();
  expect(articleCredits({ authors: ['Metadata only'] })).toBeUndefined();
  expect(articleAuthors({ authors: ['Metadata only'] })).toEqual(['Metadata only']);
  const credits = {
    authors: [
      { name: 'Alex Chen', affiliations: ['University', 'Shared'] },
      { name: 'Sam Rivera', affiliations: ['Shared', 'Lab'] },
      { name: 'Nora Kim', affiliations: [] },
    ],
    notes: 'Equal contributions',
  };
  expect(articleAuthors({ credits })).toEqual(['Alex Chen', 'Sam Rivera', 'Nora Kim']);
  expect(articleCredits({ credits })).toEqual({
    authors: [
      { name: 'Alex Chen', numbers: [1, 2] },
      { name: 'Sam Rivera', numbers: [2, 3] },
      { name: 'Nora Kim', numbers: [] },
    ],
    institutions: ['University', 'Shared', 'Lab'],
    contributions: [],
    notes: credits.notes,
  });
});

test('separate equal contribution groups leave citation names and affiliation numbers alone', () => {
  const names = ['Alex Chen', 'Maya Patel', 'Sam Rivera', 'Nora Kim', 'Eli Morgan', 'Leo Silva'];
  const groups = ['A', 'A', 'A', 'B', 'B', undefined];
  const credits = { authors: names.map((name, i) => ({
    name, equal: groups[i], affiliations: i === 4 ? ['Lab', 'School'] : [],
  })) };
  const result = articleCredits({ credits });
  expect(articleAuthors({ credits, authors: ['Unused'] })).toEqual(names);
  expect(result.authors.map(a => a.symbol)).toEqual(['*', '*', '*', '†', '†', undefined]);
  expect(result.authors[4].numbers).toEqual([1, 2]);
  expect(result.contributions).toEqual([
    { symbol: '*', names: 'Alex Chen, Maya Patel, and Sam Rivera' },
    { symbol: '†', names: 'Nora Kim and Eli Morgan' },
  ]);
});

test('arXiv mirrors are version-aware and skip filler and non-paper links', () => {
  const article = {
    authors: ['Alex Chen'], title: 'A & B', date: '2026-01-15', url: 'https://example.org/blog/post/',
  };
  const mirrors = [
    { kind: 'arxiv', url: 'https://arxiv.org/abs/0000.00000' },
    { kind: 'arxiv', url: 'https://arxiv.org.example.org/abs/2501.12345' },
    { kind: 'arxiv', url: 'https://arxiv.org/search/' },
  ];
  const fallback = bibtex({ ...article, mirrors });
  expect(fallback).toContain('@misc{chen2026:blog:post,');
  expect(fallback).toContain('url = {' + article.url + '}');
  expect(fallback).not.toContain('eprint');
  for (const id of ['2410.12345', '0704.1234v2', 'hep-th/9901001v3']) {
    const bib = bibtex({ ...article, mirrors: [...mirrors, { kind: 'arxiv', url: 'https://arxiv.org/abs/' + id }] });
    expect(bib).toContain('eprint = {' + id + '}');
    expect(bib).toContain('url = {https://arxiv.org/abs/' + id + '}');
  }
});

test('the Citation label, its copy icon and /cite copy the same published BibTeX', async ({ page }) => {
  await page.addInitScript(() => {
    window.copies = [];
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async text => { window.copies.push(text); } },
    });
  });
  for (const path of ['/blog/localizing-factual-recall/', '/notes/on-reading-slowly/', '/research/sae-feature-geometry/', '/agents/']) {
    await page.goto(path);
    const citation = await page.locator('meta[name="bibtex"]').getAttribute('content');
    expect(citation).toBe(await (await page.request.get(path + 'citation.bib')).text());
    const actions = page.getByRole('group', { name: 'Export' });
    await expect(actions.locator('[download], details')).toHaveCount(0);
    await expect(actions.getByRole('link', { name: /^Markdown/ })).toBeVisible();
    const button = actions.getByRole('button', { name: /^Citation/ });
    await button.locator('.menu-label').click();
    await button.locator('svg').click();
    await expect.poll(() => page.evaluate(() => window.copies)).toEqual([citation, citation]);
    await expect(page.locator('.toast')).toHaveText('Copied BibTeX');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    const query = page.getByRole('dialog').getByRole('combobox');
    await query.fill('/cite');
    await expect(page.getByRole('option')).toContainText('Copy BibTeX');
    await query.press('Enter');
    await expect.poll(() => page.evaluate(() => window.copies)).toEqual([citation, citation, citation]);
  }
});

test('article openings line up across different title lengths and tag sets', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/blog/');
  const blogSize = await page.locator('.blog-list h1').evaluate(el => parseFloat(getComputedStyle(el).fontSize));
  for (const [width, titleSize] of [
    [1440, blogSize], [824, blogSize], [800, 44.8], [768, 43.2], [641, 43.2],
    [640, 38.88], [500, 38.88], [390, 33.15], [320, 30.96],
  ]) {
    await page.setViewportSize({ width, height: 900 });
    const openings = [];
    for (const path of ['/blog/stress-test/', '/notes/on-reading-slowly/', '/blog/localizing-factual-recall/', '/research/sae-feature-geometry/']) {
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      const size = await page.locator('.post-header h1').evaluate(el => parseFloat(getComputedStyle(el).fontSize));
      expect(size).toBeCloseTo(titleSize, 1);
      const { first, bottom, lastTag, meta, overflow } = await page.evaluate(() => {
        const box = selector => document.querySelector(selector).getBoundingClientRect();
        return { first: box('.post-content > :first-child').top, bottom: box('.post-meta').bottom,
          lastTag: box('.post-header .tags').bottom, meta: box('.post-meta').top,
          overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth };
      });
      expect(overflow).toBe(false);
      expect(meta - lastTag).toBeGreaterThan(12);
      expect(first - bottom).toBeGreaterThan(20);
      openings.push(first);
    }
    expect(Math.max(...openings) - Math.min(...openings)).toBeLessThan(1);
  }
});

test('reading statistics stay centered even when they break onto separate lines', async ({ page }) => {
  await page.goto('/blog/localizing-factual-recall/');
  await page.evaluate(() => document.fonts.ready);
  for (const width of [390, 170, 153]) {
    await page.setViewportSize({ width, height: 850 });
    const { bar, group, words, read } = await page.evaluate(() => {
      const box = selector => document.querySelector(selector).getBoundingClientRect();
      return { bar: box('.post-meta'), group: box('.post-reading'), words: box('.meta-words'), read: box('.meta-read') };
    });
    const center = box => box.x + box.width / 2;
    expect(Math.abs(center(group) - center(bar))).toBeLessThan(1);
    if (width < 200) {
      expect(read.top).toBeGreaterThan(words.top);
      for (const label of [words, read]) expect(Math.abs(center(label) - center(bar))).toBeLessThan(1);
    }
  }
});

test('the stress test shows two independent groups, shared affiliations and individual roles', async ({ page }) => {
  await page.goto('/blog/stress-test/#article:credits');
  const credits = page.locator('.paper-byline');
  await expect(credits).toBeVisible();
  await expect(credits.locator('.paper-authors > span')).toHaveCount(8);
  const authorInk = await credits.locator('.paper-authors').evaluate(el => getComputedStyle(el).color);
  await expect(credits.locator('.paper-authors sup').first()).toHaveCSS('color', authorInk);
  await expect(credits.locator('.paper-affiliations li')).toHaveCount(5);
  await expect(credits.locator('.paper-contributions > span')).toHaveText([
    '* Alex Chen, Maya Patel, and Sam Rivera contributed equally.',
    '† Nora Kim and Eli Morgan contributed equally.',
  ]);
  await expect(credits).toContainText('Leo prepared the figures');
  await expect(credits).toContainText('fictional examples');
});
