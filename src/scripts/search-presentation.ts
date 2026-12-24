import { CHEVRON_RIGHT, I_CLOSE, I_EXTERNAL } from '../lib/icons';
import { formatPageCount } from '../lib/format';
import { cancelSearch, index, indexLoadFailed, isStrongMatch, retrySearch, smartResults } from '../lib/search-engine';
import { filteredEntries, type Entry, type Result } from '../lib/search-matching';
import { chipLabel, type Chip } from './search-controls';

export function formatMatchCount(count: number): string {
  return `${count} ${count === 1 ? 'match' : 'matches'}`;
}

export function semanticIndicator(hit: Result): string {
  // A weak keyword hit stays in the list on the strength of its literal match.
  if (hit.source !== 'cloud' || hit.conf === null || (hit.keyword && !isStrongMatch(hit))) return '';
  const percent = Math.round(hit.conf * 100);
  const label = percent === 100 ? '>99%' : `${percent}%`;
  const tooltip = 'Estimated semantic relevance';
  return `<span class="search-result-score" role="img" title="${tooltip}"
    aria-label="${tooltip} ${percent === 100 ? 'over 99%' : label}">
    <svg aria-hidden="true" viewBox="0 0 40 40" fill="none" stroke-width="1.75">
      <circle cx="20" cy="20" r="19" stroke="var(--border)" />
      <circle cx="20" cy="20" r="19" stroke="currentColor" pathLength="100"
        stroke-dasharray="${Math.min(percent, 99)} 100" transform="rotate(-90 20 20)" />
    </svg>
    <span class="ui-text">${esc(label)}</span>
  </span>`;
}

export function resultTitle(entry: Entry, heading = entry.h): string {
  return esc(entry.t) + (heading ? `<span class="kbar-crumb"> ${CHEVRON_RIGHT} ${esc(heading)}</span>` : '');
}

export function resultMeta(entry: Entry, indicators: string, context = ''): string {
  const date = entry.d ? esc(entry.d) : '';
  if (!date && !context && !indicators) return '';
  return `<span class="search-result-meta">
    ${date ? `<time class="search-result-date" datetime="${date}">${date}</time>` : ''}
    ${context ? `<span class="search-result-context">${esc(context)}</span>` : ''}
    ${indicators ? `<span class="search-result-indicators">${indicators}</span>` : ''}
  </span>`;
}

// Only format complete, simple text subscripts in escaped excerpts. Highlight
// tags interrupt the match, preserving the raw source when searching the TeX.
export function readableMath(html: string): string {
  return html.replace(/\$([A-Za-z])_\{\\text\{([A-Za-z0-9]+)\}\}\$/g, '$1<sub>$2</sub>');
}

export function markMatches(fragment: string, regexes: RegExp[]): string {
  if (!regexes.length) return readableMath(esc(fragment));
  // single combined pass so a match can never land inside inserted tags
  const flags = regexes.some((r) => r.flags.includes('i')) ? 'gi' : 'g';
  let combined: RegExp;
  try {
    combined = new RegExp(regexes.map((r) => `(?:${r.source})`).join('|'), flags);
  } catch {
    return esc(fragment);
  }
  let out = '';
  let last = 0;
  for (const m of fragment.matchAll(combined)) {
    if (!m[0]) continue;
    const i = m.index ?? 0;
    out += esc(fragment.slice(last, i)) + '<mark>' + esc(m[0]) + '</mark>';
    last = i + m[0].length;
  }
  return readableMath(out + esc(fragment.slice(last)));
}

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

export function pageCountHTML(count: number): string {
  return `<span class="item-count"><span aria-hidden="true">${count}</span><span class="visually-hidden">${formatPageCount(count)}</span></span>`;
}

export function pageCountHeading(label: string): string {
  return `<span title="${esc(label)}"><span aria-hidden="true">#</span><span class="visually-hidden">${esc(label)}</span></span>`;
}

export function pageUnitHTML(count: number): string {
  const label = count === 1 ? 'page' : 'pages';
  return `<span class="sp-page-unit">${label}</span><abbr class="sp-short-page-unit" title="${label}" aria-label="${label}">pg.</abbr>`;
}

export function chipHTML(chip: Chip, index: number): string {
  const label = esc(chipLabel(chip));
  const arrow = chip.kind === 'external' ? ` ${I_EXTERNAL}` : '';
  return `<span class="filter-chip kbar-chip ruled-highlight"><span>${label}${arrow}</span><button type="button" data-chip="${index}" aria-label="Remove ${label}">${I_CLOSE}</button></span>`;
}

