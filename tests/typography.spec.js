import { expect, test } from '@playwright/test';
import sharp from 'sharp';

test('menu and article titles use the registered Suisse Works Book face', async ({ page }) => {
  for (const [path, selector] of [
    ['/blog/', '.blog-entry h2'],
    ['/blog/localizing-factual-recall/', '.outline-caption'],
  ]) {
    await page.goto(path);
    for (const title of [page.locator('h1').first(), page.locator(selector).first()]) {
      await expect(title).toHaveCSS('font-family', /^"?Suisse Works"?,/);
      await expect(title).toHaveCSS('font-weight', '450');
    }
    const weights = await page.evaluate(async () =>
      (await document.fonts.load('450 16px "Suisse Works"', 'Book')).map(face => face.weight)
    );
    expect(weights).toContain('450');
  }
});

test('reading text inherits through tables, quotes and disclosures while metadata stays muted', async ({ page }) => {
  const reading = 'rgb(69, 69, 69)';
  const dark = 'rgb(53, 53, 53)';
  const muted = 'rgb(101, 101, 101)';
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/blog/stress-test/');
  for (const selector of ['.post-content > p', 'td .reading-text', 'blockquote p', '.paper-authors > span']) {
    await expect(page.locator(selector).first()).toHaveCSS('color', reading);
  }
  for (const selector of ['figcaption', '.paper-affiliations li', '.footnote-body p']) {
    await expect(page.locator(selector).first()).toHaveCSS('color', muted);
  }
  await expect(page.locator('th').first()).toHaveCSS('border-bottom-color', 'rgb(231, 231, 231)');
  await expect(page.locator('.post-content video').first()).toHaveCSS('background-color', dark);
  const tint = await page.locator('blockquote').first().evaluate(el => getComputedStyle(el).backgroundColor);
  await expect(page.locator('.post-content p code').first()).toHaveCSS('background-color', tint);

  await page.goto('/agents/');
  const prose = page.locator('.post-content');
  for (const name of ['Search options', 'Set up a client']) {
    await prose.locator('summary').filter({ hasText: name }).click();
  }
  for (const selector of ['details li', 'details p']) {
    const nested = prose.locator(selector).first();
    await expect(nested).toBeVisible();
    await expect(nested).toHaveCSS('color', reading);
  }
  await expect(prose.locator('details strong').first()).toHaveCSS('color', dark);
  await expect(prose.locator('h2').first()).toHaveCSS('color', dark);
  await page.goto('/embed/blog/stress-test/');
  await expect(page.locator('.meta')).toHaveCSS('color', muted);
});

test('search distinguishes placeholder, query and focus in both layouts', async ({ page }) => {
  await page.goto('/search/?mode=pattern');
  const input = page.locator('.sp-input');
  const row = page.locator('.sp-inputrow');
  await input.blur();
  await expect(row).toHaveCSS('border-color', 'rgb(231, 231, 231)');
  await input.focus();
  await expect(row).toHaveCSS('border-color', 'rgb(42, 122, 87)');
  for (const field of [input, page.locator('.kbar-input')]) {
    if (field !== input) await page.locator('.nav-search').click();
    await field.fill('');
    expect(await field.evaluate(el => getComputedStyle(el, '::placeholder').color)).toBe('rgb(101, 101, 101)');
    await field.fill('transformer');
    await expect(field).toHaveCSS('color', 'rgb(53, 53, 53)');
  }
});

test('regular Fragment text shares the reading weight and stretch across articles and controls', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/blog/stress-test/');
  const prose = page.locator('.post-content > p').first();
  await expect(prose).toHaveCSS('font-weight', '375');
  const family = await prose.evaluate(el => getComputedStyle(el).fontFamily);
  const transform = await prose.evaluate(el => getComputedStyle(el).transform);
  expect(transform).not.toBe('none');
  for (const selector of ['td .reading-text', '.footnote-body > p', '.outline-label']) {
    const text = page.locator(selector).first();
    await expect(text).toHaveCSS('font-family', family);
    await expect(text).toHaveCSS('font-weight', '375');
    await expect(text).toHaveCSS('transform', transform);
  }

  await page.getByRole('button', { name: 'Search', exact: true }).click();
  // Compact controls use the UI metrics of the same Fragment Sans font.
  const uiFamily = await page.locator('.topbar').evaluate(el => getComputedStyle(el).fontFamily);
  expect(uiFamily).toMatch(/^"?PP Fragment Sans"?,/);
  await expect(page.locator('body')).toHaveCSS('font-family', family);
  expect(family).toMatch(/PP Fragment Sans Prose/);
  const dialog = page.getByRole('dialog');
  for (const selector of ['.kbar-input', '.kbar-mode-group .ui-text', '.kbar-full-search .ui-text']) {
    const text = dialog.locator(selector).first();
    await expect(text).toHaveCSS('font-family', uiFamily);
    await expect(text).toHaveCSS('font-weight', '375');
    await expect(text).toHaveCSS('scale', '1 1.07');
  }
  await expect(dialog.locator('.kbar-mode-group button').first()).toHaveCSS('scale', 'none');
});

test('a new section gets reading text and inline links without component styles', async ({ page }) => {
  await page.goto('/');
  const example = page.getByRole('link', { name: 'AISA', exact: true });
  const reading = await example.evaluate(el => getComputedStyle(el).fontFamily);
  const fill = await example.evaluate(el => getComputedStyle(el).backgroundImage);
  await page.locator('main').evaluate(main => main.insertAdjacentHTML('afterbegin', `
    <section>
      <p>New text [/ <a href="#one">an ordinary link with a long label</a>] and <code>code</code>.</p>
      <a class="menu-choice" href="#two">Menu</a>
      <a href="#three"><svg width="18" height="18" aria-label="Icon"></svg></a>
    </section>`));
  const section = page.locator('main > section').first();
  const link = section.locator('p a');
  await expect(section).toHaveCSS('font-family', reading);
  await expect(link).toHaveCSS('font-family', reading);
  await expect(link).toHaveCSS('border-bottom', '1px solid rgb(42, 122, 87)');
  await expect(link).toHaveCSS('mask-image', 'none');
  await expect(link).toHaveCSS('background-image', fill);
  await expect(link).toHaveCSS('background-size', '100% 0px');
  await link.hover();
  await expect(link).toHaveCSS('background-size', '100% 100%');
  for (const other of [section.locator('.menu-choice'), section.locator('a:has(svg)')]) {
    await other.hover();
    await expect(other).toHaveCSS('background-image', 'none');
    await expect(other).toHaveCSS('border-bottom-width', '0px');
  }
  await expect(section.locator('.menu-choice')).toHaveCSS('text-decoration-line', 'none');
});

