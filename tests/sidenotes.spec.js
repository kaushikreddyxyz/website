import { expect, test } from '@playwright/test';

const transparent = 'rgba(0, 0, 0, 0)';

async function expectPlainMarker(marker) {
  await expect(marker).toHaveCSS('background-color', transparent);
  await expect(marker).toHaveCSS('border-bottom-color', transparent);
  await expect(marker).toHaveCSS('color', await marker.evaluate(el => getComputedStyle(el.parentElement).color));
}

async function expectMarkerRule(marker) {
  await expect(marker).toHaveCSS('border-bottom-width', '2px');
  await expect(marker).toHaveCSS('border-bottom-color', 'rgb(42, 122, 87)');
  await expect(marker).not.toHaveCSS('background-color', transparent);
}

async function expectNoteDestination(marker) {
  await expect(marker).toBeInViewport();
  await expect(marker).toHaveCSS('text-decoration-line', 'none');
  await expect(marker).not.toHaveCSS('outline-style', 'auto');
  await expect(marker).toHaveCSS('animation-name', 'flashTarget');
  await expect(marker).toHaveCSS('border-bottom-color', transparent);
}

for (const width of [390, 1440]) {
  test(`individual footnote links land on the visible note at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 });
    const path = '/blog/localizing-factual-recall/';
    for (const [id, phrase] of [['tracing-passes', 'Gaussian noise'], ['memit', 'Mass-Editing Memory']]) {
      const hash = '#user-content-fn-' + id;
      await page.goto(path + hash);
      const target = page.locator(hash);
      await expect(target).toHaveCount(1);
      await expect(target).toBeInViewport();
      await expect(target).toContainText(phrase);
    }
  });
}

test('hover and focus pair each margin note with its own reference', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/blog/stress-test/');
  const repeated = page.locator('a[data-footnote-ref][id^="user-content-fnref-reused"]');
  const marker = repeated.nth(1);
  await expect(marker).toHaveAttribute('aria-details', /.+/);
  const note = page.locator('#' + await marker.getAttribute('aria-details'));
  await expect(note).toBeVisible();
  const number = note.getByRole('link', { name: /Copy link to footnote/ });
  await expect(number).toHaveCSS('background-color', transparent);
  await expect(number).toHaveCSS('border-inline-start-color', transparent);
  const height = await note.evaluate(el => el.offsetHeight);
  await expectPlainMarker(marker);
  const markerHeight = await marker.evaluate(el => el.getBoundingClientRect().height);

  await marker.hover();
  await expectMarkerRule(marker);
  expect(await marker.evaluate(el => el.getBoundingClientRect().height)).toBe(markerHeight);
  await expect(note).toHaveAttribute('data-note-active', '');
  await expect(repeated.first()).not.toHaveAttribute('data-note-active', '');
  await expect(number).not.toHaveCSS('background-color', transparent);
  await expect(note).toHaveCSS('background-color', transparent);
  expect(await note.evaluate(el => getComputedStyle(el, '::before').content)).toBe('none');
  expect(await note.evaluate(el => el.offsetHeight)).toBe(height);

  await page.mouse.move(0, 0);
  await expect(note).not.toHaveAttribute('data-note-active', '');
  await expectPlainMarker(marker);
  await expect(number).toHaveCSS('background-color', transparent);
  await note.hover();
  await expect(marker).toHaveAttribute('data-note-active', '');
  await expectMarkerRule(marker);
  await expectPlainMarker(repeated.first());
  await number.hover();
  await expectMarkerRule(marker);
  await expect(number).toHaveCSS('background-image', 'none');
  await expect(number).not.toHaveCSS('background-color', transparent);
  await expect(number).toHaveCSS('text-decoration-line', 'none');
  await expect(number).toHaveCSS('border-bottom-width', '0px');
  await expect(marker).toHaveCSS('background-color', await number.evaluate(el => getComputedStyle(el).backgroundColor));
  await number.click();
  await page.mouse.move(0, 0);
  await expectPlainMarker(marker);
  await expect(number).toHaveCSS('background-color', transparent);
  await page.keyboard.press('Tab');
  await number.focus();
  await expect(number).toBeFocused();
  await expect(marker).toHaveAttribute('data-note-active', '');
  await marker.focus();
  await expect(marker).toHaveCSS('outline-style', 'solid');
  await expect(marker).toHaveCSS('outline-color', 'rgb(42, 122, 87)');
  await expect(note).toHaveAttribute('data-note-active', '');
  await page.locator('.site-name').focus();
  await expect(note).not.toHaveAttribute('data-note-active', '');
});

function markerStyle(marker) {
  return marker.evaluate(el => {
    const { color, fontSize, borderBottom, backgroundColor } = getComputedStyle(el);
    return { color, fontSize, borderBottom, backgroundColor };
  });
}

test('inline footnote markers match desktop at rest and on hover', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/blog/localizing-factual-recall/');
  const marker = page.locator('a[data-footnote-ref]').first();
  const style = () => markerStyle(marker);
  await expect(marker).toHaveAttribute('aria-details', /.+/);
  await expectPlainMarker(marker);
  const resting = await style();
  await marker.hover();
  await expectMarkerRule(marker);
  const hovered = await style();
  expect(hovered.fontSize).toBe(resting.fontSize);
  await page.mouse.move(0, 0);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(marker).toHaveAttribute('aria-expanded', 'false');
  await expect.poll(style).toEqual(resting);
  await marker.hover();
  await expect.poll(style).toEqual(hovered);
  await marker.click();
  await page.mouse.move(0, 0);
  await expect(marker).toHaveAttribute('aria-expanded', 'true');
  await expect.poll(style).toEqual(hovered);
  await marker.press('Escape');
  await expect.poll(style).toEqual(resting);
});

test('number chiplets match across the sidenote rail and endnote list', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.goto('/blog/stress-test/');
  const rail = page.locator('.sidenote-rail');
  const markers = rail.locator('.sidenote-number');
  const list = page.locator('section[data-footnotes]');
  await expect(markers.first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const metrics = el => {
    const style = getComputedStyle(el);
    const box = el.getBoundingClientRect();
    return {
      number: el.textContent,
      width: Math.round(box.width), height: Math.round(box.height),
      font: style.fontFamily, size: style.fontSize,
      ruleWidth: style.borderInlineStartWidth, stretch: getComputedStyle(el.firstElementChild).scale,
    };
  };
  const count = await markers.count();
  expect(count).toBeGreaterThanOrEqual(100);
  const numbers = [0, 9, 99];
  const side = await Promise.all(numbers.map(i => markers.nth(i).evaluate(metrics)));
  expect(side[0].width).toBeLessThan(side[1].width);
  expect(side[1].width).toBeLessThan(side[2].width);
  const last = await rail.locator('.sidenote').last().boundingBox();
  expect(last.x + last.width).toBeLessThan(1200);

  await page.setViewportSize({ width: 1150, height: 900 });
  await expect(list).toBeVisible();
  await expect(markers.first()).toBeHidden();
  const end = await Promise.all(numbers.map(i => list.locator('a[data-footnote-backref]').nth(i).evaluate(metrics)));
  expect(side).toEqual(end);

  await page.setViewportSize({ width: 1200, height: 900 });
  await expect(list).toBeHidden();
  await expect(markers.first()).toBeVisible();
  await expect(markers).toHaveCount(count);
});

test.describe('with JavaScript disabled', () => {
  test.use({ javaScriptEnabled: false });

  test('endnote return links provide the only numbers when styles are stripped', async ({ page }) => {
    await page.goto('/blog/stress-test/');
    await page.evaluate(() => { for (const sheet of document.styleSheets) sheet.disabled = true; });
    const notes = page.locator('[data-footnotes] > [role="list"] > [role="listitem"]');
    const references = await page.locator('[data-footnote-ref]').allTextContents();
    expect(references.length).toBeGreaterThan(0);
    expect(await notes.evaluateAll(rows => rows.filter(row =>
      getComputedStyle(row).display === 'list-item'
    ).map(row => row.id))).toEqual([]);
    expect(await notes.locator(':scope > [data-footnote-backref]').allTextContents()).toEqual(references);
  });

  test('the leading numbered chip returns to the marker with the keyboard', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 812 });
    await page.goto('/blog/localizing-factual-recall/');
    const marker = page.locator('a[data-footnote-ref]').first();
    const target = await marker.getAttribute('href');
    const back = '#' + await marker.getAttribute('id');
    await marker.click();
    await expect(page).toHaveURL(url => url.hash === target);
    const chip = page.locator(target + ' > a:first-child[data-footnote-backref]');
    await expect(chip).toHaveText(await marker.innerText());
    await chip.press('Enter');
    await expect(page).toHaveURL(url => url.hash === back);
  });
});

test.describe('touch footnotes', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test('a marker stays highlighted only while its inline note is open', async ({ page }) => {
    await page.goto('/blog/localizing-factual-recall/');
    const marker = page.locator('a[data-footnote-ref]').first();
    const style = () => markerStyle(marker);
    await expectPlainMarker(marker);
    const initial = await style();
    await marker.tap();
    await expect(marker).toHaveAttribute('aria-expanded', 'true');
    await expectMarkerRule(marker);
    expect(await style()).toMatchObject({ color: initial.color, fontSize: initial.fontSize });
    await marker.tap();
    await expect.poll(style).toEqual(initial);
    await marker.tap();
    await expectMarkerRule(marker);
    await page.getByRole('button', { name: 'Close footnote 1' }).tap();
    await expect.poll(style).toEqual(initial);
  });
});

test('copy controls work in inline and margin copies of the same footnote', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 812 });
  await page.addInitScript(() => {
    window.copies = [];
    Object.defineProperty(navigator, 'clipboard', { value: {
      writeText: async text => { window.copies.push(text); },
    } });
  });
  await page.route('**/blog/localizing-factual-recall/', async route => {
    const response = await route.fetch();
    const body = (await response.text()).replace(/<[^>]+class="footnote-body"[^>]*>/,
      '$&<span data-copy="value" data-copy-label="sample">Sample</span><pre>example</pre>');
    await route.fulfill({ response, body });
  });
  await page.goto('/blog/localizing-factual-recall/');
  await page.locator('a[data-footnote-ref]').first().click();
  for (const selector of ['.inline-note', '.sidenote']) {
    if (selector === '.sidenote') await page.setViewportSize({ width: 1440, height: 812 });
    const note = page.locator(selector).first();
    await note.getByRole('button', { name: 'Copy sample' }).click();
    await note.getByRole('button', { name: 'Copy code' }).click();
  }
  expect(await page.evaluate(() => window.copies)).toEqual(['value', 'example', 'value', 'example']);
});

test('a phone tap expands the complete note after its paragraph without jumping', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/blog/localizing-factual-recall/');
  const marker = page.locator('a[data-footnote-ref]').first();
  const target = page.locator(await marker.getAttribute('href'));
  const note = page.locator('p:has(a[data-footnote-ref]) + .inline-note');
  await page.evaluate(() => document.fonts.ready);
  await marker.evaluate(el => el.scrollIntoView({ block: 'center' }));
  const initial = await marker.boundingBox();
  await marker.click();
  await expect(marker).toHaveAttribute('aria-expanded', 'true');
  await expect(note.locator('.footnote-body')).toHaveText(await target.locator('.footnote-body').innerText());
  await expect(note).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(note.locator('.inline-note-number')).toHaveCSS('border-inline-start-color', 'rgb(42, 122, 87)');
  await expect(note.locator('.inline-note-number')).not.toHaveCSS('background-color', transparent);
  await expect(target).toBeVisible();
  await expect(page).toHaveURL(/localizing-factual-recall\/$/);
  expect((await marker.boundingBox()).y).toBeCloseTo(initial.y, 0);
  const close = note.getByRole('button', { name: 'Close footnote 1' });
  await expect(close.locator('svg use')).toHaveAttribute('href', '/icons/navigation.svg#x');
  await close.hover();
  await expect(close).toHaveCSS('color', 'rgb(101, 101, 101)');
  expect((await close.boundingBox()).width).toBeGreaterThanOrEqual(44);
  await close.click();
  await expect(note).toHaveCount(0);
  await expect(marker).toBeFocused();
  await marker.press('Enter');
  await expect(note).toBeVisible();
  await marker.press('Enter');
  await expect(note).toHaveCount(0);
  await marker.press('Enter');
  await marker.press('Escape');
  await expect(note).toHaveCount(0);
  await expect(marker).toBeFocused();
  await marker.press('Enter');
  await close.focus();
  await expect(close).toHaveCSS('color', 'rgb(101, 101, 101)');
  await expect(close).toHaveCSS('outline-color', 'rgb(42, 122, 87)');
  await expect(close).toHaveCSS('outline-style', 'solid');
  await expect(close).toHaveCSS('outline-width', '2px');
  await close.press('Escape');
  await expect(note).toHaveCount(0);
  await expect(marker).toBeFocused();
});

test('each reference in a paragraph can expand independently until the margin rail fits', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 900 });
  await page.goto('/blog/stress-test/');
  const first = page.locator('#user-content-fnref-claim-a');
  const second = page.locator('#user-content-fnref-claim-b');
  await expect(first).toHaveAttribute('aria-expanded', 'false');
  await first.click();
  await expect(first).toHaveAttribute('aria-expanded', 'true');
  await second.click();
  await expect(page.locator('.inline-note')).toHaveCount(2);
  await expectMarkerRule(first);
  await first.click();
  await expect(page.locator('.inline-note')).toHaveCount(1);
  await expect(second).toHaveAttribute('aria-expanded', 'true');
  await expectMarkerRule(second);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator('.inline-note')).toHaveCount(0);
  await expect(second).not.toHaveAttribute('aria-expanded');
  await expect(second).toHaveAttribute('aria-details', /.+/);
});

test('clicking an endnote returns to its marker and double-clicking selects text', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 812 });
  await page.goto('/blog/localizing-factual-recall/');
  const marker = page.locator('a[data-footnote-ref]').first();
  const target = await marker.getAttribute('href');
  const back = '#' + await marker.getAttribute('id');
  await expect(page.locator('.sidenote').first()).toBeHidden();
  await page.goto(page.url() + target);
  await expect(page).toHaveURL(url => url.hash === target);
  const word = page.locator(target).getByText('Circuits', { exact: true });
  await page.clock.install();
  await word.dblclick();
  await page.clock.fastForward(1000);
  await expect(page).toHaveURL(url => url.hash === target);
  expect(await page.evaluate(() => window.getSelection().toString().trim())).toBe('Circuits');
  await page.evaluate(() => window.getSelection().removeAllRanges());
  await page.locator(target + ' .footnote-body').click();
  await page.clock.fastForward(1000);
  await expect(page).toHaveURL(url => url.hash === back);
  await expect(marker).toBeFocused();
  await expectNoteDestination(marker);
});

test('the marker and sidenote number copy the reference link while the body stays selectable', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    window.copiedNoteLinks = [];
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async text => { window.copiedNoteLinks.push(text); } },
    });
  });
  await page.goto('/blog/localizing-factual-recall/');
  const marker = page.locator('a[data-footnote-ref]').first();
  await expect(marker).toHaveAttribute('aria-details', /.+/);
  const note = page.locator('#' + await marker.getAttribute('aria-details'));
  const url = page.url() + '#' + await marker.getAttribute('id');
  await marker.click();
  await note.getByRole('link', { name: /Copy link to footnote/ }).click();
  await expect.poll(() => page.evaluate(() => window.copiedNoteLinks)).toEqual([url, url]);
  await note.getByText('Circuits', { exact: true }).dblclick();
  await expect.poll(() => page.evaluate(() => window.getSelection().toString().trim())).toBe('Circuits');
  expect(await page.evaluate(() => window.copiedNoteLinks)).toEqual([url, url]);
  const tab = await page.context().newPage();
  await tab.setViewportSize({ width: 1440, height: 900 });
  await tab.goto(await page.evaluate(() => window.copiedNoteLinks[1]));
  const destination = tab.locator('a[data-footnote-ref]:target');
  await expect(destination).toHaveAttribute('aria-details', /.+/);
  await expectNoteDestination(destination);
  await destination.evaluate(el => el.getAnimations().forEach(animation => animation.finish()));
  await expectPlainMarker(destination);
  await tab.close();
});

test('each citation has its own number and returns to its own occurrence', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 812 });
  await page.goto('/blog/stress-test/');
  const markers = page.locator('sup > a[data-footnote-ref]');
  const numbers = await markers.allTextContents();
  expect(numbers).toEqual(numbers.map((_, i) => String(i + 1)));
  await expect(page.locator('[data-footnotes] > [role="list"] > [role="listitem"]')).toHaveCount(numbers.length);
  const occurrences = page.locator('a[data-footnote-ref][id^="user-content-fnref-reused"]');
  const ids = await occurrences.evaluateAll(links => links.map(link => link.hash));
  expect(new Set(ids).size).toBe(ids.length);
  const firstBody = await page.locator(ids[0] + ' .footnote-body').innerText();
  await expect(page.locator(ids[1] + ' .footnote-body')).toHaveText('Ibid.');
  await expect(page.locator(ids[2] + ' .footnote-body')).toHaveText(firstBody);
  const chip = page.locator(ids[1] + ' > a[data-footnote-backref]');
  await expect(chip).toHaveText(await occurrences.nth(1).innerText());
  await expect(chip).toHaveCSS('background-color', transparent);
  await expect(chip).toHaveCSS('border-inline-start-color', transparent);
  await chip.hover();
  await expect(chip).not.toHaveCSS('background-color', transparent);
  await expect(chip).toHaveCSS('border-inline-start-color', 'rgb(42, 122, 87)');
  await expect(chip).toHaveCSS('text-decoration-line', 'none');
  await expect(chip).toHaveAttribute('title', /Return to reference/);
  await chip.click();
  await expect(page).toHaveURL(url => url.hash === '#user-content-fnref-reused-2');
  await expectNoteDestination(occurrences.nth(1));
});

test('embedded links in endnotes keep their own destination', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 812 });
  await page.route('https://example.com/**', route => route.fulfill({ body: 'Linked page' }));
  await page.goto('/blog/stress-test/#user-content-fn-dense-link');
  const link = page.locator('#user-content-fn-dense-link .footnote-body a').first();
  const href = await link.getAttribute('href');
  await link.click();
  await expect(page).toHaveURL(href);
});