export interface SearchMessage {
  kind: 'prompt' | 'empty' | 'weak' | 'error' | 'loading';
  text: string;
  retry?: () => void;
}

export function setSearchMessage(element: HTMLElement, message: SearchMessage | null): void {
  const text = message?.text ?? '';
  const label = element.querySelector<HTMLSpanElement>('.ui-text')!;
  if (message?.kind !== 'loading') label.style.removeProperty('min-block-size');
  if (message?.retry) {
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'link-target';
    retry.innerHTML = '<span class="text-link">Retry</span>';
    retry.onclick = () => {
      // The shorter progress message should not pull results up on phones.
      label.style.minBlockSize = getComputedStyle(label).height;
      element.closest('.search-page, .kbar')?.querySelector<HTMLInputElement>('.sp-input, .kbar-input')
        ?.focus({ preventScroll: true });
      message.retry?.();
    };
    label.replaceChildren(text + ' ', retry);
  } else if (label.textContent !== text) label.textContent = text;
  if (message) element.dataset.kind = message.kind;
  else delete element.dataset.kind;
  element.hidden = message === null;
}

export function indexMessage(): SearchMessage {
  return indexLoadFailed
    ? { kind: 'error', text: 'Search could not load. Reload the page to try again.' }
    : { kind: 'loading', text: 'Loading search…' };
}

export const NO_RESULTS: SearchMessage = { kind: 'empty', text: 'No results.' };

export function noResults(text: string): SearchMessage {
  return text ? NO_RESULTS : {
    kind: 'empty',
    text: 'No results with these filters.',
  };
}

// Rank once per query, then filter the same results for the list and counts.
export function semanticMatches(
  surface: Parameters<typeof smartResults>[0], text: string, scopes: string[], tags: string[],
): { hits: Result[]; message: SearchMessage | null } {
  if (!text) {
    cancelSearch(surface);
    const pages = new Map<string, Result>();
    for (const entry of filteredEntries(index!.entries, scopes, tags)) {
      if (!pages.has(entry.u)) pages.set(entry.u, { entry, score: 1, conf: null });
    }
    return { hits: [...pages.values()], message: pages.size ? null : noResults(text) };
  }

  const request = smartResults(surface, text);
  const pending = request.state === 'pending';
  const rows = request.retryHits ?? (pending ? request.keywords : request.hits);
  const eligible = new Set(filteredEntries(rows.map(hit => hit.entry), scopes, tags));
  const hits = rows.filter(hit => eligible.has(hit.entry));
  // A direct title lookup should lead to that page even if another passage
  // ranks higher. Explicit date, length and title sorting still runs last.
  const title = request.query.toLowerCase();
  const exact = hits.findIndex(hit => hit.entry.t.normalize('NFKC').toLowerCase() === title);
  if (exact > 0) hits.unshift(...hits.splice(exact, 1));
  if (pending) {
    if (request.retryHits) {
      return { hits, message: { kind: 'loading', text: 'Retrying semantic search…' } };
    }
    // A quick preview is useful in the palette. Full search publishes once,
    // so its links, page count and filters stay put when scores arrive.
    const preview = surface === 'palette' ? hits : [];
    return { hits: preview, message: { kind: 'loading', text: preview.length
      ? 'Showing keyword matches while semantic search runs…' : 'Searching by keyword and meaning…' } };
  }

  if (request.state === 'timeout') {
    const text = !hits.length ? 'Semantic search timed out. No keyword matches.'
      : hits.every(hit => hit.keyword) ? 'Semantic search timed out. Showing keyword matches.'
      : 'Ranking timed out. Showing local results.';
    return { hits, message: { kind: 'weak', text, retry: () => retrySearch(request) } };
  }
  const reason = request.state === 'unavailable' ? 'Semantic search is unavailable.' : null;
  if (!hits.length) {
    if (reason && !request.hits.length) {
      return { hits, message: { kind: 'weak', text: reason + ' No keyword matches.' } };
    }
    return { hits, message: noResults(text) };
  }
  if (hits.some(isStrongMatch)) return { hits, message: null };
  if (hits.every(hit => hit.keyword)) {
    return { hits, message: { kind: 'weak', text:
      (reason ?? 'No strong semantic matches.') + ' Showing keyword matches.' } };
  }
  return { hits, message: { kind: 'weak', text: hits.some(hit => hit.keyword)
    ? 'Showing keyword matches and possibly related results.' : 'Possibly related results.' } };
}