test('permalink icons and note references leave heading typography alone', async ({ page }) => {
  await page.goto('/blog/stress-test/');
  const heading = page.locator('.post-content h2').first();
  const metrics = () => heading.evaluate(el => {
    const { fontFamily, lineHeight } = getComputedStyle(el);
    return { fontFamily, lineHeight };
  });
  const plain = await metrics();
  await heading.evaluate(el => el.insertAdjacentHTML('beforeend', `
    <a class="icon-link" href="#section" aria-label="Permalink"><svg></svg></a>
    <sup><a data-footnote-ref href="#note">1</a></sup>`));
  expect(await metrics()).toEqual(plain);
});

test('one reading font choice reaches new content, nested notes and credits but leaves controls alone', async ({ page }) => {
  await page.goto('/blog/stress-test/');
  await page.locator('main').evaluate(main => main.insertAdjacentHTML('beforeend',
    '<section><p>Ordinary <a href="#one">prose</a></p></section>'));
  // The id moves to the visible copy when there is room for sidenotes.
  const nested = page.locator('#user-content-fn-icl p');
  await expect(nested.locator('.prose-text > .prose-words')).toHaveCount(1);
  for (const [name, token] of [['PP Fragment Glare', '--glare-prose'], ['Suisse Works', '--serif']]) {
    await page.evaluate(async ([face, variable]) => {
      document.documentElement.style.setProperty('--prose-font', 'var(' + variable + ')');
      document.documentElement.dataset.proseFace = face;
      await document.fonts.ready;
    }, [name, token]);
    const family = await page.locator('body').evaluate(el => getComputedStyle(el).fontFamily);
    expect(family).toContain(name);
    for (const text of [page.locator('main > section a'), nested, page.locator('.paper-authors')]) {
      await expect(text).toHaveCSS('font-family', family);
    }
    await expect(page.locator('.nav-search')).toHaveCSS('font-family', /^"?PP Fragment Sans"?,/);
  }
});

test('author and affiliation selections use the same proportions as endnotes', async ({ page }) => {
  await page.setViewportSize({ width: 760, height: 840 }); // Show endnotes instead of the margin rail.
  await page.goto('/blog/stress-test/');
  const [note, ...credits] = await page.evaluate(async () => {
    await document.fonts.ready;
    return ['#user-content-fn-icl .footnote-body p', '.paper-authors > span', '.paper-affiliations li'].map(selector => {
      const el = document.querySelector(selector);
      const range = document.createRange();
      range.selectNodeContents(document.createTreeWalker(el, NodeFilter.SHOW_TEXT).nextNode());
      const style = getComputedStyle(el);
      return { face: style.fontFamily, height: range.getClientRects()[0].height / parseFloat(style.fontSize) };
    });
  });
  for (const credit of credits) {
    expect(credit.face).toBe(note.face);
    expect(Math.abs(credit.height - note.height)).toBeLessThan(0.1);
  }
});

test('selection masks preserve accents, descenders and underlines without web fonts', async ({ page }) => {
  await page.route('**/fonts/**', route => route.abort());
  await page.goto('/');
  const paragraph = page.locator('.home-bio p:has(.prose-text)').first();
  await paragraph.evaluate(el => {
    el.style.fontSize = '40px';
    el.innerHTML = '<span class="prose-text"><span class="prose-words">ÁÉÅÂÇ/ gypj </span><a href="/">/ AISA ÄĆÏÉ</a></span>';
  });
  await page.evaluate(() => document.fonts.ready);
  const capture = async () => sharp(await paragraph.screenshot()).greyscale().raw().toBuffer();
  const masked = await capture();
  await page.addStyleTag({ content: '.home-bio p, .home-bio p * { mask-image: none !important; }' });
  const original = await capture();
  // Compare dark ink that turns completely white, allowing for antialiasing.
  const lost = original.filter((pixel, i) => pixel < 120 && masked[i] > 247);
  expect(lost.length).toBeLessThan(original.filter(pixel => pixel < 120).length * 0.005);
});

test('narrow phones keep the search icon and its tap target while hiding the label', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  const search = page.getByRole('button', { name: 'Search', exact: true });
  const label = search.locator('.ui-text');
  await expect(label).toBeHidden();
  await expect(search).toHaveAttribute('title', /⌘K|Ctrl\+K/);
  await expect(search.locator('svg')).toBeVisible();
  const target = await search.boundingBox();
  expect(target.width).toBeGreaterThanOrEqual(44);
  expect(target.height).toBeGreaterThanOrEqual(44);
  await expect(page.locator('.site-footer')).not.toContainText('©');
  for (const [selector, color] of [
    ['.topbar a, .nav-search', 'rgb(255, 255, 255)'],
    ['.site-footer a', 'rgb(101, 101, 101)'],
  ]) {
    for (const link of await page.locator(selector).all()) {
      await expect(link).toHaveCSS('color', color);
      const { x, width } = await link.boundingBox();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x + width).toBeLessThanOrEqual(320);
    }
  }
  await search.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 469, height: 700 });
  await expect(label).toBeHidden();
  await page.setViewportSize({ width: 470, height: 700 });
  await expect(label).toBeVisible();
  await expect(label).toHaveText('Search');
});

test('regular monospace code and wide formulas scroll inside the article', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/blog/stress-test/');
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('pre code').first()).toHaveCSS('font-weight', '400');
  for (const selector of ['pre', '.katex-display > .katex']) {
    const scroll = await page.locator('.post-content ' + selector).first().evaluate(el => {
      el.scrollLeft = 10;
      return el.scrollLeft;
    });
    expect(scroll).toBeGreaterThan(0);
  }
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
});

test('wide tables stay on the page without JavaScript', async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 320, height: 640 } });
  try {
    await page.goto('/blog/stress-test/');
    await expect(page.locator('.table-scroll table').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  } finally {
    await page.close();
  }
});

