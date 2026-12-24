import { appleKeyboard } from './keyboard';

// The visible export may point at an author's own PDF. Other public pages
// advertise their built copy in the head. Leave native print alone without one.
const link = document.querySelector<HTMLAnchorElement>('.pdf-link a[href]') ??
  document.querySelector<HTMLLinkElement>('link[rel="alternate"][type="application/pdf"]');

export const openPagePDF = link && (() => { window.open(link.href, '_blank', 'noopener'); });

export function initPagePDF(): void {
  if (!openPagePDF) return;
  if (link instanceof HTMLAnchorElement) {
    link.setAttribute('aria-keyshortcuts', appleKeyboard ? 'Meta+P' : 'Control+P');
    link.title = `Open PDF in a new tab (${appleKeyboard ? '⌘P' : 'Ctrl+P'})`;
  }
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || event.key.toLowerCase() !== 'p' ||
        event.metaKey === event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (!event.repeat) openPagePDF();
  });
}
