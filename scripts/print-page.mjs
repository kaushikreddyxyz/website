// Executed in an isolated print document, never on the reader's page.
export async function preparePrint({ calendar, directory }) {
  const main = document.querySelector("main");
  const title = main.querySelector("h1");
  const source = document.createElement("a");
  source.href = location.href;
  source.className = "link-target";
  source.append(...title.childNodes);
  title.append(source);

  const header = document.createElement("header");
  header.className = "post-header";
  const meta = document.createElement("div");
  meta.className = "pdf-meta";
  const date = main.querySelector(".post-kicker time, .page-updated");
  const code = main.querySelector(".article-links > a");
  if (date) meta.append(date);
  if (code) meta.append(code);
  if (meta.childElementCount) header.append(meta);
  header.append(title);
  const credits = main.querySelector(".paper-byline");
  const author = document.querySelector('meta[name="author"]')?.content;
  if (credits) {
    header.append(credits);
  } else if (author) {
    const byline = document.createElement("div");
    byline.className = "paper-authors";
    byline.textContent = author;
    header.append(byline);
  }

  const article = document.createElement("article");
  article.className = "post";
  const content = main.querySelector("[data-article-body], .page-content") ?? document.createElement("div");
  if (!content.isConnected) {
    // Index pages keep the actual links, dates and descriptions. Interactive
    // search has no results at build time, so provide a linked page index.
    if (main.querySelector(".search-page")) {
      const online = document.createElement("a");
      online.href = location.href;
      online.textContent = "Search online";
      const list = document.createElement("ul");
      for (const doc of directory) {
        const item = document.createElement("li");
        const link = document.createElement("a");
        link.href = doc.url;
        link.textContent = doc.title;
        item.append(link);
        list.append(item);
      }
      content.append(online, list);
    } else {
      const home = main.querySelector(".home-main");
      if (home) {
        const portrait = main.querySelector(".portrait");
        if (portrait) content.append(portrait);
        const booking = home.querySelector("[data-open-calendar]");
        if (booking) {
          const link = document.createElement("a");
          link.href = calendar;
          link.className = "link-target";
          link.append(...booking.childNodes);
          booking.replaceWith(link);
        }
      }
      const body = home ?? main.querySelector(".blog-list") ?? main;
      content.append(...body.childNodes);
    }
  }
  content.classList.add("post-content");
  content.dataset.articleBody = "";
  article.append(header, content);
  document.body.replaceChildren(article);
  document.documentElement.dataset.prosePreview = "print";
  for (const el of content.querySelectorAll(".sort-controls, .home-theme, .summary-chevron")) el.remove();

  // Named accordions close their siblings when opened. Unwrap each disclosure
  // so nested answers paginate like regular text, even without JavaScript.
  for (const details of content.querySelectorAll("details")) {
    const summary = details.querySelector(":scope > summary");
    const label = document.createElement("div");
    if (details.id) label.id = details.id;
    if (summary) {
      label.className = "pdf-summary";
      if (summary.id) {
        const target = document.createElement("span");
        target.id = summary.id;
        label.append(target);
      }
      label.append(...summary.childNodes);
      summary.remove();
    }
    details.replaceWith(label, ...details.childNodes);
  }
  for (const media of content.querySelectorAll("video, iframe, audio")) {
    const link = document.createElement("a");
    link.href = media.src || media.querySelector("source")?.src || location.href;
    link.textContent = media.title || (media.matches("audio") ? "Listen online" : "Watch online");
    (media.closest(".embed-video") || media).replaceWith(link);
  }
  await Promise.all([...document.images].map(async image => {
    image.loading = "eager";
    await image.decode().catch(() => { throw new Error("Could not print image: " + image.src); });
  }));
  await document.fonts.ready;
  for (const font of document.fonts) {
    if (font.status === "error") throw new Error("Failed to load " + font.family);
  }

  // Fit exceptional equations (including tall matrices) to the printable
  // area. Keep KaTeX text and vectors intact instead of taking screenshots.
  for (const math of article.querySelectorAll(".katex")) {
    const width = math.parentElement.clientWidth || article.clientWidth;
    // Explicit KaTeX line breaks can straddle pages. Size each line to
    // fit, leaving room for an accompanying heading.
    const lines = math.querySelectorAll(".katex-html > .newline").length + 1;
    const height = lines === 1 ? math.scrollHeight : Math.max(
      ...[...math.querySelectorAll(".katex-html > .base")].map(base => base.offsetHeight)
    );
    const scale = Math.min(1, width / math.scrollWidth, 820 / height);
    if (scale < 1) math.style.zoom = scale * 0.99;
  }
}
