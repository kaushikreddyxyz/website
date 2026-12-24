// Generic copy affordance, usable straight from markdown:
//
//   inline:  <span data-copy data-copy-label="email">kr@example.com</span>
//   custom:  <span data-copy="actual payload">displayed text</span>
//   block:   <div data-copy class="copy-block">some content</div>
import { makeCopyButton } from './copy-core';

export function initCopyables(root: ParentNode): void {
  root.querySelectorAll<HTMLElement>('[data-copy]').forEach((el) => {
    if (el.querySelector(':scope > .copy-inline')) return;
    el.classList.add('copyable');
    el.classList.toggle('copy-label', !!el.textContent?.trim());

    const btn = makeCopyButton({
      className: 'copy-inline',
      label: el.dataset.copyLabel,
      // The button contributes no text nodes, so textContent stays clean.
      getPayload: () =>
        el.getAttribute('data-copy') || el.textContent?.trim() || '',
    });

    el.appendChild(btn);
  });
}
