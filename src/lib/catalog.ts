import { getCollection, type CollectionEntry } from 'astro:content';
import { pdfPath } from './format';
import { articleAuthors, researchCode } from './publication';
import { WRITING_COLLECTIONS } from './site-actions.mjs';

export type WritingCollection = typeof WRITING_COLLECTIONS[number];
export type ArticleEntry = CollectionEntry<WritingCollection> | (CollectionEntry<'pages'> & { data: { article: true } });

export function entrySlug(id: string) {
  return id.replace(/\.mdx?$/, '');
}

function encodedSlug(slug: string) {
  return slug.split('/').map(encodeURIComponent).join('/');
}

export function entryPath(entry: PublishedEntry) {
  const slug = encodedSlug(entrySlug(entry.id));
  if (entry.collection === 'pages') return slug === 'home' ? '/' : '/' + slug + '/';
  return '/' + entry.collection + '/' + slug + '/';
}

export function uniqueTags(tags: string[]) {
  return [...new Set(tags.map(tag => tag.toLowerCase()))];
}

// All writing surfaces share the same draft filter. Keep the content order
// stable for seeded search calibration and for ties in user-facing sorts.
export async function publishedWriting() {
  const groups = await Promise.all(WRITING_COLLECTIONS.map(c => getCollection(c, ({ data }) => !data.draft)));
  return groups.flatMap(group => group.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

export async function writingByTag() {
  const groups = new Map<string, ArticleEntry[]>();
  for (const post of (await publishedEntries()).filter(isArticle)) {
    for (const tag of uniqueTags(post.data.tags)) {
      const posts = groups.get(tag) ?? [];
      posts.push(post);
      groups.set(tag, posts);
    }
  }
  return groups;
}

export async function publishedEntries() {
  const [pages, writing] = await Promise.all([
    getCollection('pages', ({ data }) => !data.draft),
    publishedWriting(),
  ]);
  // Only standalone entries with an actual page wrapper are public.
  const standalone = ['home', 'now', 'agents'].map(slug => {
    const page = pages.find(p => entrySlug(p.id) === slug);
    if (!page) throw new Error(`Missing or unpublished required page: ${slug}`);
    return page;
  });
  return [...standalone, ...writing];
}

type PublishedEntry = Awaited<ReturnType<typeof publishedEntries>>[number];

export function isArticle(entry: PublishedEntry): entry is ArticleEntry {
  return entry.collection !== 'pages' || entry.data.article === true;
}

export function articleMarkdownPath(entry: PublishedEntry) {
  return '/raw/' + entry.collection + '/' + encodedSlug(entrySlug(entry.id)) + '.md';
}

export function describe(entry: PublishedEntry, origin: string) {
  const { collection, data } = entry;
  const slug = entrySlug(entry.id);
  const article = isArticle(entry) ? entry.data : null;
  const path = entryPath(entry);
  const url = new URL(path, origin).href;
  const tags = uniqueTags(article?.tags ?? []);
  const updated = article?.updatedDate ?? (entry.collection === 'pages' ? entry.data.updated : undefined);
  const authors = articleAuthors(article);
  const pdf = pdfPath(path, article?.pdf);
  const code = entry.collection === 'research' ? researchCode(entry.data) : undefined;
  const mirrors = (article?.alsoOn ?? []).map(link => ({
    kind: link.kind, url: new URL(link.url, url).href,
  }));
  const rawPath = articleMarkdownPath(entry);
  // Scholar is for explicitly identified papers with a locally checked, authored PDF.
  const scholarly = collection === 'research' && !!article?.scholarly &&
    !!article.pdf?.startsWith('/') && new URL(article.pdf, origin).pathname.startsWith(path);
  return {
    collection, slug, title: data.title, description: data.description ?? '',
    bibtex: data.bibtex,
    authors, date: data.pubDate?.toISOString().slice(0, 10) ?? null,
    updated: updated?.toISOString().slice(0, 10) ?? null, tags, scholarly,
    url, raw_url: new URL(rawPath, origin).href,
    citation_url: url + 'citation.bib', pdf_url: pdf ? new URL(pdf, origin).href : null,
    code_url: code ? new URL(code, url).href : null, mirrors,
  };
}

export type DocumentInfo = ReturnType<typeof describe>;

export async function catalog(origin: string) {
  return (await publishedEntries()).map(entry => describe(entry, origin));
}
