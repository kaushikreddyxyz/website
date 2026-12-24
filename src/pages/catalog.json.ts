import type { APIRoute } from 'astro';
import { catalog } from '../lib/catalog';

export const GET: APIRoute = async ({ site, url }) => {
  const docs = await catalog(import.meta.env.DEV ? url.origin : site!.origin);
  // The public catalog points to citation_url for both manual and generated entries.
  return Response.json({ posts: docs.map(({ bibtex, ...post }) => post) });
};
