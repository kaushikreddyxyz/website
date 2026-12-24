import { chromium, expect, test, webkit } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// 100 headings on one page and one more on a newer page exercise the
// pagination boundary independently of edits to the site's real posts.
const blog = {
  t: 'Atlas', o: 'Finding a needle in a haystack.', g: ['math'],
  d: '2024-01-01', w: 600, l: 6, v: 'AA==',
};
const note = {
  t: 'Field notes', u: '/notes/field/', h: null, o: 'Needle and beacon.',
  g: ['tools', 'tooling'], d: '2025-05-04', w: 3, l: 3, v: 'AA==',
};
const entries = [
  ...Array.from({ length: 100 }, (_, i) => ({
    ...blog, h: 'Part ' + i, u: '/blog/atlas/#part-' + i,
  })),
  note,
];

test.beforeEach(async ({ page }) => {
  await page.route('**/search/index.json', (route) =>
    route.fulfill({ json: { dims: 1, entries } }));
  await page.context().route('**/search/{vocab.json,m2v.bin}', route => route.fulfill({ status: 404 }));
});

test('palette groups commands, flags new tabs and keeps aliases out of labels', async ({ page }) => {
  await page.goto('/blog/localizing-factual-recall/');
  await page.keyboard.press('Control+k');
  const palette = page.getByRole('dialog');
  const input = palette.getByRole('combobox');
  await input.fill('/');
  await expect(palette.locator('.kbar-label')).toHaveText(['Tools', 'Contact', 'This page', 'Explore']);
  await expect(palette.locator('.kbar-label:text-is("Explore") ~ [role=option] .kbar-cmd')).toContainText(['/sudo']);
  const commands = palette.getByRole('option');
  await expect(commands.first().locator('.kbar-cmd')).toHaveText('/theme');
  // Astro dev omits generated PDFs. The built site offers them for this article.
  const exports = await page.locator('.pdf-link a').count() ? ['/pdf', '/md'] : ['/md'];
  await expect(commands.filter({ has: page.locator('.kbar-ext svg') }).locator('.kbar-cmd'))
    .toHaveText(['/feedback', ...exports, '/rss']);
  await expect(commands.filter({ hasText: 'Opens in a new tab' })).toHaveCount(exports.length + 2);
  await expect(palette.locator('.kbar-results')).not.toContainText('/book');

  for (const [query, name] of [
    ['/c', '/calendar'], ['/book', '/calendar'], ['/mcp', '/agents'], ['/markdown', '/md'],
    ['/bib', '/cite'], ['/standard', '/pattern'], ['/regex', '/pattern'], ['/link', '/url'],
  ]) {
    await input.fill(query);
    await expect(palette.getByRole('option', { selected: true }).locator('.kbar-cmd')).toHaveText(name);
    await input.press('Tab');
    await expect(input).toHaveValue(name);
  }
});

test('palette shortcuts share a description column and tags keep only the count', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Control+k');
  const palette = page.getByRole('dialog');
  const input = palette.getByRole('combobox');
  await page.evaluate(() => document.fonts.ready);
  for (const width of [960, 320]) {
    await page.setViewportSize({ width, height: 750 });
    let column;
    for (const prefix of ['', '/', '@']) {
      await input.fill(prefix);
      const rows = palette.getByRole('option').filter({ has: page.locator('.kbar-cmd') });
      await expect(rows.first()).toBeVisible();
      const pairs = await rows.evaluateAll(options => options.map(option => {
        const label = option.querySelector('.kbar-title').getBoundingClientRect();
        const desc = option.querySelector('.kbar-snippet').getBoundingClientRect();
        return [desc.left, desc.top < label.bottom && desc.left >= label.right - 0.5];
      }));
      column ??= pairs[0][0];
      for (const [x, inline] of pairs) {
        expect(inline).toBe(true);
        expect(x).toBeCloseTo(column, 0);
      }
    }
    await input.fill('#');
    const tag = palette.getByRole('option').filter({ hasText: '#math' });
    await expect(tag.locator('.item-count')).toBeVisible();
    await expect(tag.locator('.kbar-snippet')).toHaveCount(0);
  }
});

test('palette counts and their heading line up with the new-tab icons', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Control+k');
  const palette = page.getByRole('dialog');
  await palette.getByRole('combobox').fill('@');
  await expect(palette.locator('.item-count').first()).toBeVisible();
  await expect(palette.locator('.kbar-ext svg').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  // Exercise a large count without building a thousand-page search index.
  await palette.locator('.item-count > [aria-hidden]').first().evaluate(el => { el.textContent = '1234'; });
  for (const width of [960, 320]) {
    await page.setViewportSize({ width, height: 750 });
    const centers = await palette.locator('.count-heading span[title] > [aria-hidden], .item-count > [aria-hidden], .kbar-ext svg')
      .evaluateAll(items => items.map(item => {
        const box = item.getBoundingClientRect();
        return box.x + box.width / 2;
      }));
    expect(Math.max(...centers) - Math.min(...centers)).toBeLessThan(1);
  }
});

test('palette opens RSS and the appropriate Markdown link in a new tab', async ({ page }) => {
  // RSS and the index are generated at build time. Use plain text so neither
  // browser starts a download when checking the new tab's destination.
  await page.context().route(/\/(rss\.xml|llms\.txt)$/, route =>
    route.fulfill({ contentType: 'text/plain', body: 'test' }));
  for (const [path, command, label, destination] of [
    ['/', '/rss', 'RSS feed', '/rss.xml'],
    ['/', '/md', 'Open Markdown', '/markdown/pages/home.txt'],
    ['/blog/localizing-factual-recall/', '/md', 'Open Markdown', '/markdown/blog/localizing-factual-recall.txt'],
    ['/blog/', '/md', 'Markdown index', '/llms.txt'],
  ]) {
    await page.goto(path);
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('combobox').fill(command);
    await expect(dialog.getByRole('option')).toContainText(label);
    const opened = page.context().waitForEvent('page');
    await dialog.getByRole('combobox').press('Enter');
    const tab = await opened;
    await expect(tab).toHaveURL(new URL(destination, page.url()).href);
    await tab.close();
  }
});