test('header and footer stay balanced across label and footer breakpoints', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  const desktopSize = await page.locator('.topbar').evaluate(el => getComputedStyle(el).fontSize);
  for (const width of [130, 174, 220, 244, 250, 275, 283, 284, 285, 294, 295, 320, 350, 375, 388, 389, 390, 420, 421, 423, 469, 470, 479, 480, 640, 641, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    const [name, nav, search, icon, label, guide, icons, guideLabel, toggle] = await page.evaluate(() =>
      ['.site-name', '.nav-links', '.nav-search', '.nav-search svg', '.nav-search .ui-text',
        '.site-footer p', '.site-footer .icon-row', '.site-footer p .ui-text', '.nav-toggle'].map(selector => {
        const { x, y, width, height } = document.querySelector(selector).getBoundingClientRect();
        return { x, right: x + width, cx: x + width / 2, cy: y + height / 2, height };
      }));
    const collapsed = width < 284;
    expect(toggle.height).toBe(collapsed ? 44 : 0);
    expect(nav.height === 0).toBe(collapsed);
    const sizes = await page.locator('.topbar, .topbar a, .nav-search, .site-footer').evaluateAll(items =>
      items.map(el => getComputedStyle(el).fontSize));
    expect(new Set(sizes)).toEqual(new Set([desktopSize]));
    const fontSize = parseFloat(sizes[0]);
    const guideSize = await page.locator('.site-footer p a').evaluate(el => parseFloat(getComputedStyle(el).fontSize));
    expect(guideSize).toBeCloseTo(fontSize / 1.125);
    expect(guideLabel.height).toBeGreaterThanOrEqual(guideSize);
    expect(guideLabel.height).toBeLessThan(1.4 * guideSize);
    expect(guideLabel.x).toBeGreaterThanOrEqual(0);
    expect(guideLabel.right).toBeLessThanOrEqual(width);
    if (width >= 480) expect(guide.height).toBe(44);
    expect((collapsed ? toggle : nav).x - name.right).toBeGreaterThanOrEqual(2 * fontSize - 0.1);
    if (!collapsed) expect(Math.abs(icon.right - icon.x - 1.2 * fontSize)).toBeLessThan(0.1);
    await expect(page.locator('.name-short')).toBeVisible({ visible: width < 389 });
    await expect(page.locator('.name-full')).toBeVisible({ visible: width >= 389 });
    await expect(page.locator('.nav-search .ui-text')).toBeVisible({ visible: width >= 470 });
    const action = collapsed ? toggle : search;
    expect(action.right).toBeLessThanOrEqual(width + 0.5);
    expect(Math.abs(name.cy - action.cy)).toBeLessThan(1);
    if (width >= 470) expect(Math.abs(icon.cy - label.cy)).toBeLessThan(2);
    if (width < 480) {
      expect(Math.abs(icons.cx - width / 2)).toBeLessThan(1);
      expect(Math.abs(guide.cx - icons.cx)).toBeLessThan(1);
    } else {
      expect(Math.abs(name.x - guide.x)).toBeLessThan(1);
      expect(Math.abs(icons.cy - guide.cy)).toBeLessThan(1);
    }
    expect(icons.right).toBeLessThanOrEqual(width);
  }

  // At the first horizontal layout a classic scrollbar can still take 20px.
  await page.setViewportSize({ width: 480, height: 800 });
  await page.addStyleTag({ content: '.site-footer { width: 460px }' });
  const guide = await page.locator('.site-footer p a').boundingBox();
  const firstIcon = await page.locator('.site-footer .icon-link').first().boundingBox();
  expect(firstIcon.y).toBeCloseTo(guide.y, 1);
  expect(firstIcon.x).toBeGreaterThanOrEqual(guide.x + guide.width);
});

