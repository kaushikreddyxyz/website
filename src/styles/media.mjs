// Shared by matchMedia and PostCSS. Keep width-only title changes separate
// from touch controls, which also apply on a wide tablet.
const searchLimit = 560;
const outlineStart = 66;
export const compactControls = '(max-width: 640px), (pointer: coarse)';
export const narrowSearchQuery = `(max-width: ${searchLimit}px)`;
export const wideOutline = `(min-width: ${outlineStart}rem)`;

// Keep the original fractional boundaries when zooming. A 560.5px viewport
// has view choices but hasn't reached the tablet spacing rule at 561px.
export const media = {
  '(--compact-controls)': compactControls,
  '(--narrow-search)': narrowSearchQuery,
  '(--search-with-views)': `(width > ${searchLimit}px)`,
  '(--tablet-search)': `(min-width: ${searchLimit + 1}px) and (max-width: 800px)`,
  '(--wide-outline)': wideOutline,
  '(--mobile-outline)': `(max-width: ${outlineStart - 0.001}rem)`,
};
