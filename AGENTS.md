# Design decisions

Start a fix by identifying which pages or controls share the behavior. Test a second example and a nearby case that should stay unchanged. When an exception really is local, leave its reason beside the code and say what would justify generalizing it.

- `publishedWriting()` supplies article routes and listings. Use `WRITING_COLLECTIONS` for the shared collection names. The header has its own presentation order.
- `Post.astro` opts into reading tools through `data-article-body`. A standalone page like the Guide can opt into the article schema with `article: true` and use the same layout, tags and exports. A standalone page can use `.post-content` for typography or `data-search-content` for indexing independently.
- The build prints all public routes in the embed catalog. To reprint individual pages after a build, use `npm run build:pdfs -- /agents/ /now/`.
- Section controls belong to the body’s eligible headings. Reuse `isSectionHeading` even on short pieces with no outline. Keep nested controls, keyboard access and the hidden footnote label in mind.
- Content links have a permanent underline and a rising tint. `.menu-choice` marks a persistent selection. `.menu-action` always has an underline. Use `.with-icon` for inline SVG spacing outside menus.
- The palette and full search share query and filter behavior in `search-controls.ts`. Pagination, grouping and sort state belong to full search.
- Follow the import order in `src/styles/global.css`. Keep layout rules with their component. When a breakpoint changes JavaScript behavior too, share it through `src/styles/media.mjs` and test both sides. PostCSS expands each named query as a whole.
