// Section links: clicking a heading copies its deep link and updates the
// URL hash (no jump, no inline decoration — feedback is the standard
// bottom-right toast). Arriving on any hash flashes the target.
import { copyText } from './copy-core';

// The outline and copyable headings share the same section boundaries.
// GFM also generates a hidden heading to label the endnotes.
export function isSectionHeading(tag: string, id: string): boolean {
  return /^h[2-6]$/i.test(tag) && !!id && id !== 'footnote-label';
}

function flash(el: Element): void {
  el.classList.remove('flash-target');
  void (el as HTMLElement).offsetWidth;
  el.classList.add('flash-target');
  setTimeout(() => el.classList.remove('flash-target'), 1800);
}

export function copySectionLink(hash: string): void {
  const url = `${location.origin}${location.pathname}#${hash}`;
  history.replaceState(null, '', `#${hash}`);
  copyText(url, 'link');
}

export function initAnchors(content: HTMLElement): void {
  for (const heading of content.querySelectorAll('[id]')) {
    if (!isSectionHeading(heading.localName, heading.id)) continue;
    heading.classList.add('anchorable');
    heading.setAttribute('title', 'Click to copy a link to this section');
    heading.addEventListener('click', (event) => {
      if (event.defaultPrevented || (event.target as Element).closest('a, button')) return;
      copySectionLink(heading.id);
    });
  }

  if (location.hash) {
    let id = location.hash.slice(1);
    try { id = decodeURIComponent(id); } catch { /* A literal % is valid in an HTML ID. */ }
    const el = document.getElementById(id);
    // Footnote references use the same :target styling on arrival and return.
    if (el && !el.matches('[data-footnote-ref]')) setTimeout(() => flash(el), 200);
  }
}
