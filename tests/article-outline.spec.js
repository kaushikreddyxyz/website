import { expect, test } from '@playwright/test';

test('copyable sections follow article content, independently of outline visibility', async ({ page }) => {
  for (const path of ['/blog/stress-test/', '/agents/']) {
    await page.goto(path);
    const sections = await page.locator('.outline-row a').evaluateAll(links =>
      links.map(link => decodeURIComponent(link.hash.slice(1))));
    expect(sections.length).toBeGreaterThan(0);
    expect(sections).not.toContain('footnote-label');
    expect(await page.locator('.section-link').evaluateAll(els =>
      els.map(el => decodeURIComponent(el.hash.slice(1))))).toEqual(sections);
  }
  for (const path of ['/notes/tools-i-actually-use/', '/research/sae-feature-geometry/']) {
    await page.goto(path);
    await expect(page.locator('.article-outline')).toHaveCount(0);
    await expect(page.locator('h2 > .section-link').first()).toBeAttached();
  }
  for (const path of ['/', '/search/', '/now/', '/blog/']) {
    await page.goto(path);
    await expect(page.locator('.section-link')).toHaveCount(0);
  }
});

test('a heading permalink copies a clean URL and follows the native fragment', async ({ page }) => {
  await page.addInitScript(() => {
    window.copies = [];
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async text => { window.copies.push(text); } },
    });
  });
  const path = '/blog/localizing-factual-recall/';
  await page.goto(path + '?theme=dark');
  const heading = page.locator('#evaluation');
  const link = heading.getByRole('link', { name: 'Jump to Evaluation and copy link' });
  await expect(link).toHaveAttribute('title', 'Copy link');
  await page.evaluate(() => document.fonts.ready);
  await expect(link).toHaveCSS('opacity', '0');
  await heading.hover();
  await expect(link).toHaveCSS('opacity', '1');
  await expect(link).toHaveCSS('text-decoration-line', 'none');
  const end = await heading.evaluate(el => {
    const range = document.createRange();
    range.selectNodeContents(el.firstChild);
    return range.getBoundingClientRect().right;
  });
  expect((await link.boundingBox()).x).toBeGreaterThanOrEqual(end - 1);
  await link.click();
  await expect(page).toHaveURL(/\?theme=dark#evaluation$/);
  await expect.poll(async () => (await heading.boundingBox()).y).toBeCloseTo(10, 0);
  const clean = new URL(path + '#evaluation', page.url()).href;
  expect(await page.evaluate(() => window.copies)).toEqual([clean]);
  await page.goBack();
  await expect(page).toHaveURL(/\?theme=dark$/);
  await page.mouse.move(0, 0);
  await link.focus();
  await expect(link).toHaveCSS('opacity', '1');
  await link.press('Enter');
  await expect(page).toHaveURL(/#evaluation$/);
  expect(await page.evaluate(() => window.copies)).toEqual([clean, clean]);
});

test('the article toolbar and desktop outline start in their final layout', async ({ page }) => {
  await page.setViewportSize({ width: 1350, height: 850 });
  let release;
  const scriptsReady = new Promise(resolve => { release = resolve; });
  await page.route('**/*.js', async route => { await scriptsReady; await route.continue(); });
  await page.goto('/blog/localizing-factual-recall/', { waitUntil: 'commit' });
  const citation = page.locator('[data-copy-bibtex]');
  const layout = () => page.evaluate(() =>
    [...document.querySelectorAll('.post-actions > *, .outline-scroll a')].filter(el => el.offsetWidth)
      .map(el => el.textContent.trim()));
  let before;
  try {
    await expect(citation).toBeVisible();
    await expect(citation).toBeDisabled();
    await expect(page.locator('.outline-row a').first()).toBeVisible();
    before = await layout();
  } finally {
    release();
  }
  await expect(citation).toBeEnabled();
  expect(await layout()).toEqual(before);
});

