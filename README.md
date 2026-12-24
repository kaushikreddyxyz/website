# KaushikReddy.xyz

Kaushik Reddy's website, built with Astro and Markdown. Browser tabs use
`Page Name - Kaushik Reddy`. The home tab uses `Home` as its page name.
Pass the plain title to the layout so sharing metadata and citations retain it.

## Included Features

- Inline/display LaTeX via KaTeX (`$...$` and `$$...$$`)
- Native inline code + syntax-highlighted fenced code blocks (Shiki)
- Dual footnote + sidenote rendering
- Hover-expand long sidenotes on desktop or tap a reference on mobile to read it below the paragraph.
- On phones, the current section appears beneath the site header after you scroll past the first heading. Tap anywhere on that bar to open the outline in place. The current section is highlighted. Tap a heading to jump to it. Tap the article title to collapse the outline without leaving the section.
- Article tags link to their tag pages. Article listings show word counts. Search results can still be sorted by length, and Pattern shows match counts.
- Each published article has a PDF link in its metadata. The `/pdf` palette
  command opens that same PDF in a new tab when available.
- On the homepage, `/calendar` opens the booking modal in place. `/feedback`
  opens the feedback form in a new tab, and `/now` opens in the current tab.
- Figure utilities with captions, alignment, and easy size control
- Search from the keyboard palette or the full search page. Type `@` for
  sections or `#` for tags, then press Tab or Space to apply a highlighted
  filter. In the palette, **Elsewhere** groups external `@` destinations.
  Click one or press Enter to open it in a new tab. Tab completes it as a
  chip so you can search destinations that support it. Type `/` to browse commands and
  press Esc to return to search. `/rss` opens the feed in a new tab. `/md` opens
  the current page’s Markdown or the site’s Markdown index if the page has no mirror.
  Use **Full search** in the palette to keep your
  query, filters, and matching options on the full page. Switch to **Pattern**
  for literal, case-sensitive, whole-word, or regex matching. Literal searches
  also link to a matching page title once when no passage on that page matches.
  Regex searches only scan passages. On the full
  search page, sort by relevance, date, title, or length. Wider screens offer
  Grouped and Flat views. Sections and tags appear in a sidebar when their
  labels fit on one line. Its `#` column counts matching pages. In tighter
  layouts, type `@` or `#`, or tap their shortcuts, for suggestions beneath
  the field. Phone results are grouped by
  page. With an empty query, Semantic lists eligible pages and Pattern waits for text. Filter
  completion skips sections and tags already applied. The search field
  underlines the active **Semantic** or **Pattern**
  mode. In Pattern mode, **Aa** toggles case sensitivity, underlined **ab**
  toggles whole-word matching, and `.*` toggles regex. Active modifiers use
  the same tint as applied filters, with the green rule underneath. Lists paginate at
  100 rows. When the result count would crowd the toolbar, it appears below
  the list, just before any page numbers. Search and listing controls update the current URL
  so Back, reload and shared links restore the query, filters and sort order.
  If semantic scoring leaves no eligible results, the current query's
  keyword matches remain visible with an explanatory label.

## Embedding a page

Open the command palette and run `/embed` to copy a responsive iframe for the
current page. The card shows its title and description and links back to the
original. Articles also show their section and publication date.

Each published page includes Open Graph and Twitter Card metadata and an
absolute oEmbed discovery link in its initial HTML. Posts get a 1200 × 630 PNG
title card at build time. Other pages use the site portrait. Consumers can request
`GET /oembed?url=<encoded-page-URL>&format=json`; positive integer `maxwidth`
and `maxheight` parameters constrain the returned iframe's dimensions.
Add `shape=square` for an optional 360 × 360 card. It shrinks to fit a narrower
column and honors either size limit. Full pages allow same-origin framing;
third-party sites should frame the dedicated card.
Card URLs mirror source paths, e.g. `/embed/blog/localizing-factual-recall/`.
WordPress discovery gets a sandbox-compatible card and a fallback link for
readers with JavaScript disabled.
New posts and tags get cards automatically. Register new standalone pages
in `src/lib/embed-pages.ts`. Use `SITE` at build time to select the public origin.