test('the hamburger keeps the current section, dismisses, and hands focus back after search', async ({ page, browserName }) => {
  await page.setViewportSize({ width: 234, height: 580 });
  await page.goto('/blog/localizing-factual-recall/');
  const toggle = page.getByRole('button', { name: 'Site menu' });
  const nav = page.getByRole('navigation', { name: 'Site', exact: true });
  await expect(nav).toBeHidden();
  await toggle.press('Enter');
  await expect(nav.getByRole('link')).toHaveText(['Notes', 'Blog', 'Research']);
  await expect(nav.locator('[aria-current="location"] .ui-text')).toHaveCSS('text-decoration-line', 'underline');
  // Default macOS WebKit uses Option-Tab to include links in the tab order.
  await page.keyboard.press(browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab');
  await expect(nav.getByRole('link', { name: 'Notes' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(nav).toBeHidden();
  await expect(toggle).toBeFocused();
  await toggle.click();
  await page.mouse.click(5, 300);
  await expect(nav).toBeHidden();
  await toggle.click();
  await nav.getByRole('button', { name: 'Search' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(nav).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(toggle).toBeFocused();
  await toggle.click();
  await page.setViewportSize({ width: 768, height: 580 });
  await expect(page.locator('.nav-links:popover-open')).toHaveCount(0);
  await expect(nav.getByRole('link', { name: 'Notes' })).toBeVisible();
  await page.setViewportSize({ width: 234, height: 580 });
  await expect(nav).toBeHidden();
});

test('the small-screen section links work without JavaScript', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 174, height: 180 }, hasTouch: true, javaScriptEnabled: false });
  try {
    await page.goto('/');
    await page.getByRole('button', { name: 'Site menu' }).tap();
    await page.locator('.nav-links').getByRole('link', { name: 'Research' }).tap();
    await expect(page).toHaveURL(/\/research\/?$/);
  } finally {
    await page.close();
  }
});

test('footer marks scale with the lens and keep the header’s outer padding', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  let ratios;
  for (const width of [1024, 480, 479, 390, 320, 308, 307, 275, 250, 220]) {
    await page.setViewportSize({ width, height: 800 });
    const { bar, lens, search, footer, divider, guide, marks } = await page.evaluate(() => {
      const rect = el => el.getBoundingClientRect().toJSON();
      const footer = document.querySelector('.site-footer');
      return {
        bar: rect(document.querySelector('.topbar')),
        lens: rect(document.querySelector('.nav-toggle').offsetWidth
          ? document.querySelector('.nav-toggle svg') : document.querySelector('.nav-search svg')),
        search: rect(document.querySelector('.nav-search')),
        footer: rect(footer),
        divider: footer.clientTop,
        guide: rect(document.querySelector('.site-footer p a')),
        marks: [...document.querySelectorAll('.site-footer .icon-link')].map(link => ({
          target: rect(link), svg: rect(link.querySelector('svg')),
        })),
      };
    });
    ratios ??= marks.map(({ svg }) => svg.width / lens.width);
    for (const [i, { target, svg }] of marks.entries()) {
      expect(svg.width / lens.width).toBeCloseTo(ratios[i], 2);
      expect(svg.height).toBeCloseTo(svg.width, 1);
      expect(target.width).toBeGreaterThanOrEqual(width < 480 ? 24 : 44);
      expect(target.height).toBe(guide.height);
      expect(target.left).toBeGreaterThanOrEqual(0);
      expect(target.right).toBeLessThanOrEqual(bar.right);
    }
    const center = box => box.top + box.height / 2;
    expect(center(guide) - footer.top - divider).toBeCloseTo(bar.height / 2, 1);
    expect(footer.bottom - center(marks.at(-1).svg)).toBeCloseTo(bar.height / 2, 1);
    expect(footer.height - divider).toBeCloseTo(width >= 480 ? bar.height : bar.height + guide.height, 1);
    if (width >= 480) expect(marks.at(-1).svg.right).toBeCloseTo(search.right, 1);
  }
});

function rowCounts(items) {
  return items.evaluateAll(elements => {
    const rows = new Map();
    for (const el of elements) {
      const y = Math.round(el.getBoundingClientRect().top);
      rows.set(y, (rows.get(y) ?? 0) + 1);
    }
    return [...rows.values()];
  });
}

test('sort options stack together on indexes and in pairs on full search', async ({ page }) => {
  const options = page.locator('.sort-controls button');
  for (const path of ['/blog/', '/notes/', '/research/', '/tags/demo/', '/search/?mode=pattern&q=MLP']) {
    await page.goto(path);
    await expect(options.first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const layouts = path.startsWith('/search/')
      ? [[390, [4]], [320, [2, 2]], [270, [2, 2]], [200, [2, 2]], [160, [1, 1, 1, 1]]]
      : [[320, [3]], [220, [3]], [200, [1, 1, 1]], [160, [1, 1, 1]]];
    for (const [width, expected] of layouts) {
      await page.setViewportSize({ width, height: 800 });
      expect(await rowCounts(options), `${path} at ${width}px`).toEqual(expected);
    }
  }
});

for (const hasTouch of [false, true]) {
  test.describe(hasTouch ? 'touch' : 'mouse', () => {
    test.use({ hasTouch });
    test('footer icons balance across rows when space runs out', async ({ page }) => {
      await page.goto('/');
      const icons = page.locator('.site-footer .icon-link');
      const layouts = hasTouch
        ? [[308, [7]], [307, [4, 3]], [160, [3, 2, 2]]]
        : [[220, [7]], [200, [4, 3]], [120, [3, 2, 2]]];
      for (const [width, expected] of layouts) {
        await page.setViewportSize({ width, height: 800 });
        expect(await rowCounts(icons), `footer at ${width}px`).toEqual(expected);
      }
    });

    test('wrapped tags and footer follow the reading and export row spacing', async ({ page }) => {
      await page.setViewportSize({ width: 234, height: 840 });
      await page.goto('/blog/localizing-factual-recall/');
      await page.evaluate(() => document.fonts.ready);
      const { spacing, tags, footer, targets } = await page.evaluate(() => {
        const center = el => {
          const { y, height } = el.getBoundingClientRect();
          return y + height / 2;
        };
        const centers = selector => [...document.querySelectorAll(selector)].map(center);
        return {
          spacing: center(document.querySelector('.post-actions .export-action')) - center(document.querySelector('.meta-words')),
          tags: centers('.post-header .tags .ui-text'),
          footer: centers('.site-footer p .ui-text, .site-footer .icon-link svg'),
          targets: [...document.querySelectorAll('.post-header .tags a, .site-footer a')].map(el => el.getBoundingClientRect()),
        };
      });
      expect(spacing).toBeCloseTo(hasTouch ? 44 : 33, 0);
      expect(tags.at(-1) - tags[0]).toBeCloseTo(spacing, 0);
      expect(footer[1] - footer[0]).toBeCloseTo(spacing, 0);
      expect(footer.at(-1) - footer[1]).toBeCloseTo(hasTouch ? spacing : 0, 0);
      for (const target of targets) {
        expect(Math.min(target.width, target.height)).toBeGreaterThanOrEqual(hasTouch ? 44 : 24);
      }
    });
  });
}

test('only the current section is underlined, including on article pages', async ({ page }) => {
  await page.goto('/blog/');
  const blog = page.locator('.nav-links a[href="/blog"] .ui-text');
  const research = page.locator('.nav-links a[href="/research"] .ui-text');
  await research.hover();
  await expect(research).toHaveCSS('color', 'rgb(255, 255, 255)');
  await expect(blog).toHaveCSS('text-decoration-line', 'underline');
  await expect(research).toHaveCSS('text-decoration-line', 'none');
  await research.click();
  await blog.hover();
  await expect(research).toHaveCSS('text-decoration-line', 'underline');
  await expect(blog).toHaveCSS('text-decoration-line', 'none');
  await page.goto('/blog/localizing-factual-recall/');
  await expect(blog).toHaveCSS('text-decoration-line', 'underline');
  await page.locator('.nav-search').hover();
  await expect(page.locator('.nav-search .ui-text')).toHaveCSS('text-decoration-line', 'none');
});

async function expectPlainMenu(control, label = control) {
  const color = await label.evaluate(el => getComputedStyle(el).color);
  await control.hover();
  await expect(control).toHaveClass(/\bmenu-choice\b/);
  await expect(label).toHaveCSS('color', color);
  await expect(label).toHaveCSS('text-decoration-line', 'none');
  await expect(label).toHaveCSS('border-bottom-style', 'none');
  await expect(label).toHaveCSS('background-image', 'none');
  await expect(control).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
}

async function expectMenuAction(control) {
  const color = 'rgb(101, 101, 101)';
  await expect(control).toHaveClass(/\bmenu-action\b/);
  const words = control.locator(':scope > :is(.menu-label, .ui-text)');
  const label = await words.count() ? words : control;
  for (const hover of [false, true]) {
    if (hover) await control.hover();
    await expect(label).toHaveCSS('color', color);
    await expect(label).toHaveCSS('text-decoration-line', 'underline');
    await expect(label).toHaveCSS('text-decoration-color', color);
    await expect(label).toHaveCSS('text-decoration-thickness', '1.5px');
    await expect(control).toHaveCSS('background-image', 'none');
    await expect(control).toHaveCSS('border-bottom-style', 'none');
  }
}

test('inline icons scale with the label and leave standalone SVGs alone', async ({ page }) => {
  await page.goto('/blog/stress-test/');
  await page.locator('main').evaluate(main => main.insertAdjacentHTML('beforeend', `
    <span class="with-icon"><span>Preview</span> <svg width="30" height="30"></svg></span>
    <svg class="figure-example" width="90" height="40"></svg>`));
  await expect(page.locator('.figure-example')).toHaveCSS('width', '90px');
  for (const pair of [page.locator('main > .with-icon'), page.locator('.export-action').first()]) {
    for (const [size, family] of [[14, 'var(--sans)'], [22, 'var(--serif)'], [28, 'monospace']]) {
      const metrics = await pair.evaluate((el, [size, family]) => {
        Object.assign(el.style, { fontSize: size + 'px', fontFamily: family });
        const label = el.querySelector('span').getBoundingClientRect();
        const icon = el.querySelector('svg').getBoundingClientRect();
        return { width: icon.width, gap: icon.left - label.right,
          offset: (icon.top + icon.bottom - label.top - label.bottom) / 2 };
      }, [size, family]);
      expect(metrics.width).toBeCloseTo(0.86 * size, 1);
      expect(metrics.gap).toBeCloseTo(0.24 * size, 1);
      expect(Math.abs(metrics.offset)).toBeLessThan(0.1);
    }
  }
});

test('a trailing copy icon stays beside a wrapped address', async ({ page }) => {
  await page.setViewportSize({ width: 280, height: 760 });
  for (const path of ['/agents/', '/']) {
    await page.goto(path);
    const icon = page.locator('p .copy-inline svg').first();
    await expect(icon).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const fits = await icon.evaluate(svg => {
      const address = svg.closest('[data-copy]').previousElementSibling;
      const last = [...address.getClientRects()].at(-1);
      const box = svg.getBoundingClientRect();
      const gap = (box.left - last.right) / box.width;
      return gap > 0.2 && gap < 0.4 && box.right <= innerWidth &&
        box.top < last.bottom && box.bottom > last.top;
    });
    expect(fits).toBe(true);
  }
});

test('only the selected sort label is underlined', async ({ page }) => {
  await page.goto('/blog/');
  const sort = page.locator('.sort-controls');
  const current = sort.locator('[aria-pressed="true"] .ui-text');
  await expect(current).toHaveText('Date');
  for (const name of ['Title', 'Length', 'Date']) {
    const control = sort.locator(`button[value="${name.toLowerCase()}"]`);
    await expectPlainMenu(control, control.locator('.ui-text'));
    await control.click();
    await expect(current).toHaveText(name);
    await expect(current).toHaveCSS('text-decoration-line', 'underline');
    await expect(control.locator('.sort-arrow')).toHaveCSS('text-decoration-line', 'none');
    const size = parseFloat(await control.evaluate(el => getComputedStyle(el).fontSize));
    const label = await control.locator('.ui-text').boundingBox();
    const arrow = await control.locator('.sort-arrow svg').boundingBox();
    expect(arrow.width).toBeCloseTo(size, 1);
    expect(arrow.x - label.x - label.width).toBeCloseTo(0.27 * size, 1);
  }
});

test('homepage links highlight just their underlined labels and retain full tap targets', async ({ page }) => {
  await page.goto('/');
  await page.addStyleTag({ content: 'astro-dev-toolbar { display: none !important; }' });
  await page.evaluate(() => document.fonts.ready);
  for (const shortcut of await page.locator('.home-quick-links .link-target').all()) {
    const label = shortcut.locator('.text-link');
    await expect(label).toHaveCSS('border-bottom-color', 'rgb(42, 122, 87)');
    await expect(label).toHaveCSS('border-bottom-width', '1px');
    await expect(shortcut).toHaveCSS('background-image', 'none');
    expect((await shortcut.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await shortcut.hover();
    await expect(label).toHaveCSS('background-size', '100% 100%');
    expect((await label.boundingBox()).height).toBeLessThan(30);
    await page.mouse.move(0, 0);
    await expect(label).toHaveCSS('background-size', '100% 0px');
  }
  const icon = page.locator('.site-footer [aria-label="X"]');
  await icon.hover();
  await expect(icon).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
});

test('the guide keeps native keyboard disclosures with a single rotating chevron', async ({ page }) => {
  await page.goto('/agents/');
  const summaries = page.locator('[data-article-body] details > summary');
  await expect(summaries).toHaveCount(2);
  for (const summary of await summaries.all()) {
    await expect(summary).toHaveCSS('list-style-type', 'none');
    const svg = summary.locator('svg[aria-hidden=true]');
    await expect(svg).toHaveCount(1);
    expect(await svg.evaluate(icon => {
      const label = document.createRange();
      label.setStart(icon.parentElement, 0);
      label.setEndBefore(icon);
      return label.toString().trim().length > 0 &&
        label.getBoundingClientRect().right < icon.getBoundingClientRect().left;
    })).toBe(true);
    await expect(svg.locator('use')).toHaveAttribute('href', '/icons/navigation.svg#chevron-right');
    await summary.press('Enter');
    await expect(svg).toHaveCSS('rotate', '90deg');
    await summary.press('Space');
    await expect(svg).toHaveCSS('rotate', 'none');
  }
});

test('nested disclosures turn independently and wrapped labels keep their chevron', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/blog/stress-test/#expandable-sections');
  await page.evaluate(() => document.fonts.ready);
  const outer = page.locator('.post-content > details[open]');
  const inner = outer.locator('details summary');
  await expect(outer.locator(':scope > summary svg')).toHaveCSS('rotate', '90deg');
  await expect(inner.locator('svg')).toHaveCSS('rotate', 'none');
  await inner.press('Enter');
  await expect(inner.locator('svg')).toHaveCSS('rotate', '90deg');
  for (const summary of await page.locator('.post-content summary').all()) {
    await expect(summary.locator('svg')).toHaveCount(1);
    expect(await summary.evaluate(el => {
      const icon = el.querySelector('svg');
      const label = document.createRange();
      label.setStart(el, 0);
      label.setEndBefore(icon);
      const line = [...label.getClientRects()].at(-1);
      const box = icon.getBoundingClientRect();
      return box.left >= line.right && box.right <= el.getBoundingClientRect().right + 1 &&
        box.top + box.height / 2 <= line.bottom;
    })).toBe(true);
  }
});

test('the footer guide, Home and Full search keep their action underlines', async ({ page }) => {
  await page.goto('/');
  await page.addStyleTag({ content: 'astro-dev-toolbar { display: none !important; }' });
  const guide = page.locator('.site-footer a[href="/agents/"]');
  await expectMenuAction(guide);
  await page.keyboard.press('Tab');
  await guide.focus();
  await expect(guide).toHaveCSS('outline-color', 'rgb(42, 122, 87)');
  await expect(guide).toHaveCSS('outline-style', 'solid');
  await guide.click();
  await expect(guide).toHaveAttribute('aria-current', 'page');
  await expectMenuAction(guide);
  await expectMenuAction(page.locator('.post-collection'));
  const now = page.locator('.post-content a[href="/now/"]').first();
  await expect(now).toHaveCSS('border-bottom-style', 'solid');
  await now.hover();
  await expect(now).toHaveCSS('background-size', '100% 100%');
  const search = page.locator('.nav-search');
  const full = page.locator('.kbar-full-search');
  await search.click();
  await expect(search.locator('.ui-text')).toHaveCSS('text-decoration-line', 'underline');
  await expectMenuAction(full);
  await expect(full.locator('> span[aria-hidden]')).toHaveCSS('text-decoration-line', 'none');
  await full.click();
  await expect(page.locator('#search-page')).toBeVisible();
  // Navigation can paint the new header before the palette binds its click handler.
  await expect(search).toHaveAttribute('aria-keyshortcuts', /\+K$/);
  await search.click();
  await expectMenuAction(full);
  await expect(full.locator('> span[aria-hidden]')).toHaveCSS('text-decoration-line', 'none');
});

async function expectLevelSelection(page, clip, scale, linkX, surroundingXs) {
  await expect(async () => {
    const { data, info } = await sharp(await page.screenshot({ clip }))
      .removeAlpha().raw().toBuffer({ resolveWithObject: true });
    function paintedRows(x, red) {
      const column = Math.floor((x - clip.x) * scale);
      const rows = [];
      for (let y = 0; y < info.height; y++) {
        if (Math.abs(data[(y * info.width + column) * 3] - red) <= 2) rows.push(y);
      }
      return rows;
    }
    const overlap = paintedRows(linkX, 163);
    expect(overlap.length).toBeGreaterThan(20);
    expect(paintedRows(linkX, 0)[0]).toBe(overlap.at(-1) + 1);
    // A single wash within the hovered, selected link is a visible step.
    expect(paintedRows(linkX, 204)).toHaveLength(0);
    for (const x of surroundingXs) {
      const outside = paintedRows(x, 204);
      expect(Math.abs(outside[0] - overlap[0])).toBeLessThanOrEqual(1);
      expect(Math.abs(outside.at(-1) - overlap.at(-1))).toBeLessThanOrEqual(1);
    }
  }).toPass({ timeout: 2000 });
}

test('a hovered prose link shares both selection edges with its surrounding text', async ({ browser }) => {
  const scale = 2;
  const page = await browser.newPage({ javaScriptEnabled: false, deviceScaleFactor: scale });
  try {
    for (const zoom of [1, 4]) {
      await page.setViewportSize({ width: 444 * zoom, height: 820 });
      await page.goto('/');
      await page.evaluate(() => document.fonts.ready);
      // Isolate the two translucent layers and the rule so the glyph ink
      // cannot be mistaken for selected pixels.
      await page.evaluate(css => { document.head.appendChild(document.createElement('style')).textContent = css; }, `
        html { zoom: ${zoom}; }
        .home-bio { --link-highlight: rgb(0 128 0 / 20%); }
        .home-bio p, .home-bio a:hover { color: transparent; }
        .home-bio a { border-color: green; }`);
      const link = page.getByRole('link', { name: 'AISA', exact: true });
      await link.evaluate(el => el.scrollIntoView({ block: 'center' }));
      for (const sample of ['found AISA.', '[/ AISA]']) {
        const box = await link.evaluate((el, sample) => {
          const before = el.previousSibling.firstChild ?? el.previousSibling;
          const after = el.nextSibling.firstChild ?? el.nextSibling;
          if (sample.startsWith('[')) {
            before.data = before.data.slice(0, -6) + '[/ ';
            after.data = ']';
          }
          getSelection().setBaseAndExtent(before, before.length - sample.indexOf('AISA'), after, 1);
          const { x, y, width, height } = el.getBoundingClientRect();
          return { x, y, width, height };
        }, sample);
        await link.hover();
        await expect(link).toHaveCSS('background-size', '100% 100%');
        expect(await page.evaluate(() => getSelection().toString())).toBe(sample);
        const clip = { x: Math.floor(box.x - 4 * zoom), y: Math.floor(box.y - 5 * zoom),
          width: Math.ceil(box.width + 9 * zoom), height: Math.ceil(box.height + 11 * zoom) };
        await expectLevelSelection(page, clip, scale, box.x + box.width / 2,
          [box.x - 2 * zoom, box.x + box.width + zoom]);
      }
    }
  } finally {
    await page.close();
  }
});

for (const [tag, face] of [['h1', 'Suisse Works'], ['h2', 'PP Fragment Glare']]) {
  test(`${face} links keep selection level and leave a gap between lines`, async ({ browser }) => {
    const page = await browser.newPage({ javaScriptEnabled: false, deviceScaleFactor: 2,
      viewport: { width: 1100, height: 860 } });
    try {
      await page.goto('/');
      const link = page.getByRole('link', { name: 'AISA', exact: true });
      // Reuse the inline markup produced by the Markdown renderer, isolating
      // the nearby words so the sample fits on one line in either typeface.
      await link.evaluate((a, tag) => {
        const heading = document.createElement(tag);
        const text = a.closest('.prose-text');
        const before = a.previousSibling;
        const after = a.nextSibling;
        before.textContent = '[/ ';
        after.textContent = ']';
        text.replaceChildren(before, a, after);
        text.parentElement.replaceWith(heading);
        heading.append(text);
        heading.style.fontSize = '32px';
        heading.style.color = 'transparent';
        heading.style.setProperty('--link-highlight', 'rgb(0 128 0 / 20%)');
        a.style.cssText = 'color:transparent; border-color:green; transition:none';
      }, tag);
      await page.evaluate(() => document.fonts.ready);
      expect(await link.evaluate(el => getComputedStyle(el).fontFamily)).toContain(face);
      await link.hover();
      const box = await link.evaluate(a => {
        getSelection().selectAllChildren(a.parentElement);
        return a.getBoundingClientRect().toJSON();
      });
      expect(await page.evaluate(() => getSelection().toString())).toBe('[/ AISA]');
      await expectLevelSelection(page, {
        x: Math.floor(box.x - 6), y: Math.floor(box.y - 6),
        width: Math.ceil(box.width + 12), height: Math.ceil(box.height + 12),
      }, 2, box.x + box.width / 2, [box.x - 3, box.right + 3]);

      const gap = await link.evaluate(a => {
        getSelection().removeAllRanges();
        a.parentElement.parentElement.style.inlineSize = '7em';
        a.textContent = 'Glare / Works with multiple lines';
        const lines = a.getClientRects();
        return lines[lines.length - 1].top - lines[0].bottom;
      });
      expect(gap).toBeGreaterThanOrEqual(2);
    } finally {
      await page.close();
    }
  });
}

test('selection across the guide’s bold server label and URL has level edges', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 1600, height: 980 }, deviceScaleFactor: 2 });
  try {
    await page.goto('/agents/');
    const link = page.locator('.post-content a[href="https://mcp.kaushikreddy.xyz"]');
    await page.addStyleTag({ content: `
      html { font-size: 23px; }
      .post-content { --link-highlight: rgb(0 128 0 / 20%); }
      .post-content p, .post-content strong, .post-content a:hover { color: transparent; }
      .post-content a { border-color: green; }` });
    await page.evaluate(() => document.fonts.ready);
    await link.hover();
    await expect(link).toHaveCSS('background-size', '100% 100%');
    const box = await link.evaluate(el => {
      const label = el.closest('p').querySelector('strong');
      const text = document.createTreeWalker(label, NodeFilter.SHOW_TEXT).nextNode();
      getSelection().setBaseAndExtent(text, 2, el.firstChild, 8);
      const { x, y, height } = el.getBoundingClientRect();
      return { x, y, height, labelEnd: label.getBoundingClientRect().right };
    });
    expect(await page.evaluate(() => getSelection().toString())).toBe('rver: https://');
    const clip = { x: Math.floor(box.labelEnd - 16), y: Math.floor(box.y - 12),
      width: Math.ceil(box.x - box.labelEnd + 44), height: Math.ceil(box.height + 24) };
    await expectLevelSelection(page, clip, 2, box.x + 8, [box.labelEnd - 5, (box.labelEnd + box.x) / 2]);
  } finally {
    await page.close();
  }
});

