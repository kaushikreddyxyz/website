import { defineConfig } from "astro/config";
import { SKIP, visit } from "unist-util-visit";
import rehypeKatex from "rehype-katex";
import rehypeRaw from "rehype-raw";
import rehypeContentImages from "./scripts/rehype-content-images.mjs";
import rehypeFootnotes from "./scripts/rehype-footnotes.mjs";
import rehypeTableCells from "./scripts/rehype-table-cells.mjs";
import { productionFontAssets } from "./scripts/site-fonts.mjs";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";

import cloudflare from "@astrojs/cloudflare";
import { DEFAULT_ORIGIN, CAL_URL, FEEDBACK_FORM_URL } from "./src/lib/site-actions.mjs";

// Bare email addresses stay plain text: GFM's autolink-literal would wrap
// every literal address in a mailto link, but the site's convention is a
// copyable unit (data-copy) next to plain text instead. Intentional
// [text](mailto:...) links are untouched — only autolinks, where the
// display text IS the address, get unwrapped.
function remarkPlainEmails() {
  const walk = (node) => {
    if (!node.children) return;
    node.children = node.children.map((child) => {
      if (
        child.type === "link" &&
        typeof child.url === "string" &&
        child.url.startsWith("mailto:") &&
        child.children?.length === 1 &&
        child.children[0].type === "text" &&
        child.url.slice(7) === child.children[0].value
      ) {
        return child.children[0];
      }
      walk(child);
      return child;
    });
  };
  return (tree) => walk(tree);
}

// " --- " in prose becomes a spaced em dash (smartypants leaves it alone).
function remarkEmDash() {
  const walk = (node) => {
    if (node.type === "text" && typeof node.value === "string") {
      node.value = node.value.replace(/ --- /g, " — ");
    }
    if (node.children) node.children.forEach(walk);
  };
  return (tree) => walk(tree);
}

// Keep disclosure labels in Markdown and add the trailing icon at build time.
function rehypeSummaries() {
  return tree => visit(tree, { type: "element", tagName: "summary" }, node => {
    node.children.push({
      type: "element", tagName: "svg",
      properties: { className: ["summary-chevron"], ariaHidden: "true", width: "1em", height: "1em" },
      children: [{
        type: "element", tagName: "use", properties: { href: "/icons/navigation.svg#chevron-right" }, children: [],
      }],
    });
  });
}

// Keep native selection inside each line of ordinary prose. Leave rich
// content such as equations, footnotes and figures to its own layout.
function rehypeProseLines() {
  const isProseInline = node => node.type === "text" ||
    // An empty copy marker adds a button after rendering. The surrounding
    // text still needs the same selection bounds as any other paragraph.
    (node.tagName === "span" && node.properties?.dataCopy !== undefined && !node.children.length) ||
    (["a", "em", "strong", "b", "i"].includes(node.tagName) && node.children.every(isProseInline));
  const span = (className, children) => ({
    type: "element", tagName: "span", properties: { className: [className] }, children,
  });
  // A link paints its own hover and underline. Give adjacent text a separate
  // inline box so its selection can end just above that underline.
  function wrapPlainText(node) {
    if (node.type === "text") return span("prose-words", [node]);
    if (node.tagName !== "a") node.children = node.children.map(wrapPlainText);
    return node;
  }
  const hasLink = node => node.tagName === "a" || node.children?.some(hasLink);
  // Apply the same treatment inside quotes, notes and nested Markdown.
  // A complex paragraph keeps the browser's own selection bounds.
  return tree => visit(tree, "element", node => {
    if (["pre", "code", "svg", "math", "script", "style"].includes(node.tagName)) return SKIP;
    if (node.tagName !== "p" && !(/^h[1-6]$/.test(node.tagName) && hasLink(node))) return;
    if (node.children.every(isProseInline)) {
      node.children = [span("prose-text", node.children.map(wrapPlainText))];
    }
    return SKIP;
  });
}

export default defineConfig({
  // Keep the content store local even when a test build shares node_modules.
  cacheDir: "./.astro/cache",
  site: process.env.SITE || DEFAULT_ORIGIN,
  redirects: {
    "/calendar": { status: 302, destination: CAL_URL },
    "/feedback": { status: 302, destination: FEEDBACK_FORM_URL },
  },
  // Speculative loading: prefetch same-site links on hover/focus (desktop)
  // and on touchstart (mobile) for near-instant navigations.
  prefetch: {
    prefetchAll: true,
    defaultStrategy: "hover",
  },

  markdown: {
    smartypants: true,
    remarkPlugins: [remarkGfm, remarkMath, remarkEmDash, remarkPlainEmails],
    // Parse authored HTML figures too, so their images get the same defaults as Markdown images.
    rehypePlugins: [rehypeKatex, rehypeRaw, rehypeSummaries, rehypeContentImages, rehypeFootnotes, rehypeTableCells, rehypeProseLines],
    syntaxHighlight: "shiki",
    shikiConfig: {
      themes: {
        light: "github-light-high-contrast",
        dark: "github-dark-high-contrast",
      },
      wrap: false,
    },
  },

  integrations: [productionFontAssets()],
  adapter: cloudflare()
});
