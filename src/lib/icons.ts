// Decorative icons. Label the containing link or control for assistive technology.
function icon(id: string, fixedSize?: string): string {
  const size = fixedSize ?? '1em';
  const className = fixedSize ? 'nav-icon' : 'inline-icon';
  return `<svg class="${className}" width="${size}" height="${size}" aria-hidden="true" focusable="false"><use href="/icons/navigation.svg#${id}"></use></svg>`;
}

export const ARROW_RIGHT = icon('arrow-right');
export const CHEVRON_RIGHT = icon('chevron-right');
export const I_CLOSE = icon('x', '1em');
export const I_EXTERNAL = icon('link-external');
export const ARROW_UP = icon('arrow-up');
export const ARROW_DOWN = icon('arrow-down');
export const CHEVRONS_UP_DOWN = icon('chevrons-up-down');
export const K_RETURN = icon('corner-down-left', '11');
export const K_TAB = icon('arrow-right-to-line', '11');