## Run Locally

```bash
npm ci
npm run dev
```

Then open `http://localhost:4321/`.

For local previews with the full font lab, initialize the private font
submodule and copy its webfonts to the ignored development directory:

```sh
git submodule update --init private/site-fonts
mkdir -p public/fonts
cp private/site-fonts/web/*.woff2 public/fonts/
```

Open `?fonts` on the development server to compare typefaces. Add
`?prose=airy` or `?prose=light` to compare body text at its natural proportions.

New content inherits the reading face (`--prose-font`) from `body`. Leave
the font family unset in ordinary components. Controls and interface regions
use the compact `--ui-font`. The two Fragment Sans faces use the same font
file, with more room for selected accents and descenders in the reading face.
The Markdown renderer handles simple paragraphs and linked headings at any
depth. Keep its selection wrappers private to the renderer. Mixed content
and free-form HTML use native selection bounds so controls and glyphs stay
visible when readers change fonts.

Fragment Sans uses weight 375 for ordinary text and a 7% vertical stretch.
Suisse Works uses Book (450) for page titles, article outline titles, and menu and search result titles.
Prose blocks and standard controls share these styles. In custom controls,
wrap the label in a `span.ui-text` so the stretch applies once to the text
and the surrounding hit target keeps its dimensions.

The search lens, footer profiles and crosspost icons share `--icon-size`
in `src/styles/global.css`. It follows the local font size. Adjust a logo's
visual weight once on `.icon-link[data-icon]` so both placements agree.
Keep the tap target independent of the size of the artwork.

For new text controls, ask what would survive a change of author and posts.
The site supplies menu labels. Authors supply the words in content links.
An `href` can serve either role.

- Write ordinary text links as `<a href="…">…</a>` anywhere on a page.
  They get a permanent rule and a rising green fill on each line.
  Use `.link-target` for a whole clickable row. Add `.text-link` to the
  inline label if it should be highlighted, leaving dates and padding clear.
  Linked headings use the reading metrics of their own typeface. Fragment
  Sans and Glare need room above slashes and accents. Suisse Works already
  has a taller inline box. The font lab switches these settings with the
  face, while headings without links retain their display metrics.
- Use `.menu-choice` when a label stays visible to show the current section,
  mode, sort order or open panel. Only the selected label gets an underline.
  Set `aria-current`, `aria-pressed`, `aria-expanded` or open the parent
  `details`. Examples include the header links and the homepage commands.
- Use `.menu-action` for a single action or a link that takes the reader
  out of the current view. Full search, PDF, Markdown, Citation, Code and the
  return link above an article title stay grey and underlined. The AI Agent
  Guide in the green footer uses the same permanent underline in white.

Both menu styles stay unchanged on hover. Wrap just the words in
`.menu-label` or `.ui-text` to keep the underline off an arrow or icon.
Keep keyboard focus visible on the whole control.

Use `I_CLOSE` from `src/lib/icons.ts` for dismiss buttons. Give the button
an accessible label and size the hit area independently of the SVG.

Clipped labels use a gradient at the end of the text. For a new single-line
label, place `fade-overflow` on the element that owns `overflow: hidden` and
`white-space: nowrap`. Its containing control keeps its full hit area.

Menu lists use straight dividers and a left accent on hover or focus. Palette
rows and search filters use filled highlights. Blog, Notes, Research, and the
post list for each tag can be sorted by date, title, or length. The tag index
lists tags by page count.

Build:

```bash
npm run build
```

## Article PDFs

`npm run build` installs the lockfile's Playwright Chromium headless shell
if needed and prints each published blog post, note and research article to
`article.pdf` beside its HTML. The build machine needs Chromium's system
libraries. On supported Linux hosts, `npx playwright install-deps chromium`
installs them. The browser runs only at build time.

Use `npm run preview` to review generated links. The Astro dev server only
shows explicitly supplied PDFs. After changing just `src/styles/pdf.css`,
run `npm run build:pdfs` to reprint the existing build. The renderer serves
assets from `dist` without making external requests. Keep article images
local. Audio and video become links.

