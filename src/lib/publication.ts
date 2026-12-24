import type { CollectionEntry } from "astro:content";

type Writing = CollectionEntry<"blog">["data"];

// Author metadata is independent of whether a byline is visible.
export function articleAuthors(data: Writing | null) {
  return data?.credits?.authors.map(author => author.name) ?? data?.authors ?? ["Kaushik Reddy"];
}

export function articleCredits({ credits, authorNotes }: Writing) {
  if (!credits) return;

  // Shared institutions get one number, in order of first appearance.
  const institutions = [...new Set(credits.authors.flatMap(author => author.affiliations))];
  // Contribution symbols follow first appearance, independently of affiliation numbers.
  const groups = [...new Set(credits.authors.flatMap(a => a.equal ? [a.equal] : []))];
  const symbols = ["*", "†", "‡", "§", "¶", "‖"];
  const contributions = groups.map((group, i) => ({
    symbol: symbols[i % symbols.length].repeat(1 + Math.floor(i / symbols.length)),
    names: new Intl.ListFormat("en-US").format(credits.authors.filter(a => a.equal === group).map(a => a.name)),
  }));
  const authors = credits.authors.map(({ name, affiliations, equal }) => ({
    name,
    symbol: equal ? contributions[groups.indexOf(equal)].symbol : undefined,
    numbers: institutions.flatMap((institution, i) => affiliations.includes(institution) ? [i + 1] : []),
  }));
  return { authors, institutions, contributions, notes: credits.notes ?? authorNotes };
}

export function publication(data: CollectionEntry<"research">["data"]) {
  return {
    credits: articleCredits(data),
    code: data.code ?? data.alsoOn.find(link => link.kind === "github")?.url,
  };
}