test('the URL highlight covers tall glyphs in the agent guide', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.goto('/agents/');
  const link = page.locator('.post-content a[href="https://mcp.kaushikreddy.xyz"]');
  // Magnify the actual font to expose small overhangs at the top and bottom.
  await page.addStyleTag({ content: 'html { font-size: 36px; }' });
  await page.evaluate(() => document.fonts.ready);
  const paragraph = page.locator('.post-content p').filter({ has: page.locator('a[href="https://mcp.kaushikreddy.xyz"]') });
  await paragraph.evaluate(el => {
    for (const sibling of el.querySelectorAll('strong, [data-copy]')) sibling.style.visibility = 'hidden';
  });
  for (const text of [await link.textContent(), '/\\|()[]{} ÅÉÄÇçg']) {
    await link.evaluate((el, text) => { el.textContent = text; el.scrollIntoView({ block: 'center' }); }, text);
    // Measure the original ink without any selection masks. A clipped slash
    // must not pass just because its missing tip no longer protrudes.
    const original = await page.addStyleTag({ content: `
      .post-content p, .post-content a { mask-image: none !important; }
      .post-content a { color: black !important; background: none !important; border-color: transparent !important; transition: none !important; }` });
    async function paintedRows(matches) {
      const { data, info } = await sharp(await paragraph.screenshot()).removeAlpha().raw()
        .toBuffer({ resolveWithObject: true });
      const rows = [];
      for (let y = 0; y < info.height; y++) {
        for (let x = 0; x < info.width; x++) {
          const i = (y * info.width + x) * 3;
          if (matches(data[i], data[i + 1], data[i + 2])) { rows.push(y); break; }
        }
      }
      return rows;
    }
    await expect(link).toHaveCSS('color', 'rgb(0, 0, 0)');
    const ink = await paintedRows((r, g, b) => Math.max(r, g, b) < 128);
    await original.evaluate(el => el.remove());
    const wash = await page.addStyleTag({ content: `
      .post-content a { color: transparent !important; transition: none !important; --link-highlight: rgb(0 128 0 / 20%); }` });
    await link.hover();
    await expect(link).toHaveCSS('background-size', '100% 100%');
    const fill = await paintedRows((r, g, b) => Math.abs(r - 204) <= 2 && g > r && Math.abs(b - r) <= 2);
    expect(ink.length).toBeGreaterThan(15);
    expect(fill.length).toBeGreaterThan(15);
    expect(fill[0]).toBeLessThanOrEqual(ink[0]);
    expect(fill.at(-1)).toBeGreaterThanOrEqual(ink.at(-1));
    await wash.evaluate(el => el.remove());
  }
});