The publication date sits above the left-aligned title. The title links to
the online article, where readers can find any crossposts. The byline and
optional credits stay together below the title. Each page shows the current
page and total page count.

PDF footnotes appear at the bottom of the page that cites them. The print
layout reserves space for the notes before placing each paragraph. If one
block and its notes exceed a full page, split the block or use a prepared PDF.

To use a prepared PDF, put the file in `public/papers/` and add
`pdf: "/papers/my-paper.pdf"` to the article frontmatter. The build checks
the local file and skips automatic generation for that article. An absolute
HTTPS URL also works and is left unverified. The separate `alsoOn` list
controls crosspost icons.

On article pages with a PDF, ⌘P on Apple keyboards or Ctrl+P elsewhere
opens the same link in a new tab when the browser allows it. The browser's
Print menu remains available.

## Working on search

Ranking lives in `src/lib/search-ranking.ts`. The search engine loads the
index and model, requests cloud scores, and publishes updates. The palette
(`src/scripts/search.ts`) and the full search page (`src/scripts/search-page.ts`)
subscribe independently. They share mode controls, filter completion, and
result formatting. Change full-page grouping and result eligibility in
`search-page-results.ts`, which supplies both the displayed rows and the
entries counted by the sidebar. The sidebar keeps the full index’s section
and tag order while each count tracks the distinct matching pages.

The Web Worker caches the embedding model after initial page load, or when
the search palette opens if that happens first. The palette previews keywords
immediately. Full search shows a progress message and publishes one list per
query. After 1.25 seconds it uses the best results already available. Late
scores cannot move a link under the reader's pointer. After a timeout,
**Retry** keeps the current matches visible and allows up to five seconds
for a fresh search.

Search combines passages matching all query terms (including suffix variants
and spelling corrections) with related passages from the browser model.
Cloudflare can reorder up to 30 of them. The remaining passages keep their
local order. A low score cannot delete a match. Exact titles lead in relevance
order. The grey message explains when search falls back to keywords.
The grey ring shows the reranker's estimated relevance for the linked
passage. These scores are uncalibrated and round independently. Scores
that would round to 100% show `>99%` with a small gap in the ring.
Local results and weak hits retained for their keywords have no percentage.
Data Saver skips the model download and uses the keyword shortlist for
cloud reranking.
When replacing either model asset, update the cache version in
`src/lib/search-model.worker.ts`.

### Regression tests

Install the test browsers once with `npx playwright install chromium webkit`,
then run `npm run test:search`. The suite starts the dev server on loopback and
uses a small fixture index and a controlled reranker response. To test a build
already being served, set `SEARCH_TEST_URL` to its local origin. Set
`PLAYWRIGHT_CHROMIUM_CHANNEL=chrome` to use an installed copy of Chrome.

## Agent interfaces

Start at `/agents/` or use the palette command `/agents` (alias `/mcp`).
Edit the guide in `src/content/pages/agents.md`. It uses the article layout
and is available to agents as collection `pages`, slug `agents`. Standalone
pages stay out of the writing feed and follow posts in date-sorted listings.
The footer link is marked `data-nosnippet` to exclude its text from Google snippets.

On the site Worker, GET and HEAD requests for articles, the homepage,
`/now/` and `/agents/` default to HTML. Send `Accept: text/markdown` to request Markdown
at the same URL. HTML wins ties with an explicit `text/html`.
HTML responses advertise the raw URL via a `Link` header, and both formats
send `Vary: Accept`. Run `npm run preview` to try both formats locally.

```sh
curl -I http://127.0.0.1:8787/now/
curl -H 'Accept: text/markdown' http://127.0.0.1:8787/now/
```

The Worker uses the published catalog to identify these pages. Keep
`assets.run_worker_first` in `wrangler.jsonc` in sync with new content routes.
On static hosts or the Astro dev server, use the direct `raw_url` instead.

The catalog, portable Markdown, BibTeX, feed, sitemap and section index are
static. The site Worker handles `/api/posts.json` and `/api/search.json`
using those assets. Search matches authors and descriptions once per article
alongside titles, tags and section text. The index stores each KaTeX expression
once as TeX while the article retains its visual layout and MathML.
Catalog entries and search results include `code_url` (null when absent)
and `mirrors` (an array of `kind` and
`url` pairs from `alsoOn`). Neither route calls Workers AI.

