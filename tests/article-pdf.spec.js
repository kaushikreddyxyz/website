import { expect, test } from '@playwright/test';

for (const [platform, modifier] of [['macOS', 'metaKey'], ['Linux', 'ctrlKey']]) {
  test(`the print shortcut on ${platform} follows the custom PDF even in editors and dialogs`, async ({ page }) => {
    await page.addInitScript(platform => {
      Object.defineProperty(navigator, 'userAgentData', { value: { platform } });
    }, platform);
    await page.route('**/notes/on-reading-slowly/', async route => {
      const response = await route.fetch();
      const html = (await response.text()).replace(/<span class="pdf-link">.*?<\/a>\s*<\/span>/s, '');
      const link = '<span class="pdf-link"><a target="_blank" href="/custom.pdf">PDF</a></span>';
      await route.fulfill({ response, body: html.replace('</h1>', '</h1>' + link) });
    });
    await page.goto('/notes/on-reading-slowly/');
    await expect(page.locator('.pdf-link a')).toHaveAttribute('aria-keyshortcuts', /^(Meta|Control)\+P$/);
    const result = await page.evaluate(modifier => {
      const opened = [];
      window.open = url => { opened.push(new URL(url).pathname); return null; };
      const intercepted = (el, options = {}) => !el.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'p', [modifier]: true, bubbles: true, cancelable: true, ...options,
      }));
      const body = document.body;
      const editor = body.appendChild(document.createElement('div'));
      editor.contentEditable = 'true';
      const checks = [
        intercepted(body),
        intercepted(body, { shiftKey: true }),
        intercepted(body, { altKey: true }),
        intercepted(body, { metaKey: true, ctrlKey: true }),
        intercepted(body, { isComposing: true }),
        intercepted(body, { repeat: true }),
        intercepted(editor),
        intercepted(body.appendChild(document.createElement('textarea'))),
      ];
      const dialog = body.appendChild(document.createElement('dialog'));
      dialog.showModal();
      checks.push(intercepted(dialog));
      return { checks, opened };
    }, modifier);
    expect(result.checks).toEqual([true, false, false, false, false, true, true, true, true]);
    expect(result.opened).toEqual(Array(4).fill('/custom.pdf'));
  });
}

test('the shortcut uses the page PDF from home, a listing, search and the palette', async ({ page, context }) => {
  await context.route('**/*.pdf', route => route.fulfill({ contentType: 'text/plain', body: 'PDF stub' }));
  for (const path of ['/', '/blog/', '/search/', '/tags/']) {
    // Astro dev has no static PDF files. Only supply its missing discovery link.
    await page.route(path, async route => {
      const response = await route.fetch();
      const html = await response.text();
      const pdf = `<link rel="alternate" type="application/pdf" href="${path}article.pdf">`;
      await route.fulfill({ response, body: html.includes('type="application/pdf"') ? html : html.replace('</head>', pdf + '</head>') });
    }, { times: 1 });
    await page.goto(path);
    if (path === '/search/') await page.locator('#sp-input').focus();
    if (path === '/tags/') {
      await page.keyboard.press('Control+k');
      await expect(page.getByRole('combobox')).toBeFocused();
    }
    const opened = context.waitForEvent('page');
    await page.keyboard.press(path === '/tags/' ? 'Meta+p' : 'Control+p');
    const tab = await opened;
    await expect(tab).toHaveURL(new URL(path + 'article.pdf', page.url()).href);
    await tab.close();
    expect(new URL(page.url()).pathname).toBe(path);
  }
});

test('a page without a PDF leaves the browser shortcut alone', async ({ page }) => {
  await page.goto('/missing-page-without-pdf/');
  await expect(page.locator('link[type="application/pdf"]')).toHaveCount(0);
  for (const key of ['metaKey', 'ctrlKey']) {
    expect(await page.evaluate(key => document.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'p', [key]: true, cancelable: true,
    })), key)).toBe(true);
  }
});