test('a delayed outline module leaves the first mobile heading in place', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let release;
  const scriptsReady = new Promise(resolve => { release = resolve; });
  await page.route('**/*', async route => {
    if (route.request().resourceType() === 'script') await scriptsReady;
    await route.continue();
  });
  await page.goto('/blog/localizing-factual-recall/', { waitUntil: 'commit' });
  const heading = page.locator('#motivation');
  const outline = page.locator('.article-outline');
  // Measure relative to the article header so fallback font swaps cannot
  // masquerade as an outline shift. WebKit waits for load in fonts.ready.
  const gap = () => heading.evaluate(el => {
    const header = el.closest('article').querySelector('.post-header');
    return el.getBoundingClientRect().top - header.getBoundingClientRect().bottom;
  });
  let initialGap;
  try {
    await expect(heading).toBeVisible();
    // Navigation commits before the stylesheet arrives. Measure the styled page with the module still blocked.
    await expect(outline).toHaveCSS('display', 'none');
    await expect(outline).not.toHaveAttribute('data-ready', '');
    initialGap = await gap();
  } finally {
    release();
  }
  await expect(outline).toHaveAttribute('data-ready', '');
  await expect.poll(gap).toBeCloseTo(initialGap, 0);
});

test('the outline opens and closes with the desktop column at 66rem', async ({ page }) => {
  // Media query rem uses the browser default (16px), independent of the site's root size.
  await page.goto('/blog/localizing-factual-recall/');
  const outline = page.locator('.article-outline');
  await expect(outline).toHaveAttribute('data-ready', '');
  for (const width of [1055, 1056, 1055]) {
    await page.setViewportSize({ width, height: 840 });
    const wide = width === 1056;
    await expect(page.locator('.post')).toHaveCSS('display', wide ? 'grid' : 'block');
    await expect(outline.locator('details')).toHaveJSProperty('open', wide);
  }
});

test('the desktop outline aligns with its first heading and the mobile outline stays out of the prose', async ({ page }) => {
  for (const path of ['/blog/stress-test/', '/blog/lorem-ipsum/']) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(path);
    const outline = page.getByRole('navigation', { name: 'Article outline' });
    const firstLink = outline.locator('.outline-row a').first();
    await expect(outline.locator('.outline-row a[aria-current]')).toHaveCount(0);
    const title = outline.locator('summary');
    await expect(title).toHaveText(await page.locator('.post-header h1').innerText());
    await expect(outline.locator('a[href="#article:title"]')).toHaveCount(0);
    const first = page.locator(await firstLink.getAttribute('href'));
    const offset = async () => {
      const heading = await first.boundingBox();
      const nav = await outline.boundingBox();
      return nav.y - heading.y;
    };
    await expect.poll(() => offset()).toBeCloseTo(0, 0);
    await first.evaluate(el => el.scrollIntoView());
    await expect(firstLink).toHaveAttribute('aria-current', 'location');
    await expect(title).not.toHaveAttribute('aria-current');
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.setViewportSize({ width: 390, height: 812 });
    await expect(outline).toBeHidden();
    await expect(page.locator('.post-content .article-outline')).toHaveCount(0);
    await first.evaluate(el => window.scrollBy(0, Math.ceil(el.getBoundingClientRect().bottom) + 1));
    await expect(outline).toBeVisible();
    await expect.poll(async () => {
      const chrome = await page.locator('.topbar').boundingBox();
      return chrome.y + chrome.height;
    }).toBeLessThanOrEqual(0);
    await expect.poll(async () => (await outline.boundingBox()).y).toBeCloseTo(0, 0);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(outline).toBeHidden();
  }
});

test('outline availability is fixed in the HTML, independent of old reader preferences', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('outline:/research/sae-feature-geometry/', 'true');
    localStorage.setItem('outline:/blog/localizing-factual-recall/', 'false');
  });
  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 812 });
    for (const path of ['/research/sae-feature-geometry/', '/notes/tools-i-actually-use/', '/notes/on-reading-slowly/']) {
      await page.goto(path);
      await expect(page.locator('.article-outline')).toHaveCount(0);
      await expect(page.locator('.post')).not.toHaveCSS('display', 'grid');
      await expect(page.locator('.post-meta')).not.toContainText(/(Show|Hide) outline/);
    }
    await page.goto('/blog/localizing-factual-recall/');
    await expect(page.locator('.article-outline')).toHaveCount(1);
    await expect(page.locator('.post-meta')).not.toContainText(/(Show|Hide) outline/);
  }
});