WebMCP and remote MCP expose the same ten tools from `src/lib/agent-tools.mjs`.
Remote MCP uses Streamable HTTP without credentials. On the content site,
WebMCP uses the site Worker for `list_posts`, `search` and `get_embed`. Run
`npm run preview` to test these locally. Articles and citations still come
from static files. Use `get_site_info` for email and site links, `get_random_post`
for a random article, and `get_embed` for iframe HTML.

Send the negotiated `MCP-Protocol-Version` header on each tool call. For
`2025-06-18` and later, read successful results from `structuredContent`.
The required `content` array stays empty to avoid duplicating long articles.
Clients using `2025-03-26` or omitting the header receive JSON text in
`content[0].text`. Tool errors use text for all versions.

On the content site, WebMCP uses the configured MCP endpoint for
`book_meeting` and `send_feedback`. The separate landing page uses it for
all tools. Both sites load the client with the page and register all tools
in parallel when the browser supports WebMCP.
The browser Origin check applies to cross-origin requests. Only
`send_feedback` writes externally and requires explicit authorization. Kaushik welcomes feedback from both humans
and AIs on any topic. The `sender` field answers the Google Form question
“Whose opinions are you sharing?” Choose `Human` when conveying a human’s
opinions and `AI` (the default) for an AI’s own opinions. Contact is optional.
Keep `FEEDBACK_INVITATION` in `src/lib/site-actions.mjs` and the guide in
`src/content/pages/agents.md` aligned with the [feedback form](https://forms.gle/k9dc6qC48kgQvR9y7).
Its `submitted: true` receipt means the request to the feedback form
completed with an HTTP success status. This replaces `delivered: true`.
The form doesn't confirm that Kaushik received the message. Never retry
automatically.

The MCP Worker uses Cloudflare rate limit bindings for up to 120 RPC
messages and three feedback submissions per IP per minute. Each Cloudflare
location counts separately, so these are approximate limits. Legacy batches
are capped at ten messages and counted individually. On HTTP 429, wait for
`Retry-After` (60 seconds). WebMCP never retries feedback automatically.
Missing bindings return 503. Keep both namespace IDs distinct from other
limits in this Cloudflare account.

### Remote MCP discovery

The Streamable HTTP endpoint is `https://mcp.kaushikreddy.xyz`. Use that
URL directly, without adding a path. `/agents/#mcp` has a copy button,
and copyable client settings. `/llms.txt` advertises the URL
near the top. A client decides whether to offer or enable a connection.

If a Python client receives Cloudflare 1010, identify the application with
its own descriptive `User-Agent` header as suggested by
[Cloudflare](https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-1xxx-errors/error-1010/).
This keeps the site's Browser Integrity Check in place.

The [MCP Server Card extension](https://github.com/modelcontextprotocol/ext-server-card/blob/main/docs/discovery.md)
describes the connection. The main site, the separate landing page and the
MCP host serve these public documents with wildcard CORS.

- `/.well-known/ai-catalog.json` follows the [AI Catalog 0.9 release candidate](https://github.com/Agent-Card/ai-catalog/blob/main/specification/ai-catalog.md).
  Its entry points to the MCP host's `/server-card`.
- `/.well-known/mcp/server-card.json` serves the same card as plain JSON
  for clients looking at the older path.

`mcp/server.json` is the [Registry manifest](https://modelcontextprotocol.io/registry/remote-servers).
It supplies the server identity and version for the card and handshake.
Use `(cd mcp && mcp-publisher validate server.json)` after changing it.
Deployment does not publish a Registry listing. First verify discovery and
an anonymous tool call against the live hosts. Publishing under
`xyz.kaushikreddy/writing` requires [domain authentication](https://modelcontextprotocol.io/registry/authentication)
for `kaushikreddy.xyz`. Only public verification material belongs in DNS
or the landing site. Keep the signing key outside this repository.

### Tool usage

Use `list_posts` with `limit: 1` for the newest post and `get_post` with
`collection: "pages", slug: "now"` for the Now page. Results include page URLs.
`/actions.json` maps the command palette to the shared tools.

Only `query` is required for `search` (use `q` over HTTP). By default it returns
up to eight keyword matches by relevance. Filter by `collection` or `tag`,
or set `limit` (1–100). Use `mode: "exact"` for a phrase. Enabling
`case_sensitive` or `whole_word` also selects literal matching. For related
concepts use `mode: "semantic"` without those flags. It loads the local model
on demand and returns keyword matches with a warning if the model is missing.

For regex, set `regex: true` on the same search tool. For example,
`{"query":"causal (tracing|inference)","regex":true}` or
`/api/search.json?q=causal+(tracing%7Cinference)&regex=true`. Omit surrounding
slashes. The HTTP API and both MCP interfaces use RE2JS. Patterns can
combine with `case_sensitive` and `whole_word`, but not semantic search.
Lookaround, backreferences and patterns matching empty text are unsupported.
Queries exceeding 128 characters, the repetition budget, 256 compiled
instructions or the scan budget return an error. Search uses the first match
per field. Narrow a large search by collection or tag.

The palette and full search page keep JavaScript regex syntax. A dedicated
Web Worker runs each pattern, including patterns from shared URLs, and sends
back counts and offsets for highlighting. A new search cancels the previous
one. The browser terminates the worker after one second. On Cloudflare,
the safeguards are bounded work and the platform CPU limit. A JavaScript
timer cannot interrupt a synchronous match.

Calling `book_meeting` without arguments returns links. To check public
availability, pass an event, for example
`{"event":"15min","days":3,"time_zone":"America/Los_Angeles"}`.
The optional `start` is a local YYYY-MM-DD date. Defaults are today, seven
days and UTC. `available_starts` contains ISO timestamps, an empty array if
there are no slots, or null if Cal.com is unavailable. A person must confirm
on Cal.com. No calendar credentials or booking writes are involved.

The normal `npm run build` (including the CI build) regenerates these assets
from published Markdown. The guide uses permanent pages as examples.
The short index links a current tag when available. New tags need no
registration. A content edit only requires the site build and deployment.
Redeploy the separate MCP Worker when its code, shared tools or origin change.
Use `draft: true` to exclude an article from the site and its exports.
**Files in `public/` are still published**, even if only a draft links to them.
Keep unpublished PDFs and images outside `public/` until release.

Optional frontmatter fields include `credits` (see [article credits](#article-credits-and-research-publications)), `authors` (metadata only), [`bibtex`](#bibtex-citations), `pdf`
(a site-relative path or HTTPS URL) and, for research, `code` (an HTTPS
URL that takes precedence over a GitHub mirror in `alsoOn`).

For a scholarly paper, set `scholarly: true` and specify the full paper as
a local `pdf` under that article’s URL, for example
`/research/my-paper/paper.pdf`. The build checks the file. Ordinary web
articles omit Scholar metadata.

Run `npm run test:agents` for an isolated production build with replacement
articles, unfamiliar tags, a draft and a nested post. Use `npm run preview`
to test embeds and Cloudflare response headers at `http://127.0.0.1:8787/`.
Use `PORT=8790 npm run preview` to change both the listening port and the
origin in generated links. A static server cannot serve filtered HTTP queries.

For an independent retest, use a separate checkout. Run the following from
its root, with the last command in a second terminal. Discovery and WebMCP
use the local endpoints. The guide’s copyable client settings always show
the public URL from the registry manifest. Use the local endpoint for tests.

```sh
SITE=http://127.0.0.1:8787 PUBLIC_MCP_URL=http://127.0.0.1:8788 npm run build
npx wrangler dev --local --port 8787
npx wrangler dev --local --config mcp/wrangler.toml --port 8788 --var SITE_ORIGIN:http://127.0.0.1:8787 --var PUBLIC_MCP_URL:http://127.0.0.1:8788
```

Start at `http://127.0.0.1:8787/`. Check the guide with JavaScript disabled,
then use a WebMCP-capable browser and a Streamable HTTP client separately.
Compare the section link, Markdown and BibTeX for the same search hit.
Leave `send_feedback` untouched even in local previews.

Deploy the site before updating the separate MCP Worker with `npm run deploy:mcp`.
For a different host, set `SITE` for the site build and point the MCP Worker's
`SITE_ORIGIN` at that same origin. When overriding the endpoint, set
`PUBLIC_MCP_URL` for both site builds and the MCP Worker. Keep the registry
manifest aligned with the public endpoint.

## Deployment

> **Full site launch only**
>
> Retire the temporary `kaushikreddy-landing` Worker when Astro takes over
> `kaushikreddy.xyz` and `www.kaushikreddy.xyz`. Follow the
> [launch checklist](TODO.md#content--launch). Until then, `npm run deploy:public`
> publishes only the temporary links page.

Every push to `main` triggers Cloudflare Workers Builds to rebuild and deploy
`dev.kaushikreddy.xyz`. The build runs `npm run build:dev-ci`, verifies the
production webfonts from the pinned `private/site-fonts` submodule, and
rebuilds the search index and article PDFs. A successful build runs
`npx wrangler deploy`. You can follow the Cloudflare check on the GitHub commit.

For a manual dev deployment, run `npm run deploy`. To update a font,
push it to the private font repository, then commit the new submodule
revision in the site repository.
Run `npm run build:landing` to stage `landing/assets` with the discovery
documents and a short `llms.txt` in `landing/dist`. This build omits articles.
`npm run deploy:public` rebuilds and publishes that separate landing page
at `kaushikreddy.xyz` and `www.kaushikreddy.xyz`.
Both domains temporarily redirect known content and API reads to the site
Worker (`SITE_ORIGIN` or the default content origin). They keep their homepages,
discovery documents and WebMCP client local. Allow the two exact browser
origins in the remote Worker's `ALLOWED_ORIGINS`. Keep the official website
and MCP addresses in `mcp/server.json` independent of this routing.

Each production build stages the WOFF2 files declared in
`src/styles/fonts.css` from the private submodule. Local builds can also
use `public/fonts/` when the submodule is unavailable. The deployed site
serves these webfonts to visitors. Desktop originals and font-lab candidates
stay out of the build output.

The site uses WOFF2. If your local package only has TTF or OTF files, generate
the web versions next to them:

```sh
for font in public/fonts/*.otf public/fonts/*.ttf; do
  [ -f "$font" ] || continue
  [ -f "${font%.*}.woff2" ] || uvx --from 'fonttools[woff]' fonttools ttLib.woff2 compress "$font"
done
for font in SuisseWorks-Book SuisseIntlMono-Regular; do
  uvx --from 'fonttools[woff]' pyftsubset "public/fonts/$font.woff2" \
    --flavor=woff2 --layout-features='*' \
    --unicodes='U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD' \
    --output-file="public/fonts/$font-Latin.woff2"
done
```

## Authoring Workflow

1. Add a Markdown file in `src/content/blog`, `src/content/notes` or `src/content/research`.
2. Include frontmatter:

```md
---
title: "Post title"
description: "Optional summary"
pubDate: 2026-02-07
tags: ["example"]
---
```

3. Write normal Markdown.

### Article outlines

Blog, Notes and Research articles with section headings get an outline at
400 words or more. Add `outline: true` or `outline: false` to Markdown frontmatter
to override that default. Articles without section headings omit the outline.

### Selected Writing

Add `selected: 1` to an article's frontmatter to feature it on the homepage.
Use positive integers to order selections across Blog, Notes and Research.
Lower numbers appear first. Drafts and unmarked articles stay off this list.

### Article credits and research publications

Most posts can omit credits. To show names and affiliations after the
endnotes and before Crossposted, add a `credits` block inside the Markdown
frontmatter, between the two `---` lines. It works in Blog, Notes and Research.

```yaml
credits:
  authors:
    - name: Alex Chen
      equal: true
      affiliations: [Example University, Example Institute]
    - name: Sam Rivera
      equal: true
      affiliations: [Example Institute]
  notes: "Alex designed the experiments. Sam analysed the results."
```

List authors in byline order. Affiliations and notes are optional. Each
shared institution gets one number, in order of first appearance. Everything
is visible without an expander.

For one equal contribution group, put `equal: true` on the authors who
share credit, wherever they appear in the list. Omit it for everyone else.
For independent groups, use the same label within each group, for example
`equal: A` on the first three and `equal: B` on the next two. Each group
needs at least two authors. The site assigns symbols in byline order
and names each group below the affiliations. The symbols stay out of
citations and author metadata.

Collection and tag indexes show the title, description, date and word count.
Author names feed citations, author search and the PDF byline.
For metadata alone, use a top-level `authors` list of names instead.
If both are present, `credits.authors` takes precedence. The default author
is Kaushik Reddy. Neither a default nor a top-level list adds a credits
section or a divider to the article.

An explicit `code` URL takes priority over a GitHub link in `alsoOn`.
Generated PDFs keep the byline, affiliations, author notes and code link in
the header. The usual `pdf` override still applies.

### BibTeX citations

**Citation** copies the same BibTeX entry as `/cite` and `citation.bib`.
**PDF** and **Markdown** open in new tabs. The Markdown link and `/md`
open a UTF-8 plain-text copy under `/markdown/` so browsers can display the
source directly. The `/raw/` endpoint keeps its `text/markdown` media type.

Most posts need no extra fields. The site generates an `@misc` entry
from the title, the authors in byline order and `pubDate`. It includes both
the year and full publication date. Edits to `updatedDate` leave the citation
alone. The key uses the first author's surname, year and article path.

The URL defaults to the article's canonical address. To cite an arXiv
crosspost, add its link under `alsoOn` in the Markdown frontmatter.

```yaml
alsoOn:
  - kind: arxiv
    url: https://arxiv.org/abs/2501.12345v2
```

The first recognized arXiv paper link supplies the abstract URL, `eprint`
and `archivePrefix`. Explicit version numbers are preserved. The site uses
the post's publication date even if the preprint appeared earlier.

For a publisher's citation, a DOI, a different publication date or a
specific citation key, paste the complete entry into a top-level `bibtex`
block. Use the literal block syntax below to preserve line breaks and TeX
commands.

```yaml
bibtex: |
  @article{chen2026models,
    author = {Alex Chen and Sam Rivera},
    title = {{Testing a Smaller Model}},
    journal = {Example Journal},
    year = {2026},
    url = {https://example.org/paper}
  }
```

This replaces the entire generated citation. The site does not parse the
entry to populate the visible credits or validate its BibTeX syntax.

## Formatting Rules

- Inline math: `$...$`
- Display math: `$$...$$`
- Inline code: `` `code` ``
- Code blocks:

````md
```python
print("hello")
```
````

### Sidenotes / Footnotes

```md
Sentence with a note.[^my-note]

[^my-note]: Footnote text.
```

On wide screens, hovering or focusing a reference or its margin note highlights
the pair. Click the reference or the note number to copy its link. The note
text is selectable. On narrow screens, tap a reference to open its note
below the paragraph. Tap again or use the close button to dismiss it.
Endnotes remain at the bottom and work without JavaScript. Click
the numbered chip at the start of an endnote or click its text to return
to the reference. Links inside the note open their own destinations.

Each citation gets its own number, even if it uses the same Markdown footnote
label again. Immediately consecutive citations of the same label use *Ibid.*
for the later note. A repeat after another citation shows the full note again.

### Figures with Caption + Alignment + Dimensions

Markdown images and HTML figures are rendered with native lazy loading and
asynchronous decoding. Local public images also get dimensions at build time
so the browser can reserve space while they load. For an image that should
load immediately, use an `<img>` with `loading="eager"`.

Use this block directly in Markdown:

```html
<figure class="post-figure align-right" style="--figure-width: 18rem; --figure-height: 12rem;">
  <img src="/images/example.svg" alt="description" />
  <figcaption>Caption text.</figcaption>
</figure>
```

- Alignment classes: `align-left`, `align-center`, `align-right`
- Width control: `--figure-width`
- Optional height control: `--figure-height`
