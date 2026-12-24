import { expect, test } from '@playwright/test';

test('a square embed honors both limits and fits its host column', async ({ page, request, baseURL }) => {
  await page.goto('/blog/localizing-factual-recall/');
  const url = await page.locator('meta[property="og:url"]').getAttribute('content');
  const square = async (limits = {}) => {
    const result = await request.get('/oembed', { params: { url, shape: 'square', ...limits } });
    expect(result.status()).toBe(200);
    return result.json();
  };
  const card = await square();
  expect(card.width).toBe(360);
  expect(card.height).toBe(card.width);
  for (const limits of [{ maxwidth: 300, maxheight: 450 }, { maxwidth: 450, maxheight: 300 }]) {
    const limited = await square(limits);
    expect([limited.width, limited.height]).toEqual([300, 300]);
  }

  // Exercise the current build even when its canonical URL points to a deployed host.
  await page.setContent('<main style="width:500px">' +
    card.html.replace(new URL(url).origin, new URL(baseURL).origin) + '</main>');
  const frame = page.locator('iframe');
  const link = page.frameLocator('iframe').getByRole('link', { name: card.title });
  await expect(link).toBeVisible();
  for (const width of [360, 300, 299, 250, 200, 192, 160, 360]) {
    await page.locator('main').evaluate((el, w) => { el.style.width = w + 'px'; }, width);
    await expect(frame).toHaveCSS('width', width + 'px');
    await expect(frame).toHaveCSS('height', width + 'px');
    await link.evaluate(() => document.fonts.ready);
    await expect(link).toHaveCSS('height', width + 'px');
    await expect(link.locator('h1')).toHaveText(card.title);
    await expect(link.locator('.meta')).toBeVisible({ visible: width >= 192 });
    await expect(link.locator('p')).toBeVisible({ visible: width >= 300 });
    await expect(link.locator('.collection')).toBeVisible({ visible: width >= 300 });
    if (width >= 192) {
      const author = await link.locator('.meta span').first().boundingBox();
      const date = await link.locator('time').boundingBox();
      expect(date.y).toBeCloseTo(author.y, 0);
    }
    expect(await link.evaluate(el => Math.max(el.scrollWidth, el.scrollHeight))).toBe(width);
  }
});

test('short and narrow frames omit the description before it crowds the title', async ({ page }) => {
  await page.goto('/embed/research/sae-feature-geometry/');
  for (const [width, height, description] of [[540, 200, true], [320, 180, false], [220, 200, false], [540, 200, true]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('time')).toBeVisible();
    await expect(page.locator('p')).toBeVisible({ visible: description });
    await expect(page.getByRole('link')).toHaveCSS('height', height + 'px');
  }
});
