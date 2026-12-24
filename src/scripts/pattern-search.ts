import { buildGrepRegex, excerptWindows, filteredEntries, patternHits, patternText, type Entry } from '../lib/search-matching';
import { runWorker } from '../lib/regex-worker';
import type { RegexRequest } from '../lib/search-regex.worker';
import { grepOpts } from './search-controls';
import { esc, readableMath, type SearchMessage } from './search-presentation';

type Matches = ReturnType<typeof patternHits>;
export type PatternHit = { entry: Entry; count: number; spans: Matches[number]['spans']; titleOnly?: true };
type PatternResult = { hits: PatternHit[]; message: SearchMessage | null };

async function scanRegex(input: RegexRequest, signal: AbortSignal) {
  const worker = new Worker(new URL('../lib/search-regex.worker.ts', import.meta.url), { type: 'module', name: 'search-regex' });
  return runWorker<Matches>(worker, input, signal);
}

// One per surface. Keep the last result so sorting, grouping, pagination and
// model notifications never restart a finished (or timed out) regex.
export class PatternSearch {
  private key = '';
  private request?: AbortController;
  private result: PatternResult = { hits: [], message: null };

  cancel() {
    if (!this.key) return;
    this.request?.abort();
    this.request = undefined;
    this.key = '';
    this.result = { hits: [], message: null };
  }

  search(entries: Entry[], text: string, scopes: string[], tags: string[], refresh: () => void): PatternResult {
    const key = JSON.stringify([text, scopes, tags, grepOpts]);
    if (this.key === key) return this.result;
    this.cancel();
    this.key = key;
    const pool = filteredEntries(entries, scopes, tags);
    const texts = pool.map(patternText);
    const found = (matches: Matches) => ({
      hits: matches.map(({ position, count, spans }) => ({ entry: pool[position], count, spans })),
      message: null,
    });
    if (!grepOpts.regex) {
      const literal = buildGrepRegex(text, { ...grepOpts, regex: false })!;
      const result = found(patternHits(texts, literal));
      const seenPages = new Set(result.hits.map(({ entry }) => entry.u.split('#')[0]));
      // One page-level fallback only when there is no matching passage to link to.
      const titleEntries = new Map<string, Entry>();
      for (const entry of pool) {
        const url = entry.u.split('#')[0];
        if (seenPages.has(url)) continue;
        if (!titleEntries.has(url) || entry.u === url) {
          titleEntries.set(url, { ...entry, u: url, h: null, l: entry.w, o: '', p: undefined });
        }
      }
      const pages = [...titleEntries.values()];
      const titleHits: PatternHit[] = patternHits(pages.map(entry => entry.t), literal)
        .map(({ position, count, spans }) => ({ entry: pages[position], count, spans, titleOnly: true }));
      this.result = { ...result, hits: [...result.hits, ...titleHits] };
      return this.result;
    }

    const request = new AbortController();
    this.request = request;
    const finish = (result: PatternResult) => {
      if (this.request !== request) return;
      this.request = undefined;
      this.result = result;
      refresh();
    };
    scanRegex({ texts, query: text, options: grepOpts }, request.signal).then(
      matches => finish(found(matches)),
      error => finish({ hits: [], message: { kind: 'error', text: error.message } }),
    );
    this.result = { hits: [], message: { kind: 'loading', text: 'Searching…' } };
    return this.result;
  }
}

// Count equal headings in article order, independent of query and match rank.
// The five-row palette may show only a subset of these destinations.
export function patternHeading(entry: Entry, entries: Entry[]): string | null {
  if (!entry.h) return null;
  const page = entry.u.split('#')[0];
  const urls = new Set(entries.filter(e => e.h === entry.h && e.u.split('#')[0] === page).map(e => e.u));
  if (urls.size < 2) return entry.h;
  return `${[...urls].indexOf(entry.u) + 1}/${urls.size}\u2002${entry.h}`;
}

// Highlight the actual match offsets. Re-running a regex on a shortened
// excerpt could block the UI and would lose context for anchors/lookaround.
export function patternSnippets(hit: PatternHit, max: number): string[] {
  const text = hit.titleOnly ? hit.entry.t : patternText(hit.entry);
  const windows = hit.titleOnly ? [{ a: 0, b: text.length }] : excerptWindows(text, hit.spans, max);
  return windows.map(({ a, b }) => {
    let html = '';
    let cursor = a;
    for (const { i, len } of hit.spans) {
      if (i >= b) break;
      if (!len || i < cursor) continue;
      html += esc(text.slice(cursor, i)) + '<mark>' + esc(text.slice(i, Math.min(b, i + len))) + '</mark>';
      cursor = i + len;
    }
    const fragment = (html + esc(text.slice(cursor, b))).trim();
    return (a ? '… ' : '') + (hit.titleOnly ? fragment : readableMath(fragment)) + (b < text.length ? ' …' : '');
  });
}
