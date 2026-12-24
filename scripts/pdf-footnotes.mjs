// Runs in the print page, after fonts, images and equations have settled.
// Chromium doesn't reserve space for footnotes. Pack the actual DOM blocks
// together with the notes they cite, retaining the original anchors both ways.
export function paginateFootnotes() {
  const content = document.querySelector("[data-article-body]");
  const article = content.closest("article");
  const endnotes = content.querySelector("section[data-footnotes]");
  if (!endnotes) return;
  const noteList = endnotes.querySelector(':scope > [role="list"]');
  const notes = new Map([...noteList.children].map(note => [note.id, note]));
  endnotes.remove();
  const blocks = [...content.children];
  // Measure before detaching. Keep short, related pairs together without
  // forcing a long list or a tall display onto a single sheet.
  const keepWithNext = new Set(blocks.filter((block, i) => {
    const next = blocks[i + 1];
    if (!next) return false;
    const explainsMath = block.matches(".katex-display") && next.matches("p") && /^where\b/i.test(next.textContent.trim());
    const figure = next.matches("figure, p:has(> img:only-child)");
    const leadIn = block.matches("p") && block.textContent.trimEnd().endsWith(":") &&
      (figure || next.matches("ol,ul,.katex-display"));
    if (!explainsMath && !leadIn) return false;
    const last = next.matches(".katex-display") && /^where\b/i.test(blocks[i + 2]?.textContent.trim() ?? "")
      ? blocks[i + 2] : next;
    // A figure must fit as a unit anyway. Allow its lead-in to share the
    // sheet even for tall illustrations, leaving room for a heading.
    return last.getBoundingClientRect().bottom - block.getBoundingClientRect().top < (figure ? 820 : 450);
  }));
  const header = article.querySelector(".post-header");
  article.replaceChildren();

  function newPage() {
    const sheet = document.createElement("div");
    sheet.className = "pdf-page";
    const body = content.cloneNode(false);
    const footer = endnotes.cloneNode(false);
    const list = noteList.cloneNode(false);
    footer.removeAttribute("aria-labelledby");
    footer.setAttribute("aria-label", "Footnotes");
    footer.append(list);
    body.append(footer);
    sheet.append(body);
    article.append(sheet);
    return { sheet, body, footer, list };
  }

  let page = newPage();
  page.sheet.prepend(header);

  function addNotes(block) {
    for (const ref of block.querySelectorAll("a[data-footnote-ref]")) {
      const note = notes.get(ref.hash.slice(1));
      if (!note || page.list.contains(note)) continue;
      page.list.append(note);
      addNotes(note);
    }
  }

  function bodyLimit() {
    return page.list.childElementCount
      ? page.footer.getBoundingClientRect().top - 12
      : page.sheet.getBoundingClientRect().bottom;
  }

  function fits() {
    return page.footer.previousElementSibling.getBoundingClientRect().bottom <= bodyLimit();
  }

  // Treat headings and rules as part of the following block. For long code
  // listings, break only between highlighted source lines.
  const group = [];
  for (const block of blocks) {
    group.push(block);
    if (keepWithNext.has(block) || (block.matches("h1,h2,h3,h4,h5,h6,hr,.pdf-summary") && block !== blocks.at(-1))) continue;
    const oldCount = page.list.childElementCount;
    page.footer.before(...group);
    group.forEach(addNotes);
    if (!fits() && block.matches("pre")) {
      const code = block.querySelector("code");
      const lines = [...block.querySelectorAll("code > .line")];
      if (lines.length > 1) {
        const limit = bodyLimit();
        const cut = lines.findIndex(line => line.getBoundingClientRect().bottom + 16 > limit);
        if (cut >= 4 && lines.length - cut >= 2) {
          const rest = block.cloneNode(false);
          const tail = code.cloneNode(false);
          const range = document.createRange();
          range.setStartBefore(lines[cut]);
          range.setEnd(code, code.childNodes.length);
          tail.append(range.extractContents());
          rest.append(tail);
          if (code.lastChild?.nodeType === Node.TEXT_NODE && !code.lastChild.textContent.trim()) code.lastChild.remove();
          blocks.splice(blocks.indexOf(block) + 1, 0, rest);
        }
      }
    }
    if (!fits()) {
      const moved = [...page.list.children].slice(oldCount);
      group.forEach(el => el.remove());
      moved.forEach(note => note.remove());
      if (page.body.childElementCount > 1 || page.sheet.contains(header)) page = newPage();
      page.footer.before(...group);
      page.list.append(...moved);
      if (!fits()) {
        // Let native pagination split oversized displays and listings that
        // have no footnotes. Never silently clip or detach a citation.
        if (moved.length) throw new Error(`Footnoted block exceeds one page: ${block.textContent.slice(0, 60)}`);
        page.sheet.classList.add("pdf-flow");
        if (block !== blocks.at(-1)) page = newPage();
      }
    }
    group.length = 0;
  }
  for (const footer of article.querySelectorAll("section[data-footnotes]")) {
    if (!footer.querySelector('[role="listitem"]')) footer.remove();
  }
}