test('mobile progress moves from the section title to the bottom of the open outline', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/blog/localizing-factual-recall/');
  const nav = page.locator('.article-outline');
  const summary = nav.locator('summary');
  const label = summary.locator('.outline-caption');
  const progress = nav.locator('progress');
  const title = page.locator('.post-header h1');
  await expect(nav.locator('a[href="#article:title"]')).toHaveCount(0);
  const heading = page.locator('#background-transformer-mlp-layers-as-key-value-memories');
  await expect(label).toHaveCSS('font-family', await title.evaluate(el => getComputedStyle(el).fontFamily));
  await expect(label).toHaveCSS('font-weight', await title.evaluate(el => getComputedStyle(el).fontWeight));
  await expect(nav).toBeHidden();
  await expect(progress).toHaveJSProperty('value', 0);

  await heading.evaluate(el => el.scrollIntoView());
  await expect(nav.getByRole('progressbar', { name: 'Article reading progress' })).toBeVisible();
  const value = () => progress.evaluate(el => el.value);
  await expect.poll(value).toBeGreaterThan(0);
  expect(await value()).toBeLessThan(100);
  const headerBox = await summary.boundingBox();
  const lineBox = await progress.boundingBox();
  expect(lineBox.height).toBe(3);
  await expect(progress).toHaveCSS('background-color', 'rgb(231, 231, 231)');
  const trackHeight = await summary.evaluate(el => parseFloat(getComputedStyle(el).borderBottomWidth));
  const trackCenter = headerBox.y + headerBox.height - trackHeight / 2;
  expect(Math.abs(trackCenter - (lineBox.y + lineBox.height / 2))).toBeLessThan(0.1);
  expect((await heading.boundingBox()).y).toBeGreaterThan(headerBox.y + headerBox.height);
  await expect(label).toHaveText('Background: Transformer MLP Layers as Key-Value Memories');
  expect(await label.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
  await expect(label).toHaveCSS('mask-image', /linear-gradient/);
  const readingPosition = await page.evaluate(() => scrollY);
  const percent = await value();
  await summary.click();
  await expect(nav.locator('details')).toHaveAttribute('open', '');
  await expect(label).toHaveText(await title.innerText());
  await expect(nav.locator('[aria-current]')).toHaveText('Background: Transformer MLP Layers as Key-Value Memories');
  expect((await summary.boundingBox()).height).toBeGreaterThan(headerBox.height);
  expect(await label.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await expect(progress).toBeVisible();
  const list = nav.locator('.outline-scroll');
  const listBox = await list.boundingBox();
  const expandedLine = await progress.boundingBox();
  const panel = await nav.locator('details').boundingBox();
  expect(panel.y + panel.height).toBeCloseTo(expandedLine.y, 1);
  expect(listBox.x).toBeCloseTo(expandedLine.x, 1);
  expect(listBox.width).toBeCloseTo(expandedLine.width, 1);
  expect(expandedLine.y).toBeCloseTo(listBox.y + listBox.height, 1);
  expect(expandedLine.height).toBe(lineBox.height);
  await expect(list).toHaveCSS('box-shadow', 'none');
  await expect(summary).toHaveCSS('border-bottom', '1px solid rgb(231, 231, 231)');
  expect(await value()).toBeCloseTo(percent, 3);
  expect(await page.evaluate(() => scrollY)).toBe(readingPosition);
  await summary.click();
  await expect(label).toHaveText('Background: Transformer MLP Layers as Key-Value Memories');
  await expect.poll(() => progress.boundingBox()).toEqual(lineBox);
  expect(await value()).toBeCloseTo(percent, 3);
  expect(await page.evaluate(() => scrollY)).toBe(readingPosition);
  await summary.click();
  await nav.locator('a[href="#causal-tracing"]').click();
  await expect(label).toHaveText('Causal Tracing');
  await page.locator('#evaluation').evaluate(el => el.scrollIntoView());
  await expect(label).toHaveText('Evaluation');
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(progress).toHaveJSProperty('value', 100);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(progress).toHaveJSProperty('value', 0);
});

test('a long H5 opens its full outline path and wraps within its highlight', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 812 });
  const slug = 'how-sample-size-changes-the-weight-of-the-prior-in-the-posterior-mean';
  await page.goto('/blog/stress-test/#' + slug);
  const nav = page.getByRole('navigation', { name: 'Article outline' });
  await nav.locator('summary').click();
  const active = nav.locator('[aria-current="location"]');
  await expect(active).toHaveAttribute('href', '#' + slug);
  await expect(nav.getByRole('button', { expanded: true })).toHaveCount(3);
  await page.evaluate(() => document.fonts.ready);
  const label = active.locator('.outline-label');
  const bodyStyle = await page.locator('.post-content > p').first().evaluate(el => {
    const { fontFamily, fontWeight, transform } = getComputedStyle(el);
    return { fontFamily, fontWeight, transform };
  });
  await expect(label).toHaveCSS('font-family', bodyStyle.fontFamily);
  await expect(label).toHaveCSS('font-weight', bodyStyle.fontWeight);
  await expect(label).toHaveCSS('transform', bodyStyle.transform);
  const box = await label.evaluate(el => {
    const row = el.closest('.outline-row').getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(el);
    const text = range.getBoundingClientRect();
    return {
      lines: range.getClientRects().length,
      fits: text.left >= row.left && text.right <= row.right,
      centerOffset: (text.top + text.bottom - row.top - row.bottom) / 2,
    };
  });
  expect(box.lines).toBeGreaterThan(1);
  expect(box.fits).toBe(true);
  expect(Math.abs(box.centerOffset)).toBeLessThan(2);
});

