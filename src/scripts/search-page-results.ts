import { cancelSearch } from '../lib/search-engine';
import {
  excerptsOf, filteredEntries, termRegexes, terms,
  type Entry, type Result,
} from '../lib/search-matching';
import { searchMode } from './search-controls';
import { patternSnippets, type PatternSearch, type PatternHit } from './pattern-search';
import {
  esc, formatMatchCount, markMatches, noResults, readableMath,
  resultMeta, resultTitle, semanticIndicator, semanticMatches, type SearchMessage,
} from './search-presentation';

type PageHit = Result | PatternHit;

interface PageResults {
  rows: PageHit[];
  facetEntries: Entry[];
  message: SearchMessage | null;
  regexes: RegExp[];
}

interface PageQuery {
  text: string;
  scopes: string[];
  tags: string[];
  completingFilter: boolean;
  grouped: boolean;
}

function emptyPageResults(message: SearchMessage | null, facetEntries: Entry[] = []): PageResults {
  return { rows: [], facetEntries, message, regexes: [] };
}

function groupPatternHits(hits: PatternHit[]): PatternHit[] {
  const pages = new Map<string, PatternHit>();
  for (const hit of hits) {
    const url = hit.entry.u.split('#')[0];
    const page = pages.get(url);
    if (page) page.count += hit.count;
    else pages.set(url, { ...hit });
  }
  return [...pages.values()].sort((a, b) => b.count - a.count);
}

function bestPassages(hits: Result[]): Result[] {
  const pages = new Map<string, Result>();
  for (const hit of hits) {
    const url = hit.entry.u.split('#')[0];
    // Results arrive in relevance order.
    if (!pages.has(url)) pages.set(url, hit);
  }
  return [...pages.values()];
}

// The list and its counts consume the same accepted matches. When browsing with
// no query the sidebar instead describes every page eligible under the chips.
export function searchPageResults(entries: Entry[], query: PageQuery, patterns: PatternSearch, refresh: () => void): PageResults {
  const { text, scopes, tags, completingFilter, grouped } = query;
  if (searchMode !== 'grep' || !text) patterns.cancel();
  if (searchMode === 'grep') {
    cancelSearch('page');
    if (!text) {
      const prompt: SearchMessage | null = !completingFilter && (scopes.length || tags.length)
        ? { kind: 'prompt', text: 'Enter a pattern to search within these filters.' }
        : null;
      return emptyPageResults(prompt, filteredEntries(entries, scopes, tags));
    }
    const { hits, message } = patterns.search(entries, text, scopes, tags, refresh);
    if (message) return emptyPageResults(message);
    return {
      rows: grouped ? groupPatternHits(hits) : hits,
      facetEntries: hits.map(({ entry }) => entry),
      message: hits.length || completingFilter ? null : noResults(text),
      regexes: [],
    };
  }

  const { hits, message } = semanticMatches('page', text, scopes, tags);
  if (!hits.length) {
    return emptyPageResults(completingFilter && message?.kind === 'empty' ? null : message);
  }
  return {
    rows: grouped ? bestPassages(hits) : hits,
    facetEntries: text ? hits.map(({ entry }) => entry) : filteredEntries(entries, scopes, tags),
    message: completingFilter && message?.kind === 'weak' ? null : message,
    regexes: termRegexes(terms(text)),
  };
}

const excerptHTML = (o: string, regexes: RegExp[], max: number) => {
  const ex = excerptsOf(o, regexes, max);
  if (!ex.length) return [previewHTML(o)];
  return ex.map((f) => `<span class="sp-line">${markMatches(f, regexes)}</span>`);
};

const previewHTML = (text: string) => `<span class="sp-line sp-preview">${readableMath(esc(text))}</span>`;

export function resultLength(entry: Entry, grouped: boolean): number | undefined {
  return grouped ? entry.w : entry.l ?? (entry.o.match(/\S+/g)?.length ?? 0);
}

const resultRow = (rowIndex: number, entry: Entry, href: string, snippets: string[], indicators: string, expanded: boolean, grouped: boolean, titleHTML?: string) => {
  const context = grouped ? '' : titleHTML ? 'Title match'
    : entry.h && resultLength(entry, false) === 0 ? 'Section heading' : '';
  const [preview = '', ...more] = snippets;
  const excerptsId = `sp-excerpts-${rowIndex}`;
  const moreLabel = `${more.length} more excerpt${more.length === 1 ? '' : 's'}`;
  return `
  <li class="sp-item">
    <a class="sp-item-link link-target" href="${esc(href)}">
      <span class="sp-item-text">
        <span class="kbar-title">${titleHTML ?? resultTitle(entry, grouped ? null : entry.h)}</span>
        ${preview}
        ${more.length ? `<span class="sp-more-excerpts" id="${excerptsId}">${more.join('')}</span>` : ''}
      </span>
      ${resultMeta(entry, indicators, context)}
    </a>
    ${more.length ? `<button type="button" class="sp-excerpt-toggle sp-disclosure"
      aria-expanded="${expanded}" aria-controls="${excerptsId}" data-more-label="${moreLabel}"><span class="ui-text">${expanded ? 'Fewer excerpts' : moreLabel}</span></button>` : ''}
  </li>`;
};

export function renderPageHits(shown: PageHit[], regexes: RegExp[], text: string, grouped: boolean, expanded: Set<string>): string {
  return shown.map((hit, rowIndex) => {
    const entry = hit.entry;
    const href = grouped && !text ? entry.u.split('#')[0] : entry.u;
    let snippets: string[];
    let indicators: string;
    let titleHTML: string | undefined;
    if ('count' in hit) {
      const fragments = patternSnippets(hit, 4);
      if (hit.titleOnly) titleHTML = fragments.shift();
      snippets = fragments.map(fragment => `<span class="sp-line">${fragment}</span>`);
      indicators = `<span class="sp-count">${formatMatchCount(hit.count)}</span>`;
    } else {
      snippets = text ? excerptHTML(entry.o, regexes, 2) : [previewHTML(entry.o)];
      indicators = semanticIndicator(hit);
    }
    return resultRow(rowIndex, entry, href, snippets, indicators, expanded.has(href), grouped, titleHTML);
  }).join('');
}
