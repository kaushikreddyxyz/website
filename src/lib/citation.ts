import type { DocumentInfo } from './catalog';

const escapes: Record<string, string> = {
  '\\': '\\textbackslash{}', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}',
};
function escapeTex(value: string) {
  return value.replace(/[\\{}$&#%_~^]/g, c => escapes[c] ?? '\\' + c).replace(/\s+/g, ' ');
}

type Citation = Pick<DocumentInfo, 'title' | 'authors' | 'url' | 'date'>
  & Partial<Pick<DocumentInfo, 'bibtex' | 'mirrors'>>;

// Use the first arXiv paper in alsoOn. Drop tracking parameters and PDF
// extensions, but keep a version explicitly chosen by the author.
function arxivId(mirrors: DocumentInfo['mirrors'] = []) {
  for (const mirror of mirrors) {
    if (mirror.kind !== 'arxiv') continue;
    const url = new URL(mirror.url);
    if (!['https:', 'http:'].includes(url.protocol) || !/(^|\.)arxiv\.org$/.test(url.hostname)) continue;
    const id = url.pathname.match(/^\/(?:abs|pdf|html)\/(.+?)\/?$/)?.[1].replace(/\.pdf$/, '');
    if (!id) continue;
    // Modern YYMM.NNNN[N] or older archive/YYMMNNN identifiers.
    const modern = /^\d{2}(?:0[1-9]|1[0-2])\.\d{4,5}(?:v[1-9]\d*)?$/;
    const legacy = /^[a-z][\w.-]*\/\d{2}(?:0[1-9]|1[0-2])\d{3}(?:v[1-9]\d*)?$/i;
    if (modern.test(id) || legacy.test(id)) return id;
  }
}

export function bibtex(doc: Citation) {
  if (doc.bibtex) return doc.bibtex;
  const url = new URL(doc.url);
  const year = doc.date?.slice(0, 4);
  const arxiv = arxivId(doc.mirrors);
  const first = doc.authors[0];
  const surname = first.includes(',') ? first.split(',')[0] : first.split(/\s+/).at(-1)!;
  const authorKey = surname.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '') || 'post';
  // The entire path distinguishes nested slugs and duplicate titles across collections.
  const key = url.pathname.slice(1, -1).replaceAll('/', ':').replaceAll('%', '-') || 'home';
  return [
    `@misc{${authorKey}${year ?? ''}:${key},`,
    `  author = {${doc.authors.map(escapeTex).join(' and ')}},`,
    `  title = {{${escapeTex(doc.title)}}},`,
    ...(year ? [`  year = {${year}},`, `  date = {${doc.date}},`] : []),
    ...(arxiv ? [`  eprint = {${arxiv}},`, '  archivePrefix = {arXiv},'] : []),
    `  url = {${arxiv ? 'https://arxiv.org/abs/' + arxiv : url.href}}`,
    '}',
  ].join('\n');
}
