import { collectFacetPages, patternText, terms, type Result } from './search-matching';
import { compareResults, SearchRanker, stemOf, type SearchIndex } from './search-ranking';
import { rerankPassage, rerankShortlist } from './search-candidates';
import { SearchSpelling } from './search-spelling';

import type { ModelReply, ModelRequest } from './search-model.worker';

type SearchSurface = 'palette' | 'page';
type SearchUpdate = { surface: SearchSurface };
const listeners = new Set<(event: SearchUpdate) => void>();

export function onSearchUpdate(listener: (event: SearchUpdate) => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function notify(event: SearchUpdate): void {
  for (const listener of listeners) listener(event);
}

export let index: SearchIndex | null = null;
export let indexFacets: ReturnType<typeof collectFacetPages> | null = null;
let modelState: 'idle' | 'loading' | 'ready' | 'failed' = 'idle';
let indexPromise: Promise<void> | null = null;
export let indexLoadFailed = false;

let ranker: SearchRanker | null = null;
let spelling: SearchSpelling | null = null;

export function loadIndex(): Promise<void> {
  if (!indexPromise) {
    indexLoadFailed = false;
    indexPromise = fetch('/search/index.json')
      .then((response) => {
        if (!response.ok) throw new Error('Search index unavailable');
        return response.json();
      })
      .then((loaded: SearchIndex) => {
        loaded.entries.forEach((e) => {
          e.x = `${e.t} ${e.h || ''} ${patternText(e)}`.normalize('NFKC').toLowerCase();
        });
        indexFacets = collectFacetPages(loaded.entries);
        index = loaded;
        ranker = new SearchRanker(loaded);
        spelling = new SearchSpelling(loaded.entries);
      })
      .catch(() => {
        indexLoadFailed = true;
        indexPromise = null;
      });
  }
  return indexPromise;
}

let modelWorker: Worker | undefined;
let nextQuery = 0;
const saveData = (globalThis.navigator as { connection?: { saveData?: boolean } } | undefined)?.connection?.saveData === true;
const RERANK_DEPTH = 30;
const SEARCH_BUDGET_MS = 1250;
const RETRY_BUDGET_MS = 5000;
const STRONG_MATCH = 0.35;
const MIN_RELATED = 0.22;
const current: Partial<Record<SearchSurface, SearchRequest>> = {};

export function isStrongMatch(hit: Result): boolean {
  // Apply the old sqrt adjustment to the cutoff instead, keeping the API score intact.
  const cutoff = hit.source === 'cloud' ? STRONG_MATCH ** 2 : STRONG_MATCH;
  return (hit.conf ?? 0) >= cutoff;
}

interface SearchRequest {
  surface: SearchSurface;
  id: number;
  text: string;
  query: string;
  keywords: Result[];
  hits: Result[];
  retryHits?: Result[];
  state: 'pending' | 'ready' | 'unavailable' | 'timeout';
  controller: AbortController;
  waitingForModel: boolean;
}

function modelFailed(): void {
  modelWorker?.terminate();
  modelWorker = undefined;
  modelState = 'failed';
  for (const request of Object.values(current)) {
    if (request.waitingForModel) rankCandidates(request, []);
  }
}

function getModelWorker(): Worker | undefined {
  if (modelWorker) return modelWorker;
  try {
    modelWorker = new Worker(new URL('./search-model.worker.ts', import.meta.url), { type: 'module' });
    modelWorker.onerror = modelFailed;
    return modelWorker;
  } catch {
    return undefined;
  }
}

export function warmSearchModel(): void {
  if (!saveData && modelState === 'idle') getModelWorker()?.postMessage('warm');
}

function loadModel(): void {
  if (modelState !== 'idle' || !index) return;
  const worker = getModelWorker();
  if (!worker) {
    modelState = 'failed';
    return;
  }
  modelState = 'loading';
  const entries = index.entries;
  worker.onmessage = ({ data }: MessageEvent<ModelReply>) => {
    if (data.kind === 'failed') return modelFailed();
    if (data.kind === 'ready') {
      modelState = 'ready';
      for (const request of Object.values(current)) {
        if (request.waitingForModel) retrieve(request);
      }
      return;
    }
    const request = Object.values(current).find(r => r.id === data.id);
    if (!request?.waitingForModel) return;
    request.query = data.query;
    rankCandidates(request, data.hits.map(({ position, score, conf }) =>
      ({ entry: entries[position], score, conf, source: 'local' })));
  };
  worker.postMessage({ kind: 'load', index } satisfies ModelRequest);
}

function retrieve(request: SearchRequest): void {
  if (modelState === 'loading') return;
  if (!modelWorker || modelState !== 'ready') return rankCandidates(request, []);
  modelWorker.postMessage({
    kind: 'rank', id: request.id, text: request.text, scopes: [], tags: [], limit: index!.entries.length,
  } satisfies ModelRequest);
}

// A new query cancels the old one. Only the active query can publish, once.
// Keep its settled order for grouping, sorting, pagination and filter changes.
export function cancelSearch(surface: SearchSurface): void {
  current[surface]?.controller.abort();
  delete current[surface];
}

function finish(request: SearchRequest, state: Exclude<SearchRequest['state'], 'pending'>): void {
  if (request.controller.signal.aborted) return;
  request.waitingForModel = false;
  request.retryHits = undefined;
  // Reranking is optional when the browser already searched by meaning.
  request.state = state === 'unavailable' && modelState === 'ready' ? 'ready' : state;
  request.controller.abort();
  notify({ surface: request.surface });
}

function keywords(query: string): Result[] {
  // A partial phrase can inform semantic ranking. A keyword result on its
  // own should match every search term, including the ranker's suffix variants.
  const words = terms(query).map(term => stemOf(term) || term);
  return ranker!.search(query, [], [], index!.entries.length, 'smart')
    .filter(({ entry }) => words.every(word => entry.x.includes(word)))
    .map(hit => ({ ...hit, keyword: true }));
}

export function retrySearch(request: SearchRequest): void {
  if (request.state !== 'timeout' || current[request.surface] !== request) return;
  startSearch(request.surface, request.text, request.hits);
  notify({ surface: request.surface });
}

export function smartResults(surface: SearchSurface, text: string): SearchRequest {
  text = text.normalize('NFKC');
  const previous = current[surface];
  if (previous?.text === text) return previous;
  return startSearch(surface, text);
}

function startSearch(surface: SearchSurface, text: string, retryHits?: Result[]): SearchRequest {
  cancelSearch(surface);
  const literal = keywords(text);
  const query = literal.length ? text : spelling?.correct(text) ?? text;
  const matches = query === text ? literal : keywords(query);
  const controller = new AbortController();
  const request: SearchRequest = {
    surface, id: ++nextQuery, text, query, keywords: matches, hits: matches, retryHits,
    state: 'pending', controller, waitingForModel: true,
  };
  current[surface] = request;
  const timer = setTimeout(() => finish(request, 'timeout'), retryHits ? RETRY_BUDGET_MS : SEARCH_BUDGET_MS);
  controller.signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
  if (!saveData) loadModel();
  // Even a cached local-only answer must notify outside the current render.
  queueMicrotask(() => { if (!controller.signal.aborted) retrieve(request); });
  return request;
}

// Determine membership once. The server orders this same set, so a low
// score cannot remove a keyword match or a credible local suggestion.
function rankCandidates(request: SearchRequest, local: Result[]): void {
  request.waitingForModel = false;
  const byUrl = new Map(request.keywords.map(hit => [hit.entry.u, hit]));
  const related = local.filter(hit => (hit.conf ?? 0) >= MIN_RELATED);
  const semantic = (related[0]?.conf ?? 0) >= STRONG_MATCH ? related : related.slice(0, 3);
  for (const hit of semantic) {
    hit.keyword = byUrl.delete(hit.entry.u);
  }
  request.hits = [...semantic, ...byUrl.values()];
  if (!request.hits.length || cloudUnavailable) {
    finish(request, 'unavailable');
    return;
  }
  const head = rerankShortlist(semantic, request.keywords, RERANK_DEPTH);
  // Full search already waits for a pause in typing. Debounce the palette too.
  if (request.retryHits) return void rerank(request, head);
  const timer = setTimeout(() => rerank(request, head), request.surface === 'palette' ? 220 : 100);
  request.controller.signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
}

let cloudUnavailable = false;
let cloudStrikes = 0;
async function rerank(request: SearchRequest, head: Result[]): Promise<void> {
  const { signal } = request.controller;
  try {
    const response = await fetch('/api/rerank', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        q: request.query,
        docs: head.map(({ entry }) => rerankPassage(entry, request.query)),
      }),
      signal,
    });
    const scores = response.ok ? (await response.json()).scores : null;
    if (signal.aborted) return;
    if (!Array.isArray(scores) || scores.length !== head.length ||
        !scores.every(score => typeof score === 'number' && score >= 0 && score <= 1)) {
      cloudUnavailable = true;
      return finish(request, 'unavailable');
    }
    cloudStrikes = 0;
    const submitted = new Set(head.map(hit => hit.entry.u));
    const ranked = head.map((hit, i): Result => ({ ...hit, conf: scores[i], source: 'cloud' }))
      .sort(compareResults);
    request.hits = [...ranked, ...request.hits.filter(hit => !submitted.has(hit.entry.u))];
  } catch {
    if (signal.aborted) return;
    if (++cloudStrikes >= 2) cloudUnavailable = true;
    return finish(request, 'unavailable');
  }
  finish(request, 'ready');
}
