import { US_STATES } from "../../../core/config/states.ts";

export type PageWhere = { words?: string; city?: string; state?: string; discipline?: string };

/** "Utah", "utah" and "UT" all mean UT, which is how a page keeps its state. Null when it is no US state. */
export function stateCode(state: string): string | null {
  const s = state.trim().toLowerCase();
  return US_STATES.find(([code, name]) => code.toLowerCase() === s || name.toLowerCase() === s)?.[0] ?? null;
}

/** Members type a discipline their own way, so look for "barrel racing", "Barrel racing" and "Barrel Racing". */
export function disciplineSpellings(discipline: string): string[] {
  const typed = discipline.replace(/[{}"\\,]/g, " ").trim();
  const low = typed.toLowerCase();
  const first = low.charAt(0).toUpperCase() + low.slice(1);
  const every = low.replace(/(^|\s)\S/g, (c) => c.toUpperCase());
  return [...new Set([typed, low, first, every])];
}

const stems = (words: string) => words.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).map((w) => w.replace(/s$/, ""));

/** "barrels" fits a page that says "Barrel racing": every word asked for starts a word on the page. */
export function fitsDiscipline(asked: string, onPage: readonly string[] | null | undefined): boolean {
  const want = stems(asked);
  return want.length > 0 && (onPage ?? []).some((d) => { const has = stems(d); return want.every((w) => has.some((h) => h.startsWith(w))); });
}

// A star or a backslash is a wildcard to the search, never part of what a member meant.
export const plainWords = (words = "") => words.replace(/[*\\]/g, " ").trim();
/** "Jo" is a name to look for. Blanks, signs and a lone letter are not: they would match nearly every page. */
export const isName = (words?: string) => /[\p{L}\p{N}][^\p{L}\p{N}]*[\p{L}\p{N}]/u.test(plainWords(words));
const hasLetter = (words: string) => /[\p{L}\p{N}]/u.test(words);
export const searchWords = (words?: string) => { const w = plainWords(words); return hasLetter(w) ? w : undefined; };

/** The directory's rule: a young rider's page is found by its own name, never listed by place, words or discipline. */
export const isListing = (where: PageWhere) => !isName(where.words) || Boolean(where.city || where.state || where.discipline);
export const byWords = (w: string) => [`name.ilike.${w},about.ilike.${w},city.ilike.${w}`, `name.ilike.${w},is_minor.eq.false`] as const;

// What a page search reads. Kept beside the filters: the row test reads the horse columns from app-records-shared.
export const PAGE_COLS = "id,slug,kind,name,city,state,about,disciplines";
