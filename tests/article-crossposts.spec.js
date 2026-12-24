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

test('only active light-mode footer logos fill their cutouts white', async ({ page }) => {
  await page.goto('/blog/localizing-factual-recall/');
  for (const key of ['github', 'x', 'lesswrong', 'linkedin']) {
    const link = page.locator(`.site-footer [data-icon="${key}"]`);
    const interior = link.locator('svg > :first-child');
    await expect(interior).toHaveCSS('fill', 'none');
    await link.hover();
    await expect(interior).toHaveCSS('fill', 'rgb(255, 255, 255)');
    const ink = key === 'linkedin' ? 'rgb(10, 102, 194)' : 'rgb(53, 53, 53)';
    await expect(link.locator('svg path')).toHaveCSS('fill', ink);
    await page.mouse.move(0, 0);
    await expect(interior).toHaveCSS('fill', 'none');
  }

  const crosspost = page.locator('.post-crossposts [data-icon="lesswrong"]');
  await crosspost.hover();
  await expect(crosspost.locator('svg > :first-child')).toHaveCSS('fill', 'none');
  await page.keyboard.press('Tab');
  const footer = page.locator('.site-footer [data-icon="lesswrong"]');
  await footer.focus();
  await expect(footer.locator('svg > :first-child')).toHaveCSS('fill', 'rgb(255, 255, 255)');
});

test('dark-mode footer logos keep their cutouts on hover and keyboard focus', async ({ page }) => {
  await page.goto('/?theme=dark');
  const footer = page.locator('.site-footer');
  const ink = 'rgb(24, 24, 24)';
  const orange = 'rgb(252, 102, 3)';
  await expect(footer).toHaveCSS('background-color', orange);
  for (const key of ['github', 'x', 'lesswrong', 'linkedin']) {
    const link = footer.locator(`[data-icon="${key}"]`);
    await link.hover();
    await expect(link.locator('svg path')).toHaveCSS('fill', ink);
    await expect(link.locator('svg > :first-child')).toHaveCSS('fill', orange);
  }
  await page.mouse.move(0, 0);
  await page.keyboard.press('Tab');
  const logo = footer.locator('[data-icon="linkedin"]');
  await logo.focus();
  await expect(logo).toHaveCSS('outline-color', ink);
  await expect(logo.locator('svg path')).toHaveCSS('fill', ink);
  await expect(logo.locator('svg > :first-child')).toHaveCSS('fill', orange);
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

test('arXiv uses the interlocking SVG on white and green without a font glyph', async ({ page }) => {
  await page.goto('/research/sae-feature-geometry/');
  const mark = page.locator('.post-crossposts [data-icon="arxiv"]');
  await expect(mark.locator('svg path')).toHaveCount(3);
  await expect(mark.locator('svg text')).toHaveCount(0);
  await expect(mark.locator('[data-cutout]')).toHaveCSS('fill', 'rgb(255, 255, 255)');
  await mark.evaluate(el => document.querySelector('.site-footer .icon-row').append(el.cloneNode(true)));
  const footer = page.locator('.site-footer [data-icon="arxiv"]');
  await expect(footer.locator('[data-cutout]')).toHaveCSS('fill', 'rgb(42, 122, 87)');
  await footer.focus();
  await expect(footer.locator('[data-cutout]')).toHaveCSS('fill', 'rgb(255, 255, 255)');
  await expect(footer.locator('path').first()).toHaveCSS('fill', 'rgb(53, 53, 53)');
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
