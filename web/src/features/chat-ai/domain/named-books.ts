import type { Association } from "@/lib/rules/associations";

type Book = { title: string; publisher: string | null };

const says = (text: string, a: Association) => new RegExp(`\\b${a.short}\\b`, "i").test(text) || text.toLowerCase().includes(a.name.toLowerCase());

/** When a question names associations, another association's rules are left out, and the ones with nothing to show are named. */
export function onlyNamedBooks<T extends Book>(query: string, rows: T[], known: Association[]): { rows: T[]; missing: Association[] } {
  const asked = known.filter((a) => says(query, a));
  if (!asked.length) return { rows, missing: [] };
  const book = (r: Book) => `${r.title} ${r.publisher ?? ""}`;
  return {
    rows: rows.filter((r) => asked.some((a) => says(book(r), a)) || !known.some((a) => says(book(r), a))),
    missing: asked.filter((a) => !rows.some((r) => says(book(r), a))),
  };
}
