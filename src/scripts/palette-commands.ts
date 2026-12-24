import { bibtex } from '../lib/citation';
import { markdownViewPath } from '../lib/format';
import { index, loadIndex } from '../lib/search-engine';
import type { SearchMode } from '../lib/search-matching';
import { SITE_ACTIONS, CAL_COMMAND, CAL_USERNAME, CONTACT_EMAIL, EMBED_COMMAND, SUDO_MESSAGE, WRITING_COLLECTIONS } from '../lib/site-actions.mjs';
import { copyText } from './copy-core';
import { toast } from './toast';
import { toggleFontLab } from './fontlab';
import { iframeHTML } from '../lib/embed';

interface PaletteCommand {
  name: string;
  group: string;
  description: string;
  newTab?: boolean;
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

function openCalBooking(): void {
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

function nextTheme() {
  return document.documentElement.dataset.themePreview === 'dark' ? 'light' : 'dark';
}

function themeLabel() {
  return `Switch to ${nextTheme()} mode`;
}

function toggleTheme() {
  document.dispatchEvent(new Event('site-toggle-theme'));
}

export function wirePageActions() {
  document.querySelectorAll<HTMLElement>('[data-open-calendar]').forEach(el => {
    el.addEventListener('click', event => {
      // Preserve modified clicks on the footer's fallback link.
      if (el instanceof HTMLAnchorElement && (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)) return;
      event.preventDefault();
      openCalBooking();
    });
  });
  const button = document.querySelector<HTMLButtonElement>('[data-toggle-theme]');
  if (button) {
    const label = () => {
      button.title = themeLabel();
      button.setAttribute('aria-label', button.title);
    };
    label();
    button.hidden = false;
    button.addEventListener('click', toggleTheme);
    document.addEventListener('site-toggle-theme', label);
  }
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
  const pdf = document.querySelector<HTMLAnchorElement>('.pdf-link a[href]') ??
    document.querySelector<HTMLLinkElement>('link[rel="alternate"][type="application/pdf"]');
  const embed = document.querySelector<HTMLLinkElement>('link[type="application/json+oembed"]');
  const handlers: Partial<Record<string, () => void>> = {
    [CAL_COMMAND]: openCalBooking,
    '/cite': copyBibtex,
    '/email': () => copyText(CONTACT_EMAIL, 'email'),
    '/latest': () => openPost('latest'),
    '/random': () => openPost('random'),
    '/url': () => copyText(location.href.replace(/[?#].*$/, ''), 'link'),
    '/pattern': () => switchMode('grep'),
    '/semantic': () => switchMode('smart'),
    '/theme': toggleTheme,
    '/sudo': () => toast(SUDO_MESSAGE),
  };
  if (embed) handlers[EMBED_COMMAND] = () => {
    const pageURL = new URL(embed.href).searchParams.get('url')!;
    return copyText(iframeHTML(new URL(pageURL), embed.title), 'embed code');
  };
  const commands: PaletteCommand[] = [];
  const markdown = md ? markdownViewPath(new URL(md.href).pathname) : '/llms.txt';
  for (const action of SITE_ACTIONS) {
    const { command: name, description, group, aliases, newTab } = action;
    const url = name === '/md' ? markdown : name === '/pdf' ? pdf?.href : action.url;
    const run = handlers[name] ?? (url && (() => newTab ? window.open(url, '_blank', 'noopener') : location.assign(url)));
    if (!run) continue;
    commands.push({
      name, group, run, newTab, keep: ['/pattern', '/semantic'].includes(name),
      get description() {
        if (name === '/theme') return themeLabel();
        return name === '/md' && !md ? 'Markdown index' : description;
      },
      get aliases() {
        return name === '/theme' ? [...(aliases ?? []), '/' + nextTheme()] : aliases;
      },
    });
  }
  if (import.meta.env.DEV) {
    commands.push({ group: 'Explore', name: '/fonts', description: 'Font lab', run: toggleFontLab });
  }
  return commands;
}

// Keep the authored order within each tier. A hint never displaces a real prefix.
export function matchingCommands(commands: PaletteCommand[], prefix: string) {
  const names = commands.filter(c => c.name.startsWith(prefix));
  if (prefix === '/' || names.some(c => c.name === prefix)) return names;
  const hints = commands.filter(c => !c.name.startsWith(prefix) && c.aliases?.some(a => a.startsWith(prefix)));
  return [...names, ...hints];
}
