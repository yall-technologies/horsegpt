import { need } from "../../../core/data/need.ts";
// Groups the many spellings of one owner or breeder ("Garrett, Jamie", "Darrell & Jamie Garrett", "Jamie Garrett Byrdstown, TN")
// into one entry for display. Nothing is changed in the data: only the page shows the merged list.

// A name with a town and state on the end ("Jamie Garrett Byrdstown, TN") has at least this many words.
const MIN_WORDS_WITH_PLACE = 3;
export type NamedRow = { slug: string; name: string; n: number | null };
export type NameGroup<T extends NamedRow = NamedRow> = { primary: T; variants: T[]; n: number | null };

const SUFFIX = new Set(["llc", "inc", "incorporated", "corp", "co", "company", "ltd", "lp", "ranch", "ranches", "farm", "farms", "stables", "stable", "partnership", "and", "the"]);
const US_STATE = /,\s*[A-Za-z]{2}\s*$/;

type Parsed = { last: string; firsts: string[] };

const clean = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9&,\s]/g, " ").replace(/\s+/g, " ").trim();

/** Surname plus the first names (or initials) found in one listed name. */
export function parseName(raw: string): Parsed {
  let s = clean(raw);
  const hadState = US_STATE.test(s);
  if (hadState) s = s.replace(US_STATE, "").trim();
  let toks: string[];
  if (s.includes(",") && !hadState) {
    // "Garrett, Jamie" or "Garrett, Jamie & Darrell"
    const [last = "", rest = ""] = s.split(",", 2).map((x) => x.trim());
    toks = [...rest.replace(/&/g, " ").split(" "), ...last.split(" ").slice(-1)];
  } else {
    toks = s.replace(/,/g, " ").replace(/&/g, " ").split(" ");
  }
  toks = toks.filter((t) => t && !SUFFIX.has(t));
  // A trailing town ("Jamie Garrett Byrdstown, TN") sits after the surname: drop it when a state came with it.
  if (hadState && toks.length >= MIN_WORDS_WITH_PLACE) toks = toks.slice(0, -1);
  if (!toks.length) return { last: "", firsts: [] };
  const last = toks[toks.length - 1] ?? "";
  return { last, firsts: toks.slice(0, -1) };
}

const firstsMatch = (a: string[], b: string[]) => a.some((x) => b.some((y) => x === y || (x.length === 1 && y.startsWith(x)) || (y.length === 1 && x.startsWith(y))));

/** Merge rows that are plainly the same household or business: same surname and a shared first name or initial. */
export function groupNameVariants<T extends NamedRow>(rows: T[]): NameGroup<T>[] {
  const parsed = rows.map((r) => ({ r, p: parseName(r.name) }));
  const parent = rows.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find((parent[i] ?? 0))));
  for (let i = 0; i < rows.length; i++) {
    for (let j = i + 1; j < rows.length; j++) {
      const a = need(parsed[i], "parsed[i]").p, b = need(parsed[j], "parsed[j]").p;
      if (!a.last || a.last !== b.last) continue;
      if (need(rows[i], "rows[i]").slug === need(rows[j], "rows[j]").slug || firstsMatch(a.firsts, b.firsts) || (!a.firsts.length && !b.firsts.length)) parent[find(j)] = find(i);
    }
  }
  const by = new Map<number, T[]>();
  rows.forEach((r, i) => by.set(find(i), [...(by.get(find(i)) ?? []), r]));
  return [...by.values()].map((g) => {
    const sorted = [...g].sort((x, y) => (y.n ?? 0) - (x.n ?? 0) || x.name.length - y.name.length);
    const known = g.filter((x) => x.n != null);
    return { primary: need(sorted[0], "name group"), variants: sorted.slice(1), n: known.length ? known.reduce((t, x) => t + (x.n ?? 0), 0) : null };
  });
}
