import { asView, type View } from "../../domain/library";
import { isId } from "../../domain/is-id";
import { FIELD } from "../../config/limits";

// What the member asked the library for, read from and written to the page's address, so Back and a saved link both work.
export type LibraryQuery = { view: View; words: string; kind: string | null; horse: string | null; page: number };
export type LibraryParams = Partial<Record<"view" | "q" | "kind" | "horse" | "page", string | string[]>>;

const MOST_PAGES = 200;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() ?? "";

export function readQuery(p: LibraryParams): LibraryQuery {
  const kind = one(p.kind);
  const horse = one(p.horse);
  const page = Math.floor(Number(one(p.page))) || 1;
  return { view: asView(one(p.view)), words: one(p.q).slice(0, FIELD.line), kind: /^[a-z_]{2,40}$/.test(kind) ? kind : null, horse: isId(horse) ? horse : null, page: Math.min(Math.max(page, 1), MOST_PAGES) };
}

export function libraryHref(q: Partial<LibraryQuery>): string {
  const s = new URLSearchParams();
  if (q.view && q.view !== "all") s.set("view", q.view);
  if (q.words) s.set("q", q.words);
  if (q.kind) s.set("kind", q.kind);
  if (q.horse) s.set("horse", q.horse);
  if (q.page && q.page > 1) s.set("page", String(q.page));
  return s.size ? `/uploads?${s}` : "/uploads";
}
export const isFiltered = (q: LibraryQuery) => Boolean(q.words || q.kind || q.horse);