test('wrapped writing titles highlight each line and leave the date clear', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 820 });
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  const link = page.locator('.selected-writing a').first();
  const title = link.locator('.text-link');
  await expect(title).toHaveCSS('border-bottom-style', 'solid');
  await expect(title).toHaveCSS('background-position', /^0(%|px) 100%$/);
  await link.hover();
  await expect(title).toHaveCSS('background-size', '100% 100%');
  await expect(title).toHaveCSS('background-image', /linear-gradient/);
  for (const box of [link, link.locator('.writing-title'), link.locator('time')]) {
    await expect(box).toHaveCSS('background-image', 'none');
  }
  const lines = await title.evaluate(el => Array.from(el.getClientRects(), r => [r.top, r.bottom]));
  expect(lines.length).toBeGreaterThan(1);
  for (let i = 1; i < lines.length; i++) {
    expect(lines[i][0] - lines[i - 1][1]).toBeGreaterThanOrEqual(3);
  }
});

test('native selection and hover meet the rule on both lines without scripts', async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 390, height: 820 } });
  try {
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    // Isolate the backgrounds and the rule. One 20% wash on white leaves
    // red at 204, the overlap at 163 and the solid rule at zero.
    const link = page.locator('.selected-writing a').first();
    const title = link.locator('.text-link');
    await title.evaluate(el => {
      el.style.setProperty('--link-highlight', 'rgb(0 128 0 / 20%)');
      el.style.color = 'transparent';
      el.style.borderColor = 'green';
      el.style.transition = 'none';
    });
    await link.hover();
    const text = await title.evaluate(el => {
      const node = el.firstChild;
      getSelection().setBaseAndExtent(node, node.length - 6, node, 6);
      return node.data.slice(6, -6);
    });
    const { data, info } = await sharp(await link.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const selected = new Set(), hovered = new Set(), rules = new Set();
    for (let i = 0; i < data.length; i += 3) {
      const y = Math.floor(i / 3 / info.width);
      if (Math.abs(data[i] - 163) <= 2) selected.add(y);
      if (Math.abs(data[i] - 204) <= 2) hovered.add(y);
      if (data[i] === 0 && data[i + 1] === 128) rules.add(y);
    }
    expect(selected.size).toBeGreaterThan(0);
    expect(selected).toEqual(hovered);
    const ends = [...selected].filter(y => !selected.has(y + 1));
    expect(ends).toHaveLength(2);
    for (const y of ends) expect(rules.has(y + 1)).toBe(true);
    expect(await page.evaluate(() => getSelection().toString())).toBe(text);
  } finally {
    await page.close();
  }
});