test('a deep link opens its branch and a reader can explore another branch', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/blog/localizing-factual-recall/#the-key-value-interpretation');
  const outline = page.getByRole('navigation', { name: 'Article outline' });
  const current = outline.locator('[aria-current="location"]');
  await expect(current).toHaveText('The key-value interpretation');
  const questions = outline.getByRole('button', { name: 'Subsections of Open Questions' });
  await expect(questions).toHaveAttribute('aria-expanded', 'false');
  await expect(questions.locator('svg')).toHaveCSS('rotate', 'none');
  await questions.focus();
  await questions.press('Space');
  await expect(questions).toHaveAttribute('aria-expanded', 'true');
  await expect(questions.locator('svg')).toHaveCSS('rotate', '90deg');
  await expect(current).toHaveText('The key-value interpretation');
  const child = outline.getByRole('link', { name: 'Can we move beyond rank-one edits?' });
  await child.click();
  await expect(current).toHaveText('Can we move beyond rank-one edits?');
  await page.goBack();
  await expect(current).toHaveText('The key-value interpretation');
});

test('reopening the phone outline centers the current row without moving the article', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 812 });
  await page.goto('/blog/stress-test/#tables-3');
  const nav = page.locator('.article-outline');
  const active = nav.locator('[aria-current="location"]');
  await expect(active).toHaveAttribute('href', '#tables-3');
  const articleY = await page.evaluate(() => scrollY);
  for (let i = 0; i < 2; i++) {
    await nav.locator('summary').click();
    await expect(active).toBeVisible();
    await expect.poll(() => active.evaluate(el => {
      const list = el.closest('.outline-scroll');
      const row = el.getBoundingClientRect();
      const center = list.getBoundingClientRect().top + list.clientHeight / 2;
      return Math.abs(row.top + row.height / 2 - center);
    })).toBeLessThan(1);
    expect(await page.evaluate(() => scrollY)).toBeCloseTo(articleY, 0);
    const progress = nav.locator('progress');
    const before = await progress.boundingBox();
    const value = await progress.evaluate(el => el.value);
    await nav.locator('.outline-scroll').evaluate(list => { list.scrollTop = 0; });
    expect(await progress.boundingBox()).toEqual(before);
    expect(await progress.evaluate(el => el.value)).toBe(value);
    await nav.locator('summary').click();
  }
});

