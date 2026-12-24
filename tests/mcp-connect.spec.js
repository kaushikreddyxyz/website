import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

const url = JSON.parse(readFileSync('mcp/server.json', 'utf8')).remotes[0].url;

test('guide uses article exports, portable examples and ordinary code copy buttons', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async value => { window.copiedMcp = value; } },
    });
  });
  await page.goto('/');
  await page.locator('footer [data-nosnippet]').getByRole('link', { name: 'Guide for Agents' }).click();
  await expect(page.getByRole('heading', { name: 'Guide for Agents', level: 1 })).toBeVisible();
  await expect(page.locator('.post-kicker time')).toHaveCount(1);
  await expect(page.locator('.post-kicker .post-collection')).toHaveAttribute('href', '/');
  if (await page.locator('link[type="application/pdf"]').count()) {
    const pdf = page.locator('.post-actions .pdf-link a');
    await expect(pdf).toHaveAttribute('href', '/agents/article.pdf');
    const response = await page.request.get('/agents/article.pdf');
    expect((await response.body()).subarray(0, 5).toString()).toBe('%PDF-');
  }
  await expect(page.locator('.post-actions a[type="text/plain"]')).toHaveAttribute('href', '/markdown/pages/agents.txt');
  await expect(page.locator('.article-outline')).toHaveCount(1);
  const content = page.locator('[data-article-body]');
  await expect(content).not.toContainText(/localhost|127\.0\.0\.1|Easter egg|—|·|Open in (Cursor|VS Code)/i);
  await expect(content.locator('a[href^="cursor:"], a[href^="vscode:"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Copy MCP URL', exact: true }).click();
  expect(await page.evaluate(() => window.copiedMcp)).toBe(url);
  const details = content.locator('details').filter({ hasText: 'Claude Code' });
  await expect(details).not.toHaveAttribute('open', '');
  await details.locator('summary').click();
  const buttons = details.getByRole('button', { name: 'Copy code' });
  await expect(buttons).toHaveCount(3);
  const http = { type: 'http', url };
  const configs = [{ mcpServers: { kaushik: http } }, { mcpServers: { kaushik: { url } } }, { servers: { kaushik: http } }];
  for (const [i, config] of configs.entries()) {
    await buttons.nth(i).click();
    await expect(page.locator('.toast')).toHaveText('Copied code');
    expect(JSON.parse(await page.evaluate(() => window.copiedMcp))).toEqual(config);
  }
  for (const width of [375, 320]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test('a rejected copy clears any previous checkmark and reports the failure', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async () => {
        if (window.denyCopy) throw new DOMException('Denied', 'NotAllowedError');
      } },
    });
  });
  await page.goto('/agents/');
  const button = page.getByRole('button', { name: 'Copy MCP URL', exact: true });
  await button.click();
  await expect(page.locator('.toast')).toHaveText('Copied MCP URL');
  await expect(button).toHaveClass(/\bcopied\b/);
  await page.evaluate(() => { window.denyCopy = true; });
  await button.click();
  await expect(page.locator('.toast')).toHaveText('Could not copy to the clipboard.');
  await expect(button).not.toHaveClass(/\bcopied\b/);
});