test('latest waits for the index and keeps catalog order on tied dates', async ({ page }) => {
  const { promise, resolve } = Promise.withResolvers();
  await page.route('**/search/index.json', async route => {
    await promise;
    await route.fulfill({ json: { dims: 1, entries: [
      { ...note, u: '/agents/' }, { ...note, u: '/blog/first/#section' }, note,
    ] } });
  });
  await page.route('**/blog/first/', route => route.fulfill({ body: 'First' }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  const input = page.getByRole('dialog').getByRole('combobox');
  await input.fill('/latest');
  await input.press('Enter');
  resolve();
  await expect(page).toHaveURL(/\/blog\/first\/$/);
});

test('random explains an empty catalog instead of opening a standalone page', async ({ page }) => {
  await page.route('**/search/index.json', route =>
    route.fulfill({ json: { dims: 1, entries: [{ ...note, u: '/agents/' }] } }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  const input = page.getByRole('dialog').getByRole('combobox');
  await input.fill('/random');
  await input.press('Enter');
  await expect(page.locator('.toast')).toHaveText('No published posts yet.');
});

test('articles load the search index when the palette opens', async ({ page }) => {
  const requests = [];
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path === '/search/index.json') requests.push(path);
  });
  await page.clock.install();
  await page.goto('/blog/localizing-factual-recall/');
  await page.clock.runFor(6500);
  expect(requests).toEqual([]);
  const index = page.waitForResponse(response => response.url().endsWith('/search/index.json'));
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await index;
  expect(requests).toEqual(['/search/index.json']);
});

test('the search model is warmed once and reused across page loads', async ({ browserName, baseURL }, testInfo) => {
  // Ephemeral WebKit contexts clear Cache Storage on navigation.
  const profile = await mkdtemp(join(tmpdir(), 'search-model-test-'));
  const browserType = browserName === 'webkit' ? webkit : chromium;
  const context = await browserType.launchPersistentContext(profile, { baseURL, channel: testInfo.project.use.channel });
  try {
    const page = context.pages()[0];
    const requests = [];
    for (const filename of ['vocab.json', 'm2v.bin']) {
      await context.route('**/search/' + filename, route => {
        requests.push(filename);
        return route.fulfill({ body: 'model fixture' });
      });
    }
    await page.goto('/');
    const modelCached = () => page.evaluate(async () => {
      const cache = await caches.open('site-search-model-v1');
      return !!(await cache.match('/search/vocab.json')) && !!(await cache.match('/search/m2v.bin'));
    });
    await expect.poll(modelCached).toBe(true);
    expect(requests.sort()).toEqual(['m2v.bin', 'vocab.json']);
    const worker = page.waitForEvent('worker');
    await page.goto('/notes/');
    const warmed = await worker;
    await warmed.evaluate(() => new Promise(resolve => setTimeout(resolve, 50)));
    await expect.poll(modelCached).toBe(true);
    expect(requests).toHaveLength(2);
  } finally {
    await context.close();
    await rm(profile, { recursive: true, force: true });
  }
});

test('Pattern search updates the URL as controls change and restores the latest settings', async ({ page }) => {
  const initial = '/search/?mode=pattern&q=needle&page=2';
  await page.goto(initial);
  const rows = page.locator('#sp-results > li');
  const count = page.locator('#sp-count-value');
  await expect(count).toHaveText('101 / 101 results');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText(note.t);
  await page.getByRole('button', { name: 'First result page' }).click();
  await expect(rows).toHaveCount(100);
  await expect(count).toHaveText('1–100 / 101 results');
  await expect(page).toHaveURL('/search/?mode=pattern&q=needle');

  await page.getByRole('button', { name: 'Grouped', exact: true }).click();
  await expect(count).toHaveText('2 pages', { useInnerText: true });
  await expect(rows.first()).toContainText('100 matches');
  await page.getByRole('button', { name: 'Date', exact: true }).click();
  await expect(rows.first()).toContainText(note.t);
  await expect(page).toHaveURL('/search/?mode=pattern&q=needle&view=grouped&sort=newest');

  const sorted = '/search/?mode=pattern&q=needle&view=grouped&sort=newest&word=1';
  await page.goto(sorted);
  await expect(count).toHaveText('2 pages', { useInnerText: true });
  await expect(rows.first()).toContainText(note.t);
  await expect(page.getByRole('button', { name: 'Whole words' })).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('button', { name: 'Match case' }).click();
  await expect(count).toHaveText('1 page', { useInnerText: true });
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText(blog.t);
  await expect(page).toHaveURL(sorted + '&case=1');
  await page.reload();
  await expect(count).toHaveText('1 page', { useInnerText: true });
  await expect(rows.first()).toContainText(blog.t);
});

test('Regex keeps palette and URL matches, case, highlights and grouped counts in sync', async ({ page }) => {
  // Matching and highlighting must both avoid compiling the pattern on the UI thread.
  await page.addInitScript(() => {
    window.RegExp = new Proxy(RegExp, {
      construct(target, args) {
        if (String(args[0]).includes('N[e]edle')) window.compiledOnMain = true;
        return Reflect.construct(target, args);
      },
    });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  const palette = page.getByRole('dialog');
  await palette.getByRole('button', { name: 'Pattern', exact: true }).click();
  await palette.getByRole('button', { name: 'Regex' }).click();
  await palette.getByRole('button', { name: 'Match case' }).click();
  await palette.getByRole('combobox').fill('N[e]edle');
  await expect(palette.getByRole('option')).toHaveCount(1);
  await expect(palette.getByRole('option')).toContainText(note.t);
  await expect(palette.locator('mark')).toHaveText('Needle');
  expect(await page.evaluate(() => window.compiledOnMain)).toBeFalsy();
  await palette.getByRole('link', { name: 'Full search' }).click();
  await expect(page).toHaveURL(/[?&]regex=1(?:&|$)/);
  const rows = page.locator('#sp-results > li');
  await expect(rows).toHaveCount(1);
  await expect(rows.locator('mark')).toHaveText('Needle');
  await page.getByRole('button', { name: 'Grouped', exact: true }).click();
  await page.getByRole('button', { name: 'Match case' }).click();
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText('100 matches');
  await expect(rows.first().locator('mark')).toHaveText('needle');
  // A pending worker has no results yet and must not reset the requested page.
  await page.goto('/search/?mode=pattern&regex=1&q=N%5Be%5Dedle&page=2');
  await expect(page.locator('#sp-count-value')).toHaveText('101 / 101 results');
  await expect(rows).toHaveCount(1);
  await expect(rows.locator('mark')).toHaveText('Needle');
  expect(await page.evaluate(() => window.compiledOnMain)).toBeFalsy();
});

for (const surface of ['page', 'palette']) {
  test(`Regex timeout, invalid input and recovery on the ${surface}`, async ({ page }) => {
    // Stall the first regex worker without evaluating an expensive pattern.
    // The next query uses a real worker, including on WebKit.
    await page.addInitScript(() => {
      window.Worker = class extends Worker {
        constructor(url, options) {
          super(url, options);
          this.stall = options?.name === 'search-regex' && !window.regexState;
        }
        postMessage(...args) {
          if (!this.stall) return super.postMessage(...args);
          window.regexState = 'pending';
        }
        terminate() {
          if (this.stall) window.regexState = 'terminated';
          super.terminate();
        }
      };
    });
    await page.goto('/search/?mode=pattern&regex=1' + (surface === 'page' ? '&q=needle' : ''));
    const palette = page.getByRole('dialog');
    const input = surface === 'page' ? page.locator('#sp-input') : palette.getByRole('combobox');
    const message = surface === 'page' ? page.locator('#sp-message') : palette.locator('.search-message');
    const rows = surface === 'page' ? page.locator('#sp-results > li') : palette.getByRole('option');
    if (surface === 'palette') {
      await page.getByRole('button', { name: 'Search', exact: true }).click();
      await input.fill('needle');
    }
    await page.waitForFunction(() => window.regexState === 'pending', undefined, { timeout: 3000 });
    await expect(input).toBeEditable();
    await expect(message).toContainText('timed out');
    expect(await page.evaluate(() => window.regexState)).toBe('terminated');
    await expect(rows).toHaveCount(0);
    await input.fill('[');
    await expect(message).toContainText('Invalid regular expression');
    await input.fill('bea[c]on');
    await expect(rows).toHaveCount(1);
    await expect(rows.locator('mark')).toHaveText('beacon');
    await expect(message).toBeHidden();
  });
}

test('menu sorting restores the latest order from the URL', async ({ page }) => {
  const initial = '/tags/demo/?sort=title';
  await page.goto(initial);
  const titles = page.locator('[data-sort-list] h2');
  await expect(titles.first()).toHaveText('Formatting & Layout Stress Test');
  await page.getByRole('button', { name: 'Title', exact: true }).click();
  await expect(titles.first()).toHaveText('Lorem Ipsum');
  await expect(page).toHaveURL('/tags/demo/?sort=title-desc');
  await page.reload();
  await expect(titles.first()).toHaveText('Lorem Ipsum');
});

test('each sortable listing displays the word count it sorts by', async ({ page }) => {
  for (const path of ['/blog/', '/notes/', '/research/', '/tags/demo/']) {
    await page.goto(path + '?sort=shortest');
    const rows = page.locator('[data-sort-length]');
    await expect(rows.first()).toBeVisible();
    const counts = await rows.evaluateAll(items => items.map(item => Number(item.dataset.sortLength)));
    await expect(rows.locator('.blog-entry-meta')).toHaveText(counts.toSorted((a, b) => a - b)
      .map(count => new RegExp(`\\s${count.toLocaleString('en-US')} words?\\s*$`)));
  }
});

test('Length still sorts Pattern results by passage or page, showing only dates and matches', async ({ page }) => {
  // The longest page has the shortest passage. The indexed text may also be truncated.
  await page.route('**/search/index.json', route => route.fulfill({ json: {
    dims: 1, entries: [{ ...entries[0], w: 1200 }, { ...note, w: 40, l: 30 }],
  } }));
  await page.goto('/search/?mode=pattern&q=needle&view=flat&sort=shortest');
  const metadata = page.locator('#sp-results .search-result-meta');
  await expect(metadata).toHaveText([/2024-01-01\s*1 match$/, /2025-05-04\s*1 match$/], { useInnerText: true });
  await page.getByRole('button', { name: 'Grouped', exact: true }).click();
  await expect(metadata).toHaveText([/2025-05-04\s*1 match$/, /2024-01-01\s*1 match$/], { useInnerText: true });
});

test('empty Semantic browses eligible pages and empty Pattern waits for text', async ({ page }) => {
  const initial = '/search/?mode=semantic';
  await page.goto(initial);
  const rows = page.locator('#sp-results > li');
  await expect(rows).toHaveCount(2);
  await expect(rows.locator('.search-result-score')).toHaveCount(0);
  await page.getByRole('button', { name: 'Pattern', exact: true }).click();
  await expect(rows).toHaveCount(0);
  await expect(page.locator('#sp-results-bar')).toBeHidden();
  await expect(page).toHaveURL('/search/?mode=pattern');
  await page.goto('/search/?mode=semantic&in=notes');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText(note.t);
});

test('search previews fade only when more lines exist than fit', async ({ page }) => {
  const longText = 'A longer passage with several words. '.repeat(14).trim();
  await page.route('**/search/index.json', route => route.fulfill({ json: {
    dims: 1, entries: [{ ...entries[0], o: longText }, note],
  } }));
  await page.setViewportSize({ width: 700, height: 800 });
  await page.goto('/search/?mode=semantic');
  const long = page.locator('.sp-preview').filter({ hasText: longText });
  const short = page.locator('.sp-preview').filter({ hasText: note.o });
  await expect(long).toHaveCSS('mask-image', /linear-gradient/);
  await expect(short).toHaveCSS('mask-image', 'none');
  await expect(short).toHaveText(note.o);
});

async function searchControlPositions(page) {
  const controls = page.locator([
    '#sp-facet-list .count-heading', '#sp-facet-list button[data-kind]',
    '.sp-filter-shortcuts button', '#sp-results-bar #sp-status', '#sp-results-bar button',
  ].join(', '));
  return controls.evaluateAll(elements => elements.filter(el => el.getClientRects().length).map(el => {
    const { x, y } = el.getBoundingClientRect();
    return [el.id || el.getAttribute('aria-label') || el.textContent.trim(), Math.round(x), Math.round(y)];
  }));
}

for (const hasTouch of [false, true]) {
  test.describe(hasTouch ? 'touch' : 'mouse', () => {
    test.use({ hasTouch });
    test('compact search pairs the palette close button with suppressed autofocus', async ({ page }) => {
      for (const width of hasTouch ? [1024] : [640, 641]) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto('/search/?mode=semantic');
        const compact = hasTouch || width === 640;
        // These widths still allow both result views, even with a touch keyboard.
        await expect(page.locator('#sp-view')).toBeVisible();
        const input = page.locator('#sp-input');
        if (compact) await expect(input).not.toBeFocused();
        else await expect(input).toBeFocused();
        await page.keyboard.press('Control+K');
        await expect(page.getByRole('dialog')).toBeVisible();
        await expect(page.locator('.kbar-close')).toBeVisible({ visible: compact });
      }
    });
  });
}

test('the view switch stays between the count and sorting until the phone layout takes over', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/search/?mode=pattern&q=needle');
  await page.evaluate(() => document.fonts.ready);
  const count = page.locator('#sp-results-bar #sp-count-value');
  for (const view of ['flat', 'grouped']) {
    await page.locator(`#sp-view [data-view="${view}"]`).click();
    for (const width of [1100, 700, 650, 625, 600, 561, 560, 390, 350, 600, 1100]) {
      await page.setViewportSize({ width, height: 800 });
      const flat = width > 560 && view === 'flat';
      await expect(count).toHaveText(flat ? '1–100 / 101 results' : width === 350 ? '2 pg.' : '2 pages', { useInnerText: true });
      if (width <= 560) {
        await expect(page.locator('#sp-view')).toBeHidden();
        continue;
      }
      await expect.poll(() => page.evaluate(() => {
        const box = id => document.getElementById(id).getBoundingClientRect();
        const status = box('sp-status'), view = box('sp-view'), orders = box('sp-orders');
        const left = view.left - status.right, right = orders.left - view.right;
        return left > 0 && Math.abs(left - right) < 1 &&
          Math.abs((view.top + view.bottom) - (orders.top + orders.bottom)) < 2;
      }), { message: view + ' at ' + width }).toBe(true);
    }
  }
  expect(errors).toEqual([]);
});

test('semantic reranking retains keyword hits without moving the search controls', async ({ page }) => {
  let releaseScores;
  const gate = new Promise((resolve) => { releaseScores = resolve; });
  await page.route('**/api/rerank', async (route) => {
    await gate;
    const { docs } = route.request().postDataJSON();
    await route.fulfill({ json: { scores: docs.map(() => 0.001) } });
  });

  await page.goto('/search/?mode=semantic');
  const rows = page.locator('#sp-results > li');
  const count = page.locator('#sp-count-value');
  const toolsFacet = page.locator('#sp-facet-tag-tools');
  await expect(rows).toHaveCount(2);
  await page.evaluate(() => document.fonts.ready);
  const initial = await searchControlPositions(page);
  try {
    await page.getByRole('textbox', { name: 'Search', exact: true }).fill('beacon');
    await expect(page.locator('#sp-message')).toHaveText('Searching by keyword and meaning…');
    await expect(rows).toHaveCount(0);
    await expect(count).toBeEmpty();
    expect(await searchControlPositions(page)).toEqual(initial);
    await toolsFacet.focus();
  } finally {
    releaseScores();
  }
  const message = page.locator('#sp-message');
  await expect(message).toHaveText('No strong semantic matches. Showing keyword matches.');
  await expect(toolsFacet).toContainText('1 page');
  await expect(page.locator('#sp-facet-tag-math')).toContainText('0 pages');
  await expect(rows).toHaveCount(1);
  await expect(count).toHaveText('1 page', { useInnerText: true });
  await expect(toolsFacet).toContainText('1 page');
  await expect(toolsFacet).toBeEnabled();
  await expect(toolsFacet).toBeFocused();
  expect(await searchControlPositions(page)).toEqual(initial);
  const toolbar = await page.locator('#sp-results-bar').boundingBox();
  expect((await message.boundingBox()).y).toBeGreaterThanOrEqual(toolbar.y + toolbar.height);
  await page.getByRole('button', { name: 'Flat', exact: true }).click();
  await expect(count).toHaveText('1 result');
  expect(await searchControlPositions(page)).toEqual(initial);
});

test('semantic grouping links to the best passage and flat results keep their relevance order', async ({ page }) => {
  await page.route('**/search/index.json', (route) => route.fulfill({
    json: { dims: 1, entries: [entries[0], entries[1], note] },
  }));
  await page.route('**/api/rerank', (route) => {
    const { docs } = route.request().postDataJSON();
    const scores = docs.map(doc => doc.startsWith(note.t) ? 0.81 : doc.includes('Part 1') ? 0.49 : 0.04);
    return route.fulfill({ json: { scores } });
  });

  await page.goto('/search/?mode=semantic&q=needle');
  const links = page.locator('#sp-results .sp-item-link');
  await expect(links).toHaveCount(2);
  await expect(links.nth(0)).toHaveAttribute('href', note.u);
  await expect(links.nth(1)).toHaveAttribute('href', entries[1].u);
  const scores = links.locator('.search-result-score');
  await expect(scores).toHaveText(['81%', '49%']);
  await expect(scores.first()).toHaveAttribute('title', 'Estimated semantic relevance');
  await expect(links.locator('.search-result-date')).toHaveText([note.d, blog.d]);

  await page.getByRole('button', { name: 'Flat', exact: true }).click();
  await expect(links).toHaveCount(3);
  await expect(links.locator('.search-result-date')).toHaveText([note.d, blog.d, blog.d]);
  await expect(scores).toHaveText(['81%', '49%']);
  await expect(links.nth(2).locator('.search-result-score')).toHaveCount(0);
  await expect(links.nth(0)).toHaveAttribute('href', note.u);
  await expect(links.nth(1)).toHaveAttribute('href', entries[1].u);
  await expect(links.nth(2)).toHaveAttribute('href', entries[0].u);
});

test('semantic rings leave a gap when relevance rounds to 100%', async ({ page }) => {
  await page.route('**/search/index.json', route => route.fulfill({
    json: { dims: 1, entries: entries.slice(0, 3) },
  }));
  await page.route('**/api/rerank', route => route.fulfill({ json: { scores: [0.994, 0.995, 1] } }));
  await page.goto('/search/?mode=semantic&q=needle&view=flat');
  const rings = page.locator('#sp-results .search-result-score');
  await expect(rings).toHaveText(['>99%', '>99%', '99%']);
  await expect(rings.first()).toHaveAccessibleName('Estimated semantic relevance over 99%');
  await expect(rings.first().locator('circle[stroke-dasharray]')).toHaveAttribute('stroke-dasharray', '99 100');
});

test('semantic reranking includes keyword hits and keeps the local tail in order', async ({ page }) => {
  const candidates = Array.from({ length: 34 }, (_, i) => ({
    ...note, t: 'Passage ' + i, u: '/notes/passage-' + i + '/',
    o: i === 33 ? 'A beacon.' : 'A related passage.',
    v: Buffer.from([127 - i * 2, 0]).toString('base64'),
  }));
  await page.route('**/search/index.json', route => route.fulfill({
    json: { dims: 2, calib: { lo: 0, hi: 1 }, entries: candidates },
  }));
  await page.context().route('**/search/vocab.json', route => route.fulfill({
    json: { meta: { rows: 2, dims: 2 }, vocab: { beacon: 1 }, unkId: 0 },
  }));
  const weights = Buffer.from([0, 0, 127, 0, 0, 0, 128, 63, 0, 0, 128, 63]);
  await page.context().route('**/search/m2v.bin', route => route.fulfill({ body: weights }));
  const batches = [];
  await page.route('**/api/rerank', async route => {
    const { docs } = route.request().postDataJSON();
    batches.push(docs);
    await route.fulfill({ json: { scores: docs.map((_, i) => 0.6 + i / 100) } });
  });

  await page.goto('/search/?mode=semantic&q=beacon&view=flat');
  const links = page.locator('#sp-results .sp-item-link');
  await expect(links).toHaveCount(34);
  await expect(links.first()).toHaveAttribute('href', candidates[28].u);
  await expect(links.nth(29)).toHaveAttribute('href', candidates[0].u);
  expect((await links.evaluateAll(elements => elements.map(link => link.getAttribute('href')))).slice(30))
    .toEqual(candidates.slice(29, 33).map(hit => hit.u));
  expect(batches.map(docs => docs.map(doc => doc.split('\n')[0])))
    .toEqual([[candidates[0], candidates[33], ...candidates.slice(1, 29)].map(hit => hit.t)]);
  await expect(links.locator('.search-result-score')).toHaveCount(30);
  await expect(links.first().locator('.search-result-score')).toHaveText('89%');
  await expect(links.nth(30).locator('.search-result-score')).toHaveCount(0);
});

test('Semantic resolves a title typo while Pattern stays literal', async ({ page }) => {
  const formatting = { ...blog, t: 'Formatting & Layout Stress Test', u: '/blog/stress-test/#some-text' };
  await page.route('**/search/index.json', route => route.fulfill({ json: { dims: 1, entries: [formatting, note] } }));
  const batches = [];
  await page.route('**/api/rerank', route => {
    const { q, docs } = route.request().postDataJSON();
    batches.push({ q, docs });
    return route.fulfill({ json: { scores: docs.map(() => 0.0144) } });
  });
  await page.goto('/search/?mode=semantic&q=frmatting');
  await expect(page.locator('#sp-results .sp-item-link')).toHaveAttribute('href', formatting.u);
  const notice = page.locator('#sp-message');
  await expect(notice).toHaveText('No strong semantic matches. Showing keyword matches.');
  const toolbar = await page.locator('#sp-results-bar').boundingBox();
  const box = await notice.boundingBox();
  expect(box.y).toBeGreaterThanOrEqual(toolbar.y + toolbar.height);
  expect((await page.locator('#sp-results').boundingBox()).y).toBeGreaterThanOrEqual(box.y + box.height);
  expect(batches).toHaveLength(1);
  expect(batches[0].q).toBe('formatting');
  await expect(page.locator('#sp-results .search-result-score')).toHaveCount(0);
  await page.getByRole('button', { name: 'Pattern', exact: true }).click();
  await expect(page.locator('#sp-results .sp-item-link')).toHaveCount(0);
});

test('a corrected title survives low local and cloud scores for the current query', async ({ page }) => {
  const title = { ...blog, t: 'Formatting guide', u: '/blog/format/', v: Buffer.from([0, 127]).toString('base64') };
  await page.route('**/search/index.json', route => route.fulfill({
    json: { dims: 2, calib: { lo: 0, hi: 1 }, entries: [title] },
  }));
  // Hold both steps so a provisional list cannot silently pass this test.
  const model = Promise.withResolvers();
  await page.context().route('**/search/vocab.json', async route => {
    await model.promise;
    await route.fulfill({ json: { meta: { rows: 2, dims: 2 }, vocab: { formatting: 1 }, unkId: 0 } });
  });
  const weights = Buffer.from([0, 0, 127, 0, 0, 0, 128, 63, 0, 0, 128, 63]);
  await page.context().route('**/search/m2v.bin', route => route.fulfill({ body: weights }));
  const cloud = Promise.withResolvers();
  await page.route('**/api/rerank', async route => {
    await cloud.promise;
    await route.fulfill({ json: { scores: [0] } });
  });
  const link = page.locator('#sp-results .sp-item-link');
  const message = page.locator('#sp-message');
  await page.goto('/search/?mode=semantic&q=frmatting&tags=math');
  await expect(message).toHaveText('Searching by keyword and meaning…');
  await expect(link).toHaveCount(0);
  const request = page.waitForRequest('**/api/rerank');
  model.resolve();
  expect((await request).postDataJSON().q).toBe('formatting');
  await expect(message).toHaveText('Searching by keyword and meaning…');
  await expect(link).toHaveCount(0);
  const response = page.waitForResponse('**/api/rerank');
  cloud.resolve();
  await (await response).finished();
  await expect(message).toHaveText('No strong semantic matches. Showing keyword matches.');
  await expect(page.locator('#sp-input')).toHaveValue('frmatting');
  await expect(link).toHaveAttribute('href', title.u);
  await page.locator('#sp-input').fill('zzzzzzzzzz');
  await expect(message).toHaveText('No results.');
  await expect(link).toHaveCount(0);
});

test('Semantic includes matching text from late in a passage in the reranker excerpt', async ({ page }) => {
  const long = { ...blog, u: '/blog/atlas/#code', o: 'Prologue '.repeat(178), p: ' Look for cosine_schedule here.' };
  await page.route('**/search/index.json', route => route.fulfill({ json: { dims: 1, entries: [long, note] } }));
  const sent = page.waitForRequest(request => request.url().endsWith('/api/rerank'));
  await page.route('**/api/rerank', route => route.fulfill({ json: { scores: [0.81] } }));
  await page.goto('/search/?mode=semantic&q=cosine_schedule');
  const { docs } = (await sent).postDataJSON();
  expect(docs).toHaveLength(1);
  expect(docs[0]).toContain('Look for cosine_schedule here.');
  expect(docs[0].length).toBeLessThanOrEqual(1600);
  await expect(page.locator('#sp-results .sp-item-link')).toHaveAttribute('href', long.u);
});

test('Tab takes the hovered palette filter and Full search carries it to the page', async ({ page }) => {
  await page.goto('/search/?mode=pattern');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  const palette = page.getByRole('dialog');
  const query = palette.getByRole('combobox');
  await query.fill('@n');
  await palette.getByRole('option').filter({ hasText: '@now' }).hover();
  await query.press('Tab');
  await expect(palette.getByRole('button', { name: 'Remove @now' })).toBeVisible();
  await query.fill('needle');
  await palette.getByRole('button', { name: 'Whole words' }).click();
  await palette.getByRole('link', { name: 'Full search' }).click();
  await expect(page).toHaveURL(/[?&]in=now(?:&|$)/);
  await expect(page.getByRole('button', { name: 'Remove @now' })).toBeVisible();
  await expect(page.locator('#sp-input')).toHaveValue('needle');
  await expect(page.getByRole('button', { name: 'Whole words' })).toHaveAttribute('aria-pressed', 'true');
});

test.describe('phone layout', () => {
  test.use({ viewport: { width: 390, height: 812 }, hasTouch: true, isMobile: true });

  test('wrapped search labels align with the query and tap targets stay inside the field', async ({ page }) => {
    for (const params of ['mode=pattern', 'mode=semantic&tags=tooling']) {
      await page.goto('/search/?' + params);
      await expect(page.locator('#sp-modes [aria-pressed="true"].menu-choice')).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      for (const query of ['', 'needle'.repeat(20)]) {
        await page.locator('#sp-input').fill(query);
        for (const width of [153, 174, 187, 190, 234, 287, 318, 320, 360, 361, 390]) {
          await page.setViewportSize({ width, height: 812 });
          const violations = await page.locator('#sp-inputrow').evaluate(row => {
            const box = row.getBoundingClientRect();
            const css = getComputedStyle(row);
            const left = box.left + row.clientLeft + parseFloat(css.paddingLeft);
            const right = box.right - row.clientLeft - parseFloat(css.paddingRight);
            const issues = [];
            let lastModeY = row.querySelector('input').getBoundingClientRect().bottom;
            for (const el of row.querySelectorAll('input, button, .filter-chip, .kbar-match-glyph, .kbar-mode .ui-text')) {
              const rect = el.getBoundingClientRect();
              if (!rect.width) continue;
              // The empty field's caret and the modifier padding sit outside the text inset.
              const padded = el.matches('input:placeholder-shown, [data-gopt], .kbar-match-glyph');
              const bound = padded ? box.left + row.clientLeft : left;
              if (rect.left < bound - 0.5 || rect.right > right + 0.5) issues.push(el.outerHTML);
              if (el.matches('[data-gopt]') && Math.min(rect.width, rect.height) < 36) issues.push('Small target');
              if (el.matches('.kbar-mode')) {
                const label = el.querySelector('.ui-text').getBoundingClientRect();
                if (rect.top > lastModeY + 1 && Math.abs(label.left - left) > 0.5) {
                  issues.push('Indented row at ' + el.textContent.trim());
                }
                lastModeY = rect.bottom;
              }
            }
            return issues;
          });
          expect(violations, params + ' at ' + width).toEqual([]);
        }
      }
    }
  });

  test('filter shortcuts stay on the left and the caret clears the placeholder', async ({ page }) => {
    await page.goto('/search/?mode=pattern');
    const input = page.locator('#sp-input');
    const section = page.locator('.sp-filter-shortcuts [data-filter-prefix="@"] .ui-text');
    await page.evaluate(() => document.fonts.ready);
    for (const width of [287, 390, 920, 320]) {
      await page.setViewportSize({ width, height: 760 });
      const narrow = width < 560;
      await expect(input).toHaveAttribute('placeholder', narrow ? /^\u2009Search$/ : /^\u2009Search,/);
      await input.focus();
      const caret = await input.boundingBox();
      const gap = await input.evaluate(el => {
        const style = getComputedStyle(el);
        const ctx = document.createElement('canvas').getContext('2d');
        ctx.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
        return ctx.measureText(el.placeholder[0]).width;
      });
      const box = await page.locator('#sp-inputrow').boundingBox();
      if (narrow) expect((await section.boundingBox()).x).toBeCloseTo(box.x, 0);
      await input.fill('needle');
      const typed = await input.boundingBox();
      expect(typed.x - caret.x).toBeGreaterThan(1);
      expect(Math.abs(typed.x - caret.x - gap)).toBeLessThan(1);
      if (narrow) {
        await expect(page.locator('#sp-count-value')).toBeVisible();
        expect((await section.boundingBox()).x).toBeCloseTo(box.x, 0);
      }
      await input.fill('');
    }
  });

  test('the palette aligns wrapped labels and keeps the divider between adjacent groups', async ({ page }) => {
    await page.goto('/search/?mode=pattern');
    await page.locator('.nav-search').click();
    const row = page.locator('.kbar-inputrow');
    const input = row.locator('input');
    const match = row.locator('[data-gopt="case"]');
    const modes = row.locator('.kbar-mode-group');
    await expect(match).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    for (const width of [235, 287, 320, 361, 390]) {
      await page.setViewportSize({ width, height: 812 });
      const first = await match.locator('.ui-text').boundingBox();
      const mode = await modes.locator('.ui-text').first().boundingBox();
      const split = mode.y > first.y + first.height;
      expect(split).toBe(width < 320);
      expect(await modes.evaluate(el => getComputedStyle(el, '::before').content !== 'none')).toBe(!split);
      if (split) expect(mode.x).toBeCloseTo(first.x, 0);
      expect(await row.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true);

      const caret = await input.boundingBox();
      expect(first.x - caret.x).toBeCloseTo(3.24, 0);
      await input.fill('s');
      expect((await input.boundingBox()).x).toBeCloseTo(first.x, 0);
      await match.click();
      expect((await match.locator('.ui-text').boundingBox()).x).toBeCloseTo(first.x, 0);
      await match.click();
      await input.fill('');
    }
  });

  test('typed and tapped filters open below the shortcuts without moving results', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 730 });
    await page.goto('/search/?mode=pattern&q=needle');
    await expect(page.locator('#sp-results > li')).toHaveCount(2);
    await page.evaluate(() => document.fonts.ready);
    const input = page.locator('#sp-input');
    const list = page.getByRole('listbox', { name: 'Filter suggestions' });
    const positions = () => page.evaluate(() =>
      ['.sp-filter-shortcuts', '#sp-results-bar', '#sp-results'].map(s => document.querySelector(s).getBoundingClientRect().top));
    const before = await positions();
    for (const [prefix, other] of [['@', 'tag'], ['#', 'section']]) {
      await input.fill('needle ');
      await page.keyboard.insertText(prefix);
      await expect(list).toBeVisible();
      const menu = await list.boundingBox();
      const shortcuts = await page.locator('.sp-filter-shortcuts').boundingBox();
      expect(menu.y).toBeGreaterThanOrEqual(shortcuts.y + shortcuts.height);
      expect(menu.y + menu.height).toBeGreaterThan(before[2]);
      expect(await positions()).toEqual(before);
      await page.getByRole('button', { name: 'Filter by ' + other }).tap();
      await expect(list.getByRole('option').first()).toContainText(other === 'tag' ? '#' : '@');
      expect(await positions()).toEqual(before);
      await input.press('Escape');
      await expect(list).toBeHidden();
      expect(await positions()).toEqual(before);
    }
  });

  test('a filtered Pattern prompt has one divider and a short screen keeps options clear of the footer', async ({ page }) => {
    await page.setViewportSize({ width: 234, height: 350 });
    await page.goto('/search/?mode=pattern&tags=math');
    await expect(page.locator('#sp-message')).toContainText('Enter a pattern');
    await expect(page.locator('.sp-query-controls')).toHaveCSS('border-bottom-width', '1px');
    await expect(page.locator('#sp-message')).toHaveCSS('border-top-width', '0px');
    await page.getByRole('button', { name: 'Filter by section' }).tap();
    const menu = page.getByRole('listbox', { name: 'Filter suggestions' });
    await expect(menu).toBeInViewport({ ratio: 0.98 });
    const box = await menu.boundingBox();
    expect(box.y + box.height).toBeLessThanOrEqual((await page.locator('.site-footer').boundingBox()).y);
    await menu.getByRole('option').last().tap();
    await expect(page.getByRole('button', { name: 'Remove @home' })).toBeVisible();
  });

  test('Pattern keeps the mobile controls in place through an empty search and recovery', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 730 });
    await page.goto('/search/?mode=pattern&q=needle&sort=newest');
    const field = page.locator('#sp-input');
    const rows = page.locator('#sp-results > li');
    const count = page.locator('#sp-count-value');
    const date = page.getByRole('button', { name: 'Date', exact: true });
    await expect(rows).toHaveCount(2);
    await expect(date).toHaveAttribute('aria-pressed', 'true');
    await page.evaluate(() => document.fonts.ready);
    const populated = await searchControlPositions(page);

    await field.fill('xyz');
    await expect(page.locator('#sp-message')).toHaveText('No results.');
    await expect(rows).toHaveCount(0);
    await expect(count).toBeVisible();
    await expect(count).toHaveText('0 pg.', { useInnerText: true });
    await expect(page.getByRole('button', { name: 'Grouped', exact: true })).toBeHidden();
    expect(await searchControlPositions(page)).toEqual(populated);

    await page.setViewportSize({ width: 1200, height: 800 });
    await expect(page.locator('#sp-results-bar #sp-count-value')).toHaveText('0 results');
    await expect(page.locator('#sp-facet-tag-tools')).toContainText('0 pages');
    await page.setViewportSize({ width: 320, height: 730 });
    await expect(page.locator('#sp-results-bar #sp-count-value')).toHaveText('0 pg.', { useInnerText: true });

    await field.fill('beacon');
    await expect(rows).toHaveCount(1);
    await expect(count).toHaveText('1 pg.', { useInnerText: true });
    await expect(date).toHaveAttribute('aria-pressed', 'true');
    expect(await searchControlPositions(page)).toEqual(populated);
  });

  test('sort controls wrap in pairs beside the count without a resize loop', async ({ page }) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setViewportSize({ width: 390, height: 765 });
    await page.goto('/search/?mode=pattern&q=needle');
    await page.evaluate(() => document.fonts.ready);
    for (const width of [390, 320, 390, 320]) {
      await page.setViewportSize({ width, height: 765 });
      await expect(page.locator('#sp-results-bar #sp-count-value')).toBeVisible();
      const groups = await page.locator('#sp-orders button').evaluateAll(buttons => {
        const rows = buttons.map(el => Math.round(el.getBoundingClientRect().top));
        return [...new Set(rows)].map(y => rows.filter(top => top === y).length);
      });
      expect(groups).toEqual(width === 390 ? [4] : [2, 2]);
    }
    expect(errors).toEqual([]);
  });

  test('the first results keep the layout top and the count above the list', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 730 });
    let releaseIndex;
    const indexGate = new Promise(resolve => { releaseIndex = resolve; });
    await page.route('**/search/index.json', async route => {
      await indexGate;
      await route.fulfill({ json: { dims: 1, entries } });
    });

    await page.goto('/search/?mode=pattern&q=needle');
    await expect(page.locator('#sp-message')).toHaveText('Loading search…');
    await expect(page.getByRole('contentinfo')).not.toBeInViewport({ ratio: 0.01 });
    await page.evaluate(async () => { await document.fonts.ready; });
    const loadingTop = await page.locator('.sp-layout').evaluate(layout => layout.getBoundingClientRect().top);

    // Check the first populated frame as well as the settled toolbar.
    await page.evaluate(() => {
      const layout = document.querySelector('.sp-layout');
      const results = document.getElementById('sp-results');
      window.firstSearchResults = new Promise(resolve => {
        const observer = new MutationObserver(() => {
          if (!results.firstElementChild) return;
          observer.disconnect();
          resolve({
            top: layout.getBoundingClientRect().top,
            countParent: document.getElementById('sp-status').parentElement.id,
          });
        });
        observer.observe(results, { childList: true });
      });
    });
    releaseIndex();

    const firstResults = await page.evaluate(() => window.firstSearchResults);
    expect(firstResults.top).toBeCloseTo(loadingTop);
    expect(firstResults.countParent).toBe('sp-results-bar');
  });

  test('typing a filter, tapping a suggestion, and inserting a soft-keyboard space apply chips', async ({ page }) => {
    const initial = '/search/?mode=pattern&q=needle&view=flat&page=2';
    await page.goto(initial);
    const input = page.locator('#sp-input');
    const count = page.locator('#sp-count-value');
    await expect(count).toHaveText('2 pages', { useInnerText: true });
    await expect(page.getByRole('button', { name: 'Flat', exact: true })).toBeHidden();

    await page.getByRole('button', { name: 'Filter by section' }).tap();
    await expect(input).toHaveValue('needle @');
    await page.keyboard.insertText('not');
    await page.keyboard.insertText(' ');
    await expect(page.getByRole('button', { name: 'Remove @notes' })).toBeVisible();
    await expect(count).toHaveText('1 page', { useInnerText: true });

    await page.getByRole('button', { name: 'Filter by tag' }).tap();
    await page.getByRole('option').filter({ hasText: '#tools' }).tap();
    await expect(page.getByRole('button', { name: 'Remove #tools' })).toBeVisible();
    await expect(page.getByRole('listbox', { name: 'Filter suggestions' })).toBeHidden();
    await expect(page.locator('#sp-results > li')).toContainText(note.t);
    await expect(page).toHaveURL('/search/?mode=pattern&q=needle&in=notes&tags=tools');
    await page.setViewportSize({ width: 1200, height: 800 });
    await expect(page.getByRole('button', { name: 'Flat', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#sp-facets [data-value="tools"]')).toBeVisible();
  });
});

test('selected sections and tags keep their label weight and share the chip text color', async ({ page }) => {
  await page.goto('/search/?mode=pattern&q=needle');
  for (const [kind, value, label] of [['scope', 'notes', '@notes'], ['tag', 'tools', '#tools']]) {
    const facet = page.locator(`#sp-facet-${kind}-${value}`);
    await expect(facet).toBeVisible();
    const text = facet.locator('span').first();
    const weight = await text.evaluate(el => getComputedStyle(el).fontWeight);
    await facet.click();
    await page.mouse.move(0, 0);
    await expect(facet).toHaveAttribute('aria-pressed', 'true');
    const chip = page.locator('#sp-chips .filter-chip > span').filter({ hasText: label });
    await expect(text).toHaveCSS('font-weight', weight);
    await expect(chip).toHaveCSS('font-weight', weight);
    await expect(text).toHaveCSS('color', await chip.evaluate(el => getComputedStyle(el).color));
  }
});

test('page completion skips applied sections and tags on desktop and phone', async ({ page }) => {
  await page.goto('/search/?mode=pattern&q=needle&in=notes&tags=tooling');
  const field = page.locator('#sp-input');
  await field.fill('needle @n');
  await expect(field).toHaveAttribute('aria-activedescendant', 'sp-facet-scope-now');
  await expect(page.locator('#sp-facet-scope-notes')).toHaveAttribute('aria-pressed', 'true');
  await field.press('Tab');
  await expect(page.getByRole('button', { name: 'Remove @notes' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remove @now' })).toBeVisible();

  // The desktop list still supports deliberately toggling a filter off.
  await page.locator('#sp-facet-scope-notes').click();
  await expect(page.getByRole('button', { name: 'Remove @notes' })).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 812 });
  await field.fill('needle #tool');
  const options = page.getByRole('listbox', { name: 'Filter suggestions' }).getByRole('option');
  await expect(options).toHaveCount(1);
  await expect(options.first()).toContainText('#tools');
  await field.press('Tab');
  await expect(page.getByRole('button', { name: 'Remove #tools' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remove #tooling' })).toBeVisible();
  await field.fill('needle #tool');
  await expect(page.getByRole('listbox', { name: 'Filter suggestions' })).toBeHidden();
});

test('palette completion offers the remaining filter for a repeated prefix', async ({ page }) => {
  await page.goto('/search/?mode=pattern');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  const palette = page.getByRole('dialog');
  const field = palette.getByRole('combobox');
  for (const [prefix, selected, remaining] of [
    ['@n', '@notes', '@now'],
    ['#tool', '#tooling', '#tools'],
  ]) {
    await field.fill(selected);
    await expect(palette.getByRole('option', { selected: true })).toContainText(selected);
    await field.press('Tab');
    await field.fill(prefix);
    await expect(palette.getByRole('option', { selected: true })).toContainText(remaining);
    await field.press('Tab');
    await expect(palette.getByRole('button', { name: 'Remove ' + selected })).toBeVisible();
    await expect(palette.getByRole('button', { name: 'Remove ' + remaining })).toBeVisible();
  }
});

test('homepage opens the booking calendar in place and links to feedback and Now', async ({ page, context }) => {
  await context.route('https://app.cal.com/embed/embed.js', route => route.fulfill({
    contentType: 'text/javascript',
    body: `
      const booking = window.Cal.q.find(([action]) => action === 'modal');
      if (booking?.[1].calLink) {
        const modal = document.createElement('cal-modal-box');
        modal.textContent = 'Booking calendar';
        modal.setAttribute('role', 'dialog');
        document.body.append(modal);
      }
    `,
  }));
  await context.route(/^https:\/\/forms\.gle\//, route => route.fulfill({ body: 'test' }));
  await page.goto('/');
  const homeURL = page.url();
  const links = page.getByRole('navigation', { name: 'Quick links' });
  const calendar = links.getByRole('button', { name: '/calendar' });
  await expect(calendar.locator('svg')).toHaveCount(0);
  await calendar.focus();
  await calendar.press('Enter');
  const booking = page.locator('cal-modal-box');
  await expect(booking).toBeVisible();
  await expect(page).toHaveURL(homeURL);
  expect(context.pages()).toEqual([page]);
  await booking.evaluate(modal => modal.remove());

  const feedback = links.getByRole('link', { name: /\/feedback/ });
  const feedbackURL = await feedback.getAttribute('href');
  expect(new URL(feedbackURL).hostname).toBe('forms.gle');
  const opened = context.waitForEvent('page');
  await feedback.locator('svg').click();
  const tab = await opened;
  await expect(tab).toHaveURL(feedbackURL);
  await tab.close();

  const now = links.getByRole('link', { name: '/now' });
  await expect(now.locator('svg')).toHaveCount(0);
  await now.click();
  await expect(page).toHaveURL(/\/now\/$/);
});

test('homepage calendar stays in place when the embed fails to load', async ({ page, context }) => {
  await context.route('https://app.cal.com/embed/embed.js', route => route.abort(), { times: 1 });
  await page.goto('/');
  const homeURL = page.url();
  await page.getByRole('button', { name: '/calendar' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Could not load the booking calendar' })).toBeVisible();
  await expect(page).toHaveURL(homeURL);
  expect(context.pages()).toEqual([page]);
});

test('quick link, footer and palette request the same in-page calendar', async ({ page, context }) => {
  await context.route('https://app.cal.com/embed/embed.js', route => route.fulfill({
    contentType: 'text/javascript',
    body: 'window.calLoaded = true;',
  }));
  await page.goto('/');
  const url = page.url();
  await page.locator('.site-footer [data-icon="cal"]').click();
  await page.waitForFunction(() => window.calLoaded);
  await page.getByRole('button', { name: '/calendar' }).click();
  await page.keyboard.press('Control+k');
  const input = page.getByRole('dialog').getByRole('combobox');
  await input.fill('/book');
  await input.press('Enter');
  await expect(page.getByRole('dialog')).toBeHidden();
  const bookings = await page.evaluate(() => window.Cal.q
    .filter(([action]) => action === 'modal').map(([, options]) => options.calLink));
  expect(bookings).toEqual(Array(3).fill('kaushikreddyxyz'));
  await expect(page).toHaveURL(url);
  expect(context.pages()).toEqual([page]);
});

test('homepage theme button and palette agree about the next theme', async ({ page }) => {
  await page.goto('/?theme=light');
  const button = page.locator('.home-theme');
  await expect(button).toHaveAccessibleName('Switch to dark mode');
  await button.click();
  await expect(button).toHaveAccessibleName('Switch to light mode');
  await expect(button.locator('.sun')).toBeVisible();
  await page.keyboard.press('Control+k');
  const input = page.getByRole('dialog').getByRole('combobox');
  for (const prefix of ['/ theme', '/light']) {
    await input.fill(prefix);
    await expect(page.getByRole('option')).toContainText('Switch to light mode');
  }
  await input.press('Enter');
  await expect(button).toHaveAccessibleName('Switch to dark mode');
  await expect(button.locator('.moon')).toBeVisible();
  await expect(page).toHaveURL(/\?theme=light$/);
  await page.keyboard.press('Control+k');
  await input.fill('/theme');
  await expect(page.getByRole('option')).toContainText('Switch to dark mode');
});

test('/theme switches the current page and favicon in place', async ({ page }) => {
  const article = '/blog/localizing-factual-recall/';
  await page.goto(article + '?theme=dark&preview=1#limitations');
  await page.evaluate(async () => {
    await document.fonts.ready;
    document.body.dataset.themeTest = 'original-page';
  });
  const scroll = await page.evaluate(() => window.scrollY);
  const root = page.locator('html');
  const icon = page.locator('link[rel="icon"]');
  const dialog = page.getByRole('dialog', { name: 'Search and commands' });

  async function toggle() {
    await page.keyboard.press('Control+K');
    await expect(dialog).toBeVisible();
    const input = dialog.getByRole('combobox');
    await input.fill('/theme');
    await expect(dialog.getByRole('option')).toContainText('/theme');
    await input.press('Enter');
    await expect(dialog).toBeHidden();
  }

  await expect(icon).toHaveAttribute('href', '/favicon-dark.png');
  await toggle();
  await expect(root).not.toHaveAttribute('data-theme-preview', 'dark');
  await expect(icon).toHaveAttribute('href', '/favicon.png');
  await expect(page).toHaveURL(article + '?theme=light&preview=1#limitations');
  await expect(page.locator('body')).toHaveAttribute('data-theme-test', 'original-page');
  expect(await page.evaluate(() => window.scrollY)).toBe(scroll);

  await toggle();
  await expect(root).toHaveAttribute('data-theme-preview', 'dark');
  await expect(icon).toHaveAttribute('href', '/favicon-dark.png');
  await page.goto('/now/');
  await expect(root).toHaveAttribute('data-theme-preview', 'dark');
});

test('/pdf follows the current page export and honors custom article PDFs', async ({ page, context }) => {
  await context.route('**/*.pdf', route => route.fulfill({ contentType: 'text/plain', body: 'PDF stub' }));
  const dialog = page.getByRole('dialog');
  const input = dialog.getByRole('combobox');
  async function searchPDF(path) {
    await page.goto(path);
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await input.fill('/pdf');
  }
  await searchPDF('/');
  // The static build publishes page PDFs. Astro's development server does not.
  if (await page.locator('link[type="application/pdf"]').count()) {
    const opened = context.waitForEvent('page');
    await input.press('Enter');
    const tab = await opened;
    await expect(tab).toHaveURL(new URL('/article.pdf', page.url()).href);
    await tab.close();
  } else {
    await expect(dialog.getByRole('option')).toHaveCount(0);
  }
  const article = '/blog/localizing-factual-recall/';
  for (const url of [article + 'article.pdf', 'https://example.org/custom.pdf']) {
    await page.route('**' + article, async route => {
      const response = await route.fetch();
      const html = (await response.text()).replace(/<span class="pdf-link">.*?<\/a>\s*<\/span>/s, '');
      const link = '<span class="pdf-link"><a target="_blank" href="' + url + '">PDF</a></span>';
      await route.fulfill({ response, body: html.replace('</h1>', '</h1>' + link) });
    }, { times: 1 });
    await searchPDF(article);
    await expect(dialog.getByRole('option')).toContainText('PDF');
    await expect(dialog.locator('.kbar-ext svg')).toBeVisible();
    const opened = context.waitForEvent('page');
    await input.press('Enter');
    const tab = await opened;
    await expect(tab).toHaveURL(new URL(url, page.url()).href);
    await tab.close();
    await expect(page).toHaveURL(new URL(article, page.url()).href);
  }
});

test('Elsewhere marks external suggestions and opens a profile directly from @', async ({ page, context }) => {
  await context.route('https://github.com/**', route => route.fulfill({ body: 'GitHub' }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  const palette = page.getByRole('dialog');
  await palette.getByRole('combobox').fill('@');
  const elsewhere = palette.getByText('Elsewhere', { exact: true });
  await expect(elsewhere).toBeVisible();
  const external = palette.locator('.kbar-label:text-is("Elsewhere") ~ [role=option]');
  await expect(external.filter({ hasText: '@gh' })).toHaveCount(1);
  await expect(palette.getByRole('option').filter({ hasText: '@cal' })).toHaveCount(0);
  await expect(external.locator('.kbar-ext svg')).toHaveCount(await external.count());
  await expect(palette.getByRole('option').filter({ hasText: '@blog' }).locator('.kbar-ext')).toHaveCount(0);

  for (const [hint, handle] of [
    ['@twitter', '@x'], ['@lesswrong', '@lw'], ['@huggingface', '@hf'], ['@github', '@gh'],
  ]) {
    await palette.getByRole('combobox').fill(hint);
    await expect(external.locator('.kbar-cmd')).toHaveText([handle]);
  }

  const [profile] = await Promise.all([
    context.waitForEvent('page'),
    palette.getByRole('option').filter({ hasText: '@gh' }).locator('.kbar-ext svg').click(),
  ]);
  await expect(profile).toHaveURL('https://github.com/kaushikreddyxyz');
  expect(await profile.evaluate(() => window.opener === null)).toBe(true);
  await expect(palette).toBeHidden();
});

test('a partial Elsewhere prefix opens with Enter and still completes with Tab', async ({ page, context }) => {
  await context.route('https://github.com/**', route => route.fulfill({ body: 'GitHub' }));
  await page.goto('/');
  const trigger = page.getByRole('button', { name: 'Search', exact: true });
  await trigger.click();
  const palette = page.getByRole('dialog');
  const field = palette.getByRole('combobox');
  await field.fill('two words @g');
  await expect(palette.getByText('Elsewhere', { exact: true })).toBeVisible();
  await expect(palette.getByText('Sections', { exact: true })).toHaveCount(0);
  const [github] = await Promise.all([context.waitForEvent('page'), field.press('Enter')]);
  await expect(github).toHaveURL('https://github.com/search?q=user%3Akaushikreddyxyz%20two%20words');
  await github.close();
  await trigger.click();
  await field.fill('@g');
  await field.press('Tab');
  await expect(palette.getByRole('button', { name: 'Remove @gh' })).toBeVisible();
  await expect(palette.getByText('Elsewhere', { exact: true })).toBeVisible();
  await expect(palette.getByRole('option').filter({ hasText: 'Open my GitHub' })).toBeVisible();
});

test('filtered blank Pattern explains how to start and recovers after typing', async ({ page }) => {
  await page.goto('/search/?mode=pattern&tags=tools');
  const field = page.locator('#sp-input');
  const message = page.locator('#sp-message');
  await field.fill('   ');
  await expect(message).toContainText('Enter a pattern');
  await field.fill('needle');
  await expect(message).toBeHidden();
  await expect(page.locator('#sp-results > li')).toHaveCount(1);
  await field.fill('xyz');
  await expect(message).toHaveText('No results.');
});

test('literal title fallback links once to the page and respects filters and case', async ({ page }) => {
  await page.goto('/search/?mode=pattern&q=atlas');
  const links = page.locator('#sp-results .sp-item-link');
  await expect(links).toHaveCount(1);
  await expect(links).toHaveAttribute('href', '/blog/atlas/');
  await expect(links.locator('mark')).toHaveText('Atlas');
  await page.goto('/search/?mode=pattern&q=atlas&case=1');
  await expect(page.locator('#sp-message')).toHaveText('No results.');
  await page.goto('/search/?mode=pattern&q=Atlas&tags=tools');
  await expect(page.locator('#sp-message')).toHaveText('No results.');
});

test('Back restores edited search and preserves unrelated URL parameters', async ({ page }) => {
  await page.goto('/search/?mode=pattern&q=needle&ref=reading');
  await page.locator('#sp-input').fill('beacon');
  await page.locator('#sp-facet-tag-tools').click();
  await page.getByRole('button', { name: 'Date', exact: true }).click();
  await expect(page.locator('#sp-results .sp-item-link')).toHaveCount(1);
  await page.route('**/notes/field/', route => route.fulfill({ contentType: 'text/html', body: '<p>Note</p>' }));
  await page.locator('#sp-results .sp-item-link').click();
  await page.waitForURL('**/notes/field/');
  await page.goBack();
  await expect(page.locator('#sp-input')).toHaveValue('beacon');
  await expect(page.getByRole('button', { name: 'Remove #tools' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Date', exact: true })).toHaveAttribute('aria-pressed', 'true');
  expect(Object.fromEntries(new URL(page.url()).searchParams)).toEqual({
    mode: 'pattern', q: 'beacon', ref: 'reading', tags: 'tools', sort: 'newest',
  });
});

test('a low cloud score keeps the palette keyword hit and changing the query drops it', async ({ page }) => {
  await page.route('**/api/rerank', route => route.fulfill({ json: { scores: [0] } }));
  await page.goto('/search/?mode=semantic');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const input = dialog.getByRole('combobox');
  await input.fill('beacon');
  await expect(dialog.getByText('No strong semantic matches. Showing keyword matches.')).toBeVisible();
  await expect(dialog.locator('.kbar-title')).toContainText(note.t);
  await input.fill('zzzzzzzzzzz');
  await expect(dialog.getByText('Semantic search is unavailable. No keyword matches.')).toBeVisible();
  await expect(dialog.locator('.kbar-title')).toHaveCount(0);
});

test('a rejected concept retains relevant local suggestions without a literal match', async ({ page }) => {
  const entry = { ...note, o: 'A lantern.', v: Buffer.from([127, 0]).toString('base64') };
  await page.route('**/search/index.json', route => route.fulfill({
    json: { dims: 2, calib: { lo: 0, hi: 1 }, entries: [entry] },
  }));
  await page.context().route('**/search/vocab.json', route => route.fulfill({
    json: { meta: { rows: 2, dims: 2 }, vocab: { beacon: 1 }, unkId: 0 },
  }));
  const weights = Buffer.from([0, 0, 127, 0, 0, 0, 128, 63, 0, 0, 128, 63]);
  await page.context().route('**/search/m2v.bin', route => route.fulfill({ body: weights }));
  await page.route('**/api/rerank', route => route.fulfill({ json: { scores: [0] } }));
  await page.goto('/search/?mode=semantic&q=beacon');
  await expect(page.locator('#sp-message')).toHaveText('Possibly related results.');
  await expect(page.locator('#sp-results .sp-item-link')).toContainText(note.t);
});

test('a related result cannot displace an exact title, even with a stronger score', async ({ page }) => {
  const direct = { ...blog, t: 'Formatting', u: '/blog/formatting/', v: Buffer.from([0, 127]).toString('base64') };
  const related = { ...note, t: 'Page layout', o: 'Margins and columns.', v: Buffer.from([127, 0]).toString('base64') };
  await page.route('**/search/index.json', route => route.fulfill({
    json: { dims: 2, calib: { lo: 0, hi: 1 }, entries: [direct, related] },
  }));
  await page.context().route('**/search/vocab.json', route => route.fulfill({
    json: { meta: { rows: 2, dims: 2 }, vocab: { formatting: 1 }, unkId: 0 },
  }));
  const weights = Buffer.from([0, 0, 127, 0, 0, 0, 128, 63, 0, 0, 128, 63]);
  await page.context().route('**/search/m2v.bin', route => route.fulfill({ body: weights }));
  let score;
  await page.route('**/api/rerank', route => {
    const { docs } = route.request().postDataJSON();
    return route.fulfill({ json: { scores: docs.map(doc => doc.startsWith(related.t) ? score : 0) } });
  });
  for (score of [0.0121, 0.81]) {
    await page.goto('/search/?mode=semantic&q=formatting');
    const rows = page.locator('#sp-results .kbar-title');
    await expect(rows).toHaveText([direct.t, related.t]);
    await expect(page.locator('#sp-results .search-result-score')).toHaveText([score < 0.1 ? '1%' : '81%']);
    if (score < 0.1) await expect(page.locator('#sp-message')).toContainText('keyword matches and possibly related results');
    else await expect(page.locator('#sp-message')).toBeHidden();
    await page.locator('#sp-facet-tag-tools').click();
    await expect(rows).toHaveText([related.t]);
  }
});

test('phone search settles once on timeout and ignores late scores', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 730 });
  const cloud = Promise.withResolvers();
  await page.route('**/api/rerank', async route => {
    const { docs } = route.request().postDataJSON();
    await cloud.promise;
    await route.fulfill({ json: { scores: docs.map(() => 0.9) } });
  });
  await page.goto('/search/?mode=semantic');
  await page.evaluate(() => document.fonts.ready);
  const rows = page.locator('#sp-results > li');
  await expect(rows).toHaveCount(2);
  const initial = await searchControlPositions(page);
  const request = page.waitForRequest('**/api/rerank');
  await page.locator('#sp-input').fill('beacon');
  await request;
  await expect(rows).toHaveCount(0);
  await expect(page.locator('#sp-message')).toContainText('Searching');
  expect(await searchControlPositions(page)).toEqual(initial);
  await expect(page.locator('#sp-message')).toHaveText('Semantic search timed out. Showing keyword matches. Retry');
  await expect(rows).toHaveCount(1);
  expect(await searchControlPositions(page)).toEqual(initial);
  const link = rows.locator('a');
  await link.focus();
  const position = await link.boundingBox();
  cloud.resolve();
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await expect(link).toBeFocused();
  expect(await link.boundingBox()).toEqual(position);
  await expect(page.locator('#sp-message')).toContainText('timed out');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test('an unavailable service explains the keyword fallback and a new query clears it', async ({ page }) => {
  await page.route('**/api/rerank', route => route.fulfill({ status: 503 }));
  await page.goto('/search/?mode=semantic&q=beacon');
  await expect(page.locator('#sp-message')).toHaveText('Semantic search is unavailable. Showing keyword matches.');
  await expect(page.locator('#sp-results .kbar-title')).toHaveText([note.t]);
  await expect(page.locator('#sp-results .search-result-score')).toHaveCount(0);
  await page.locator('#sp-input').fill('zzzzz');
  await expect(page.locator('#sp-message')).toHaveText('Semantic search is unavailable. No keyword matches.');
  await expect(page.locator('#sp-results > li')).toHaveCount(0);
  await page.locator('#sp-input').clear();
  await expect(page.locator('#sp-message')).toBeHidden();
  await expect(page.locator('#sp-results > li')).toHaveCount(2);
});

for (const surface of ['page', 'palette']) {
  test('Retry keeps keyword matches in place and can complete a slower search on the ' + surface, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    const slow = Promise.withResolvers();
    const second = Promise.withResolvers();
    const queries = [];
    await page.route('**/api/rerank', async route => {
      const { q, docs } = route.request().postDataJSON();
      queries.push(q);
      await (queries.length === 1 ? slow : second).promise;
      await route.fulfill({ json: { scores: docs.map(() => 0.88) } });
    });
    await page.goto('/search/?mode=semantic&tags=tools');
    const palette = surface === 'palette';
    if (palette) await page.locator('.nav-search').click();
    const root = palette ? page.getByRole('dialog') : page.locator('#search-page');
    const input = root.locator(palette ? '.kbar-input' : '#sp-input');
    const message = root.locator('.search-message');
    const retry = root.getByRole('button', { name: 'Retry' });
    const title = root.locator('.kbar-title');
    try {
      await input.fill('beacon');
      await expect(retry).toBeVisible();
      await expect(root.locator('.search-result-score')).toHaveCount(0);
      await expect(retry.locator('.text-link')).toHaveCSS('border-bottom-width', '1px');
      await expect(title).toHaveText([note.t]);
      const before = await title.boundingBox();
      await retry.focus();
      await retry.press('Enter');
      await expect(message).toContainText('Retrying semantic search');
      await expect(retry).toHaveCount(0);
      await expect(input).toBeFocused();
      await expect(input).toHaveValue('beacon');
      await expect(title).toHaveText([note.t]);
      expect(await title.boundingBox()).toEqual(before);
      await expect.poll(() => queries).toEqual(['beacon', 'beacon']);
      // The longer manual budget must outlast the initial 1.25 seconds.
      await page.waitForTimeout(1350);
      await expect(message).toContainText('Retrying semantic search');
      second.resolve();
      await expect(message).toBeHidden();
      await expect(title).toHaveText([note.t]);
      await expect(root.locator('.search-result-score')).toHaveText('88%');
      await expect(root.locator('.search-result-score')).toHaveAttribute('title', 'Estimated semantic relevance');
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
      if (!palette) await expect(page.locator('#sp-chips')).toHaveText(/#tools/);
    } finally {
      slow.resolve();
      second.resolve();
    }
  });
}
