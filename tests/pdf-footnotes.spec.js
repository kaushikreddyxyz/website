import { expect, test } from '@playwright/test';
import { paginateFootnotes } from '../scripts/pdf-footnotes.mjs';

test('print layout reserves room on the citing page and preserves both links', async ({ page }) => {
  await page.setContent(`
    <article class="post">
      <header class="post-header"><h1>Paper</h1></header>
      <div class="post-content" data-article-body>
        <p style="height: 420px">First<a id="r1" data-footnote-ref href="#n1">1</a></p>
        <h2>Second section</h2>
        <p style="height: 330px">Second<a id="r2" data-footnote-ref href="#n2">2</a></p>
        <section data-footnotes><div role="list">
          <div role="listitem" id="n1" style="height: 75px"><a data-footnote-backref href="#r1">1</a>Note one</div>
          <div role="listitem" id="n2" style="height: 75px"><a data-footnote-backref href="#r2">2</a>Note two</div>
        </div></section>
      </div>
    </article>`);
  await page.addStyleTag({ path: 'src/styles/pdf.css' });
  await page.evaluate(paginateFootnotes);
  const sheets = page.locator('.pdf-page');
  await expect(sheets).toHaveCount(2);
  await expect(sheets.last().locator('h2')).toHaveText('Second section');
  for (const sheet of await sheets.all()) {
    const ref = sheet.locator('[data-footnote-ref]');
    const note = sheet.locator(await ref.getAttribute('href'));
    await expect(note.locator('a')).toHaveAttribute('href', '#' + await ref.getAttribute('id'));
    const bounds = await sheet.boundingBox();
    const footer = await note.boundingBox();
    const body = await sheet.locator('p').boundingBox();
    expect(body.y + body.height).toBeLessThan(footer.y);
    expect(footer.y + footer.height).toBeCloseTo(bounds.y + bounds.height, 0);
  }
});

test('short equations and lists stay with the prose that introduces them', async ({ page }) => {
  await page.setContent(`
    <article class="post">
      <header class="post-header"></header>
      <div class="post-content" data-article-body>
        <p style="height: 730px">Previous discussion</p>
        <h2>Definition</h2>
        <p>The result is:</p>
        <div class="katex-display" style="height: 45px">x = y</div>
        <p style="height: 130px">where x is the answer.</p>
        <p style="height: 490px">Discussion</p>
        <p>Limitations:</p>
        <ol style="height: 175px"><li>First point</li></ol>
        <section data-footnotes><div role="list"></div></section>
      </div>
    </article>`);
  await page.addStyleTag({ path: 'src/styles/pdf.css' });
  await page.evaluate(paginateFootnotes);
  const sheets = page.locator('.pdf-page');
  await expect(sheets).toHaveCount(3);
  await expect(sheets.nth(1)).toContainText('Definition');
  await expect(sheets.nth(1)).toContainText('where x');
  await expect(sheets.last()).toContainText('Limitations:');
  await expect(sheets.last()).toContainText('First point');
});

test('figures and standalone images carry their introductions across a page break', async ({ page }) => {
  await page.setContent(`
    <article class="post">
      <header class="post-header"></header>
      <div class="post-content" data-article-body>
        <p style="height: 620px">Previous discussion</p>
        <hr><h2>Results</h2>
        <p>First example:</p>
        <figure style="height: 510px"><figcaption>First chart</figcaption></figure>
        <p>Second example:</p>
        <p><img alt="Second chart" width="150" height="510"></p>
        <section data-footnotes><div role="list"></div></section>
      </div>
    </article>`);
  await page.addStyleTag({ path: 'src/styles/pdf.css' });
  await page.evaluate(paginateFootnotes);
  const sheets = page.locator('.pdf-page');
  await expect(sheets).toHaveCount(3);
  await expect(sheets.nth(1).locator('hr')).toBeHidden();
  await expect(sheets.nth(1).locator('h2')).toHaveText('Results');
  await expect(sheets.nth(1)).toContainText('First example:');
  await expect(sheets.nth(1).locator('figure')).toBeVisible();
  await expect(sheets.last()).toContainText('Second example:');
  await expect(sheets.last().locator('img')).toBeVisible();
});
