import { makeCopyButton } from './copy-core';

// The button lives in a sticky rail so it rides along as the reader
// scrolls down a tall block, instead of being pinned to the block's top.
function createRail(button: HTMLElement): HTMLDivElement {
  const rail = document.createElement('div');
  rail.className = 'copy-rail';
  rail.appendChild(button);
  return rail;
}

export function initCopyButtons(content: HTMLElement) {
  content.querySelectorAll('pre').forEach((pre) => {
    let wrapper = pre.closest('.code-wrapper');
    if (!wrapper) {
      wrapper = document.createElement('div');
      wrapper.className = 'code-wrapper';
      pre.replaceWith(wrapper);
      wrapper.append(pre);
    }
    if (wrapper.querySelector(':scope > .copy-rail')) return;

    const button = makeCopyButton({
      className: 'copy-button',
      label: 'code',
      getPayload: () =>
        pre.querySelector('code')?.textContent || pre.textContent || '',
    });

    wrapper.prepend(createRail(button));
  });

  content.querySelectorAll('.katex-display').forEach((mathBlock) => {
    if (mathBlock.querySelector('.copy-button-math')) return;

    const button = makeCopyButton({
      className: 'copy-button copy-button-math',
      label: 'equation',
      copiedLabel: 'LaTeX',
      getPayload: () =>
        mathBlock.querySelector('annotation[encoding="application/x-tex"]')
          ?.textContent || '',
    });

    mathBlock.insertBefore(createRail(button), mathBlock.firstChild);
  });
}
