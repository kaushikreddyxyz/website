import { bibtex } from '../lib/citation';
import { markdownViewPath } from '../lib/format';
import { index, loadIndex } from '../lib/search-engine';
import type { SearchMode } from '../lib/search-matching';
import { SITE_ACTIONS, FEEDBACK_FORM_URL, CAL_COMMAND, CAL_USERNAME, CONTACT_EMAIL, EMBED_COMMAND, SUDO_MESSAGE, WRITING_COLLECTIONS } from '../lib/site-actions.mjs';
import { copyText } from './copy-core';
import { toast } from './toast';
import { toggleFontLab } from './fontlab';
import { iframeHTML } from '../lib/embed';

interface PaletteCommand {
  name: string;
  description: string;
  run: () => void;
  keep?: boolean;
  aliases?: string[];
}

function copyBibtex(): void {
  const url = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href;
  if (!url) return;
  const payload = document.querySelector<HTMLMetaElement>('meta[name="bibtex"]')?.content;
  void copyText(payload ?? bibtex({
    title: document.querySelector<HTMLMetaElement>('meta[property="og:title"]')?.content ?? document.title,
    authors: ['Kaushik Reddy'], date: null, url,
  }), 'BibTeX');
}

// The homepage and search palette open the same in-page booking modal.
// Load Cal.com's embed SDK on first use.
let calBooted = false;

function bootCal(): void {
  if (calBooted) return;
  calBooted = true;
  // Official embed loader (queue shim; embed.js drains the queue).
  /* eslint-disable */
  (function (C: any, A: string, L: string) {
    let p = function (a: any, ar: any) { a.q.push(ar); };
    let d = C.document;
    C.Cal = C.Cal || function () {
      let cal = C.Cal; let ar = arguments;
      if (!cal.loaded) {
        cal.ns = {}; cal.q = cal.q || [];
        const script = d.createElement('script');
        script.src = A;
        script.addEventListener('error', () => {
          script.remove();
          delete C.Cal;
          calBooted = false;
          toast('Could not load the booking calendar. Try again.');
        });
        d.head.appendChild(script);
        cal.loaded = true;
      }
      if (ar[0] === L) {
        const api: any = function () { p(api, arguments); };
        const namespace = ar[1]; api.q = api.q || [];
        if (typeof namespace === 'string') {
          cal.ns[namespace] = cal.ns[namespace] || api;
          p(cal.ns[namespace], ar); p(cal, ['initNamespace', namespace]);
        } else p(cal, ar);
        return;
      }
      p(cal, ar);
    };
  })(window, 'https://app.cal.com/embed/embed.js', 'init');
  /* eslint-enable */
  (window as any).Cal('init', { origin: 'https://cal.com' });
}

export function openCalBooking(): void {
  bootCal();
  const w = window as any;
  const root = document.documentElement;
  const colors = getComputedStyle(root);
  const theme = root.dataset.themePreview === 'dark' ? 'dark' : 'light';
  const brand = colors.getPropertyValue('--accent').trim();
  w.Cal('ui', {
    theme,
    cssVarsPerTheme: theme === 'dark'
      ? { dark: { 'cal-brand': brand, 'cal-brand-text': colors.getPropertyValue('--ink-on-accent').trim() } }
      : { light: { 'cal-brand': brand } },
    hideEventTypeDetails: false,
  });
  w.Cal('modal', { calLink: CAL_USERNAME });
}

async function openPost(choice: 'latest' | 'random') {
  await loadIndex();
  if (!index) return toast('Could not load posts.');
  // A post can have many matching sections. Count each page once.
  const posts = new Map<string, string>();
  for (const { u, d } of index.entries) {
    if (d && WRITING_COLLECTIONS.some(section => u.startsWith(`/${section}/`))) posts.set(u.split('#')[0], d);
  }
  if (!posts.size) return toast('No published posts yet.');
  const candidates = [...posts];
  const [path] = choice === 'random'
    ? candidates[Math.floor(Math.random() * candidates.length)]
    : candidates.reduce((best, next) => next[1] > best[1] ? next : best);
  location.assign(path);
}

export function createPaletteCommands(switchMode: (mode: SearchMode) => void): PaletteCommand[] {
  const md = document.querySelector<HTMLLinkElement>('link[type="text/markdown"]');
  const pdf = document.querySelector<HTMLAnchorElement>('.pdf-link a[href]');
  const embed = document.querySelector<HTMLLinkElement>('link[type="application/json+oembed"]');
  const handlers: Partial<Record<string, () => void>> = {
    [CAL_COMMAND]: openCalBooking,
    '/feedback': () => window.open(FEEDBACK_FORM_URL, '_blank', 'noopener'),
    '/cite': copyBibtex,
    '/email': () => copyText(CONTACT_EMAIL, 'email'),
    '/latest': () => openPost('latest'),
    '/random': () => openPost('random'),
    '/url': () => copyText(location.href.replace(/[?#].*$/, ''), 'link'),
    '/md': () => window.open(md ? markdownViewPath(new URL(md.href).pathname) : '/llms.txt', '_blank', 'noopener'),
    '/pattern': () => switchMode('grep'),
    '/semantic': () => switchMode('smart'),
    '/theme': () => { document.dispatchEvent(new Event('site-toggle-theme')); },
    '/sudo': () => toast(SUDO_MESSAGE),
  };
  if (pdf) handlers['/pdf'] = () => pdf.click();
  if (embed) handlers[EMBED_COMMAND] = () => {
    const pageURL = new URL(embed.href).searchParams.get('url')!;
    return copyText(iframeHTML(new URL(pageURL), embed.title), 'embed code');
  };
  const commands: PaletteCommand[] = [];
  for (const { command: name, description, aliases, url, newTab } of SITE_ACTIONS) {
    const run = handlers[name] ?? (url && (() => newTab ? window.open(url, '_blank', 'noopener') : location.assign(url)));
    if (!run) continue;
    const label = name === '/md' && !md ? 'Open the Markdown index (new tab)' : description;
    commands.push({ name, description: label, run, aliases, keep: ['/pattern', '/semantic'].includes(name) });
  }
  if (import.meta.env.DEV) {
    commands.push({ name: '/fonts', description: 'Open the font lab', run: toggleFontLab });
  }
  return commands;
}