test('the phone outline opens at the current heading on the stress-test page', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 812 });
  await page.goto('/blog/stress-test/#odd-sizes');
  const nav = page.getByRole('navigation', { name: 'Article outline' });
  const current = nav.locator('[aria-current="location"]');
  const headings = await page.locator('.post-content :is(h2,h3,h4,h5,h6)[id]').evaluateAll(nodes =>
    nodes.filter(node => !node.closest('[data-footnotes], .sidenote')).map(node => node.id)
  );
  const targets = await nav.locator('.outline-row a').evaluateAll(links =>
    links.map(link => decodeURIComponent(link.hash.slice(1)))
  );
  expect(targets).toEqual(headings);
  expect(new Set(targets).size).toBe(targets.length);
  await expect(current).toHaveText('Odd Sizes');
  await nav.locator('summary').click();
  await expect.poll(() => current.evaluate(link => {
    const row = link.getBoundingClientRect();
    const list = link.closest('.outline-scroll').getBoundingClientRect();
    return row.top >= list.top - 1 && row.bottom <= list.bottom + 1;
  })).toBe(true);
  await nav.getByRole('link', { name: 'Images and Figures' }).click();
  await expect(page).toHaveURL(/#images-and-figures$/);
  await expect(nav.locator('details')).not.toHaveAttribute('open');
});

test('the collapsed bar opens in place across its width and section links navigate', async ({ page }) => {
  for (const width of [320, 390, 768, 1024]) {
    await page.setViewportSize({ width, height: 812 });
    await page.goto('/blog/localizing-factual-recall/#evaluation');
    const nav = page.getByRole('navigation', { name: 'Article outline' });
    const summary = nav.locator('summary');
    const panel = nav.locator('details');
    await page.evaluate(() => document.fonts.ready);
    await expect(summary).toHaveText('Evaluation');
    await expect(summary.locator('svg')).toHaveCSS('rotate', 'none');
    await expect(nav.locator('a[href="#article:title"]')).toHaveCount(0);
    const initialScroll = await page.evaluate(() => window.scrollY);
    const box = await summary.boundingBox();
    for (const x of [8, box.width / 2, box.width - 18]) {
      await summary.click({ position: { x, y: box.height / 2 } });
      await expect(panel).toHaveJSProperty('open', true);
      await expect(summary.locator('svg')).toHaveCSS('rotate', '90deg');
      await expect(summary).toHaveText(await page.locator('.post-header h1').innerText());
      await expect(nav.locator('[aria-current]')).toHaveText('Evaluation');
      await expect(page).toHaveURL(/#evaluation$/);
      expect(await page.evaluate(() => window.scrollY)).toBeCloseTo(initialScroll, 0);
      await summary.click();
      await expect(summary).toHaveText('Evaluation');
    }
    await summary.press('Enter');
    await nav.getByRole('link', { name: 'Causal Tracing', exact: true }).click();
    await expect(page).toHaveURL(/#causal-tracing$/);
    await expect(panel).toHaveJSProperty('open', false);
    await expect(summary).toHaveText('Causal Tracing');
    await expect(page.locator('#causal-tracing')).toBeInViewport();
    await summary.press('Space');
    await expect(nav.locator('[aria-current]')).toHaveText('Causal Tracing');
    await summary.press('Escape');
    await expect(panel).toHaveJSProperty('open', false);
  }
});

test('the desktop title expands and collapses the outline in place', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 850 });
  await page.goto('/blog/localizing-factual-recall/#evaluation');
  const nav = page.getByRole('navigation', { name: 'Article outline' });
  const panel = nav.locator('details');
  await page.evaluate(() => document.fonts.ready);
  const initialScroll = await page.evaluate(() => window.scrollY);
  await nav.locator('.outline-caption').click();
  await expect(panel).toHaveJSProperty('open', false);
  await expect(nav.locator('summary svg')).toHaveCSS('rotate', 'none');
  await nav.locator('.outline-caption').click();
  await expect(panel).toHaveJSProperty('open', true);
  await expect(nav.locator('summary svg')).toHaveCSS('rotate', '90deg');
  await expect(page).toHaveURL(/#evaluation$/);
  expect(await page.evaluate(() => window.scrollY)).toBeCloseTo(initialScroll, 0);
  await expect(nav.locator('a[href="#article:title"]')).toHaveCount(0);
  await expect(nav.locator('[aria-current]')).toHaveText('Evaluation');
});
