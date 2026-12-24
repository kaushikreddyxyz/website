import { defineCollection, z } from "astro:content";

const creditText = z.string().trim().min(1);
// YAML's literal block syntax (bibtex: |) preserves TeX commands and line breaks.
const bibtex = z.string().trim().min(1).optional();
const credits = z.object({
  authors: z.array(z.object({
    name: creditText,
    equal: z.union([z.boolean(), creditText]).optional(),
    affiliations: z.array(creditText).default([]),
  })).nonempty(),
  notes: creditText.optional(),
}).refine(({ authors }) => authors.every(author =>
  !author.equal || authors.some(other => other !== author && other.equal === author.equal)
), {
  path: ["authors"],
  message: "Each equal contribution group needs at least two authors with the same equal value.",
});

// Shared schema for all written content (blog, notes, research).
const writing = z.object({
  title: z.string(),
  description: z.string().max(220).optional(),
  pubDate: z.coerce.date(),
  updatedDate: z.coerce.date().optional(),
  outline: z.boolean().optional(),
  selected: z.number().int().positive().optional(),
  draft: z.boolean().default(false),
  // Only an explicit credits block adds a section to the article.
  credits: credits.optional(),
  bibtex,
  authors: z.array(creditText).nonempty().optional(),
  authorNotes: creditText.optional(),
  pdf: z.union([
    z.string().regex(/^\/(?!\/)[^\\\s?#]+\.pdf$/i),
    z.string().url().startsWith("https://"),
  ]).optional(),
  tags: z.array(z.string()).default([]),
  scholarly: z.boolean().default(false),
  // Mirrors of this piece elsewhere, rendered as small icons below the post.
  alsoOn: z
    .array(
      z.object({
        kind: z.enum(["lesswrong", "substack", "pdf", "scholar", "arxiv", "x", "github"]),
        url: z.string(),
      })
    )
    .default([]),
});

const blog = defineCollection({ type: "content", schema: writing });
const notes = defineCollection({ type: "content", schema: writing });
const research = defineCollection({
  type: "content",
  schema: writing.extend({
    code: z.string().url().startsWith("https://").optional(),
  }),
});

const page = z.object({
  title: z.string(),
  bibtex,
  description: z.string().optional(),
  draft: z.boolean().default(false),
  pubDate: z.coerce.date().optional(),
  updated: z.coerce.date().optional(),
  name: z.string().optional(),
  portrait: z.string().optional(),
  social: z
    .array(z.object({ label: z.string(), url: z.string() }))
    .default([]),
});

// An article can have a permanent URL outside the chronological collections.
const pages = defineCollection({
  type: "content",
  schema: z.discriminatedUnion("article", [
    page.extend({ article: z.literal(false).optional() }),
    page.merge(writing).extend({ article: z.literal(true) }),
  ]),
});

export const collections = { blog, notes, research, pages };
