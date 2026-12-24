import { expect, test } from '@playwright/test';

test('profile icons render once in the shared footer without JavaScript or icon requests', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 320, height: 720 }, javaScriptEnabled: false });
  try {
    await page.route('**/icons/**', route => route.abort());
    const names = ['Cal', 'GitHub', 'Hugging Face', 'X', 'LessWrong', 'Scholar', 'LinkedIn'];
    for (const path of ['/', '/blog/localizing-factual-recall/', '/search/']) {
      await page.goto(path);
      const footer = page.getByRole('contentinfo');
      await expect(page.locator('a[rel~="me"]')).toHaveCount(names.length);
      for (const name of names) {
        const svg = footer.getByRole('link', { name, exact: true }).locator('svg');
        await expect(svg).toBeVisible();
        await expect(svg).toHaveAttribute('aria-hidden', 'true');
      }
      expect(await footer.evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(320);
    }
  } finally {
    await page.close();
  }
});

test('a single divider separates the footer and its logos share the page background', async ({ page }) => {
  const backing = link => link.evaluate(el => getComputedStyle(el, '::before').content);
  for (const theme of ['light', 'dark']) {
    await page.goto('/blog/localizing-factual-recall/?theme=' + theme);
    const light = theme === 'light';
    const paper = light ? 'rgb(255, 255, 255)' : 'rgb(24, 24, 24)';
    const ink = light ? 'rgb(53, 53, 53)' : 'rgb(233, 233, 233)';
    const muted = light ? 'rgb(101, 101, 101)' : 'rgb(171, 171, 171)';
    const accent = light ? 'rgb(42, 122, 87)' : 'rgb(252, 102, 3)';
    const footer = page.locator('.site-footer');
    await expect(footer).toHaveCSS('background-color', paper);
    await expect(footer).toHaveCSS('border-top-width', '3px');
    await expect(footer).toHaveCSS('border-top-color', accent);
    await expect(footer.locator('.menu-action')).toHaveCSS('color', muted);
    const face = footer.locator('[data-icon="huggingface"]');
    await expect(face.locator('[data-halo]')).toHaveCount(0);
    await expect(face.locator('[data-cutout]').first()).toHaveCSS('fill', paper);
    for (const key of ['github', 'x', 'lesswrong', 'scholar', 'linkedin']) {
      const link = footer.locator('[data-icon="' + key + '"]');
      const mark = link.locator('svg path').first();
      await expect(mark).toHaveCSS('fill', muted);
      await link.hover();
      expect(await backing(link)).toBe('none');
      const active = { linkedin: 'rgb(10, 102, 194)', scholar: 'rgb(119, 169, 249)' };
      await expect(mark).toHaveCSS('fill', active[key] ?? ink);
      await page.mouse.move(0, 0);
      await expect(mark).toHaveCSS('fill', muted);
    }
    const crosspost = page.locator('.post-crossposts [data-icon="lesswrong"]');
    await crosspost.hover();
    expect(await backing(crosspost)).toBe('none');
    await page.keyboard.press('Tab');
    const logo = footer.locator('[data-icon="linkedin"]');
    await logo.focus();
    await expect(logo).toHaveCSS('outline-color', accent);
    await expect(logo.locator('[data-cutout]')).toHaveCSS('fill', 'rgb(255, 255, 255)');
    expect(await backing(logo)).toBe('none');
  }
});

test('crosspost and footer logos use the same proportions at different text sizes', async ({ page }) => {
  await page.goto('/research/sae-feature-geometry/');
  for (const width of [1024, 320, 250]) {
    await page.setViewportSize({ width, height: 720 });
    const sizeInEm = selector => page.locator(selector).evaluate(el =>
      el.getBoundingClientRect().width / parseFloat(getComputedStyle(el).fontSize));
    for (const [crosspost, reference] of [
      ['arXiv', width < 284 ? '.nav-toggle' : '.nav-search'],
      ['Google Scholar', '.site-footer [aria-label="Scholar"]'],
      ['LessWrong', '.site-footer [aria-label="LessWrong"]'],
    ]) {
      const link = `.post-crossposts [aria-label="${crosspost}"]`;
      expect(await sizeInEm(link + ' svg')).toBeCloseTo(await sizeInEm(reference + ' svg'), 2);
      if (width <= 320) {
        const target = await page.locator(link).boundingBox();
        expect(target.width).toBeGreaterThanOrEqual(44);
        expect(target.height).toBeGreaterThanOrEqual(44);
      }
    }
  }
});

test('arXiv uses the outlined interlocking SVG for crossposts and footer links', async ({ page }) => {
  await page.goto('/research/sae-feature-geometry/');
  const mark = page.locator('.post-crossposts [data-icon="arxiv"]');
  await expect(mark.locator('svg path')).toHaveCount(3);
  await expect(mark.locator('svg text')).toHaveCount(0);
  await expect(mark.locator('[data-cutout]')).toHaveCSS('fill', 'rgb(255, 255, 255)');
  await mark.hover();
  await expect(mark.locator('path').first()).toHaveCSS('fill', 'rgb(179, 27, 27)');
  for (const path of await mark.locator('svg path').all()) {
    await expect(path).not.toHaveCSS('stroke', 'none');
  }
  await expect(mark.locator('[data-cutout]')).toHaveCSS('fill', 'rgb(171, 171, 171)');
  await page.mouse.move(0, 0);
  await mark.evaluate(el => document.querySelector('.site-footer .icon-row').append(el.cloneNode(true)));
  const footer = page.locator('.site-footer [data-icon="arxiv"]');
  await expect(footer.locator('[data-cutout]')).toHaveCSS('fill', 'rgb(255, 255, 255)');
  await footer.focus();
  await expect(footer.locator('[data-cutout]')).toHaveCSS('fill', 'rgb(171, 171, 171)');
  await expect(footer.locator('path').first()).toHaveCSS('fill', 'rgb(179, 27, 27)');
});

test('crosspost icons follow mobile footnotes and reveal their colors without a tooltip', async ({ page, request }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/blog/localizing-factual-recall/');
  const notes = page.locator('.post-content [data-footnotes]');
  const row = page.locator('.post-crossposts');
  await expect(notes).toBeVisible();
  await expect(row).toHaveText('Crossposted');
  const footnotes = await notes.boundingBox();
  expect((await row.boundingBox()).y).toBeGreaterThanOrEqual(footnotes.y + footnotes.height);

  const { posts } = await (await request.get('/catalog.json')).json();
  const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
  expect(new URL(canonical).pathname).toBe(new URL(page.url()).pathname);
  const { mirrors } = posts.find(post => post.url === canonical);
  expect(mirrors.length).toBeGreaterThan(0);
  const links = row.getByRole('link');
  await expect(links).toHaveCount(mirrors.length);
  for (const [i, mirror] of mirrors.entries()) {
    const link = links.nth(i);
    await expect(link).toHaveAccessibleName(/\S/);
    await expect(link).toHaveJSProperty('href', mirror.url);
    const icon = link.locator('.brand-icon');
    await expect(icon.locator('path').first()).toHaveCSS('fill', 'rgb(101, 101, 101)');
    await link.hover();
    const ink = mirror.kind === 'scholar' ? 'rgb(119, 169, 249)' : 'rgb(53, 53, 53)';
    await expect(icon.locator('path').first()).toHaveCSS('fill', ink);
    await expect(icon).toHaveCSS('opacity', '1');
    await expect(link).toHaveCSS('background-image', 'none');
    await expect(page.getByRole('tooltip')).toHaveCount(0);
  }
});
