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

function copyPermalink(fragment: string): void {
  // Keep view preferences (e.g. the preview theme) out of shared URLs.
  void copyText(location.origin + location.pathname + fragment, 'link');
}

export function copyNoteLink(id: string): void {
  const fragment = '#' + encodeURIComponent(id);
  history.replaceState(history.state, '', fragment);
  copyPermalink(fragment);
}

export function initAnchors(content: HTMLElement): void {
  for (const heading of content.querySelectorAll('h2[id], h3[id], h4[id], h5[id], h6[id]')) {
    if (!isSectionHeading(heading.localName, heading.id)) continue;
    const link = document.createElement('a');
    link.className = 'icon-link section-link';
    link.href = '#' + encodeURIComponent(heading.id);
    link.title = 'Jump to this section and copy its link';
    link.setAttribute('aria-label', `Jump to ${heading.textContent?.trim()} and copy link`);
    // Native fragment navigation handles scrolling, history and modified clicks.
    link.addEventListener('click', event => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
          event.altKey || event.shiftKey) return;
      copyPermalink(link.hash);
    });
    heading.classList.add('anchorable');
    heading.append(link);
  }

  if (location.hash) {
    let id = location.hash.slice(1);
    try { id = decodeURIComponent(id); } catch { /* A literal % is valid in an HTML ID. */ }
    const el = document.getElementById(id);
    // Footnote references use the same :target styling on arrival and return.
    if (el && !el.matches('[data-footnote-ref]')) setTimeout(() => flash(el), 200);
  }
}
