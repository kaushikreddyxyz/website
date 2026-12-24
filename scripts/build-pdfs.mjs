// Print the static page at its canonical URL so relative links work in the
// PDF. Intercept every request locally, including the site's fonts and images.
import { readFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { chromium } from "@playwright/test";
import { CAL_URL } from "../src/lib/site-actions.mjs";
import { preparePrint } from "./print-page.mjs";
import { paginateFootnotes } from "./pdf-footnotes.mjs";

const dist = resolve("dist");
function assetPath(pathname) {
  const path = resolve(dist, "." + decodeURIComponent(pathname));
  if (!path.startsWith(dist + sep)) throw new Error(`Invalid asset path: ${pathname}`);
  return path;
}

async function printPage(page, url, posts) {
  const file = assetPath(new URL("index.html", url).pathname);
  const html = await readFile(file, "utf8");
  await page.route(url, route => route.fulfill({
    body: html, contentType: "text/html",
    headers: { "Content-Security-Policy": "script-src 'none'; frame-src 'none'" },
  }), { times: 1 });
  await page.goto(url);
  const pdf = page.locator('.pdf-link a:not([data-generated])');
  if (await pdf.count()) {
    const custom = new URL(await pdf.getAttribute("href"), url);
    if (custom.origin === new URL(url).origin) {
      const bytes = await readFile(assetPath(custom.pathname));
      if (bytes.toString("ascii", 0, 5) !== "%PDF-") throw new Error(`Invalid PDF: ${custom.href}`);
    }
    console.log("Custom PDF:", custom.href);
    return;
  }

  await page.addStyleTag({ path: "src/styles/pdf.css" });
  const directory = await page.locator(".search-page").count()
    ? posts.map(({ title, url }) => ({ title, url })) : [];
  await page.evaluate(preparePrint, { calendar: CAL_URL, directory });
  await page.evaluate(paginateFootnotes);
  await page.pdf({
    path: join(dirname(file), "article.pdf"),
    preferCSSPageSize: true, printBackground: true, tagged: true, outline: true,
  });
  console.log("Printed", new URL("article.pdf", url).pathname);
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.emulateMedia({ media: "print" });
  await page.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== new URL(page.url()).origin ||
        !["stylesheet", "font", "image"].includes(request.resourceType())) return route.abort();
    await route.fulfill({ path: assetPath(url.pathname) }).catch(() => route.abort());
  });
  // Use the public route list, excluding private assets and iframe variants.
  const { posts } = JSON.parse(await readFile(join(dist, "catalog.json"), "utf8"));
  const routes = JSON.parse(await readFile(join(dist, "embed-catalog.json"), "utf8"));
  const origin = new URL(posts[0].url).origin;
  const requested = process.argv.slice(2);
  const paths = requested.length ? requested : Object.keys(routes);
  for (const path of paths) {
    const url = new URL(path, origin);
    if (!url.pathname.endsWith("/")) url.pathname += "/";
    if (url.origin !== origin || url.search || url.hash || !Object.hasOwn(routes, url.pathname)) {
      throw new Error("Expected a public site page: " + path);
    }
    await printPage(page, url.href, posts);
  }
} finally {
  await browser.close();
}
