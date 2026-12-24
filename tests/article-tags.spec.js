import { expect, test } from '@playwright/test';

test.use({ javaScriptEnabled: false });

test('article tags open a listing that links back to the post', async ({ page }) => {
  const article = '/blog/localizing-factual-recall/';
  await page.goto(article);
  const tag = page.locator('.post-header .tags a').first();
  const label = await tag.innerText();
  expect(label).toMatch(/^#\S/);
  await expect(tag).toHaveAttribute('href', `/tags/${encodeURIComponent(label.slice(1))}/`);
  await tag.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(label);
  await expect(page.locator(`.blog-entry-link[href="${article}"]`)).toHaveCount(1);
});

test('article and index tags highlight only the linked text without shifting it', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const path of ['/blog/localizing-factual-recall/', '/tags/']) {
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    const tag = page.locator('.post-header .tags a, .tag-cloud-item').first();
    const label = tag.locator('.text-link');
    if (path !== '/tags/') {
      const size = el => el.evaluate(node => parseFloat(getComputedStyle(node).fontSize));
      expect(await size(tag)).toBeLessThan(await size(page.locator('.post-meta')));
    }
    expect((await tag.boundingBox()).height).toBeGreaterThanOrEqual(path === '/tags/' ? 44 : 33);
    await expect(label).toHaveCSS('border-bottom-style', 'solid');
    const before = await label.boundingBox();
    await tag.hover();
    await expect(label).toHaveCSS('background-size', '100% 100%');
    for (const el of [tag, tag.locator('.ui-text')]) {
      await expect(el).toHaveCSS('border-left-width', '0px');
      await expect(el).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    }
    if (path === '/tags/') await expect(tag.locator('.item-count')).toHaveCSS('background-image', 'none');
    expect(await label.boundingBox()).toEqual(before);
    await page.mouse.move(0, 0);
    await page.keyboard.press('Tab');
    await tag.focus();
    await expect(tag).toHaveCSS('outline-style', 'solid');
    await expect(label).toHaveCSS('background-size', '100% 100%');
    expect(await label.boundingBox()).toEqual(before);
  }
});