test('search chip SVGs use muted and dark ink in full search and the palette', async ({ page }) => {
  await page.goto('/search/?mode=pattern&q=MLP&tags=demo');
  async function checkRemove(button) {
    await page.mouse.move(0, 0);
    await expect(button).toHaveAccessibleName('Remove #demo');
    const icon = button.locator('svg[aria-hidden="true"]');
    await expect(icon.locator('use')).toHaveAttribute('href', '/icons/navigation.svg#x');
    await expect(icon).toHaveCSS('color', 'rgb(101, 101, 101)');
    await button.hover();
    await expect(icon).toHaveCSS('color', 'rgb(53, 53, 53)');
    await button.click();
    await expect(button).toHaveCount(0);
  }
  await checkRemove(page.locator('#sp-chips button[data-chip]'));
  await page.locator('.nav-search').click();
  const dialog = page.getByRole('dialog');
  const input = dialog.getByRole('combobox');
  await input.fill('#demo');
  await dialog.getByRole('option').filter({ hasText: '#demo' }).first().waitFor();
  await input.press('Tab');
  await checkRemove(dialog.locator('button[data-chip]'));
  await input.fill('#demo');
  await dialog.getByRole('option').filter({ hasText: '#demo' }).first().waitFor();
  await input.press('Tab');
  const chip = dialog.locator('.kbar-chip');
  await chip.click({ position: { x: 10, y: 10 } });
  await expect(chip).toHaveCount(0);
  await expect(input).toBeFocused();
});

