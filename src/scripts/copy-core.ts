import { toast } from './toast';

export const copyIcon = (size: number | string = "1em"): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2.5" ry="2.5"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;

const checkIcon = (size: number): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;

// Commands, links and icon buttons share the same clipboard and toast behavior.
export async function copyText(payload: string, label?: string): Promise<boolean> {
  if (!payload) return false;
  try {
    await navigator.clipboard.writeText(payload);
  } catch {
    toast('Could not copy to the clipboard.');
    return false;
  }
  toast(label ? `Copied ${label}` : 'Copied');
  return true;
}

interface CopyButtonOpts {
  className: string;
  label?: string;
  copiedLabel?: string;
  getPayload: () => string;
}

export function makeCopyButton(opts: CopyButtonOpts): HTMLButtonElement {
  const size = 16;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = opts.className;
  button.title = opts.label ? `Copy ${opts.label}` : 'Copy';
  button.setAttribute('aria-label', button.title);

  let timer: ReturnType<typeof setTimeout>;
  function reset() {
    button.classList.remove('copied');
    button.style.color = '';
    button.innerHTML = copyIcon(size);
  }
  reset();

  button.addEventListener('click', async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const copied = await copyText(opts.getPayload(), opts.copiedLabel ?? opts.label);
    clearTimeout(timer);
    if (!copied) return reset();

    button.style.color = '';
    button.innerHTML = checkIcon(size);
    button.classList.add('copied');
    timer = setTimeout(() => {
      // Keep the checkmark in the accent color until the fade finishes.
      button.style.color = 'var(--accent)';
      button.classList.remove('copied');
      timer = setTimeout(reset, 200);
    }, 2000);
  });

  return button;
}