test('listing columns and both bars stay put when a scrollbar appears', async ({ page }) => {
  await page.setViewportSize({ width: 940, height: 540 });
  const geometry = [];
  for (const path of ['/blog/', '/notes/', '/research/']) {
    await page.goto(path);
    await page.addStyleTag({ content: '::-webkit-scrollbar { width: 15px }' });
    geometry.push(await page.evaluate(async () => {
      await document.fonts.ready;
      return ['.topbar', '.blog-list', '.site-footer'].map(selector => {
        const { x, width } = document.querySelector(selector).getBoundingClientRect();
        return [x, width];
      });
    }));
  }
  expect(geometry[1]).toEqual(geometry[0]);
  expect(geometry[2]).toEqual(geometry[0]);
});

test('Pattern modifiers use the filter tint and a bottom rule in full search and the palette', async ({ page }) => {
  await page.goto('/search/?mode=pattern&tags=demo&case=1&word=1&regex=1');
  const chip = page.locator('#sp-chips .filter-chip');
  await expect(chip).toBeVisible();
  const [tint, rule, width] = await chip.evaluate(el => {
    const css = getComputedStyle(el);
    return [css.backgroundColor, css.borderInlineStartColor, css.borderInlineStartWidth];
  });
  expect(width).toBe('3px');
  await page.evaluate(() => document.fonts.ready);
  for (const surface of [page.locator('#sp-modes'), page.getByRole('dialog')]) {
    if (await surface.isHidden()) await page.locator('.nav-search').click();
    const buttons = surface.locator('[data-gopt]');
    await expect(buttons).toHaveCount(3);
    for (const button of await buttons.all()) {
      const glyph = button.locator('.kbar-match-glyph');
      await expect(button).toHaveAttribute('aria-pressed', 'true');
      await expect(glyph).toHaveCSS('background-color', tint);
      const shadow = await glyph.evaluate(el => getComputedStyle(el).boxShadow);
      expect(shadow).toContain(rule);
      expect(shadow).toContain('inset');
      expect(shadow).toContain('0px -' + width);
      await expect(glyph).toHaveCSS('border-inline-start-width', '0px');
      const box = await glyph.boundingBox();
      await button.click();
      await expect(button).toHaveAttribute('aria-pressed', 'false');
      await expect(glyph).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
      await expect(glyph).toHaveCSS('box-shadow', 'none');
      expect(await glyph.boundingBox()).toEqual(box);
      await button.click();
    }
  }
});

test('search menu rules follow selection and have no hover fill', async ({ page }) => {
  await page.goto('/search/?mode=semantic');
  const semantic = page.locator('#sp-modes [data-mode="smart"] .ui-text');
  const pattern = page.locator('#sp-modes [data-mode="grep"] .ui-text');
  await pattern.hover();
  await expect(semantic).toHaveCSS('text-decoration-line', 'underline');
  await expect(pattern).toHaveCSS('text-decoration-line', 'none');
  await expect(pattern).toHaveCSS('background-image', 'none');
  await pattern.click();
  await expect(pattern).toHaveCSS('text-decoration-line', 'underline');
  await expect(semantic).toHaveCSS('text-decoration-line', 'none');
});

test('filter shortcuts mark both edited and applied filters across layouts', async ({ page }) => {
  await page.goto('/search/?mode=pattern&tags=demo');
  const tag = page.getByRole('button', { name: 'Filter by tag' }).locator('.ui-text');
  const section = page.getByRole('button', { name: 'Filter by section' }).locator('.ui-text');
  const input = page.locator('#sp-input');
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(tag).toHaveCSS('text-decoration-line', 'underline');
    await expect(section).toHaveCSS('text-decoration-line', 'none');
    await input.fill('@');
    await expect(section).toHaveCSS('text-decoration-line', 'underline');
    await expect(section).toHaveCSS('color', 'rgb(42, 122, 87)');
    await expect(tag).toHaveCSS('text-decoration-line', 'underline');
    await input.clear();
    await expect(section).toHaveCSS('text-decoration-line', 'none');
  }
});

test('collection links and exports share grey underlines that leave icons clear', async ({ page }) => {
  for (const section of ['blog', 'notes', 'research']) {
    await page.goto('/' + section + '/');
    await expect(page.locator('.blog-entry .article-links')).toHaveCount(0);
    await page.locator('.blog-entry-link').first().click();
    await expectMenuAction(page.locator('.post-kicker .post-collection'));
    await expect(page.locator('.nav-links [aria-current] .ui-text')).toHaveCSS('text-decoration-line', 'underline');
    await expect(page.locator('.post-reading > span')).toHaveText([/words?$/, /read$/]);
    const actions = page.locator('.post-actions .export-action');
    const labels = await actions.locator('.menu-label').allTextContents();
    // Astro dev has no generated PDFs. A custom PDF is available in every build.
    expect(labels).toEqual(labels.includes('PDF') ? ['PDF', 'Markdown', 'Citation'] : ['Markdown', 'Citation']);
    for (const control of await actions.all()) {
      await expectMenuAction(control);
      await expect(control).toHaveCSS('text-decoration-line', 'none');
      await expect(control.locator('.menu-label + svg')).toHaveAttribute('aria-hidden', 'true');
      if (await control.getAttribute('href')) {
        await expect(control).toHaveAttribute('target', '_blank');
        await expect(control).toHaveAttribute('rel', 'noopener');
        await expect(control.locator('svg use')).toHaveAttribute('href', '/icons/navigation.svg#link-external');
        await expect(control).toHaveAccessibleName(/opens in a new tab/);
      } else {
        await expect(control).toHaveAccessibleName('Citation (copy BibTeX)');
        await expect(control.locator('svg rect')).toBeVisible();
      }
    }
  }
});

test('Markdown opens the portable source in another tab without leaving the article', async ({ page }) => {
  await page.goto('/blog/stress-test/');
  const article = page.url();
  const source = page.locator('.post-actions a[type="text/plain"]');
  await expect(source).toHaveAttribute('href', '/markdown/blog/stress-test.txt');
  const response = await page.request.get('/markdown/blog/stress-test.txt');
  expect(response.headers()['content-type']).toMatch(/^text\/plain/i);
  expect(response.headers()['content-disposition']).not.toBe('attachment');
  const raw = await page.request.get('/raw/blog/stress-test.md');
  expect(await response.text()).toBe(await raw.text());
  const opened = page.waitForEvent('popup');
  await source.click();
  const tab = await opened;
  await expect(tab).toHaveURL(new URL(await source.getAttribute('href'), article).href);
  await expect(tab.locator('body')).toContainText('title:');
  await expect(tab.locator('body')).toContainText('Computational predictions');
  await expect(page).toHaveURL(article);
  await tab.close();
});
