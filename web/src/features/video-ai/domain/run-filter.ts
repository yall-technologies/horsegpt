import type { RunWant } from "../data/runs.ts";
import { isYmd } from "../../../../lib/care-dates.ts";
import { UUID } from "./form.ts";
// The filters a list of runs keeps in its address. Anything odd in the address is left out. Pure, unit-tested.

export const PAGE_SIZE = 24;
const TEXT_MAX = 80;
const PAGE_MAX = 500;
const PATTERN_KEY = /^[a-z0-9_-]{1,40}$/i;

export type Filters = {
  q: string; horse: string; arena: string; pattern: string; tag: string; ground: string; from: string; to: string; sort: "fast" | "new"; page: number;
};
export type FilterKey = Exclude<keyof Filters, "sort" | "page">;
export type Address = Record<string, string | string[] | undefined>;

export const NO_FILTERS: Filters = { q: "", horse: "", arena: "", pattern: "", tag: "", ground: "", from: "", to: "", sort: "new", page: 1 };
const FILTER_KEYS: FilterKey[] = ["q", "horse", "arena", "pattern", "tag", "ground", "from", "to"];

const one = (a: Address, key: string) => {
  const v = a[key];
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
};
const text = (s: string) => s.slice(0, TEXT_MAX).trim();
const day = (s: string) => (isYmd(s) ? s : "");

export function parseFilters(a: Address): Filters {
  const page = Number(one(a, "page"));
  const horse = one(a, "horse");
  const pattern = one(a, "pattern");
  return {
    q: text(one(a, "q")), horse: UUID.test(horse) ? horse : "", arena: text(one(a, "arena")), pattern: PATTERN_KEY.test(pattern) ? pattern : "",
    tag: text(one(a, "tag")), ground: text(one(a, "ground")), from: day(one(a, "from")), to: day(one(a, "to")),
    sort: one(a, "sort") === "fast" ? "fast" : "new", page: Number.isInteger(page) && page >= 1 ? Math.min(page, PAGE_MAX) : 1,
  };
}

/** What the database is asked for. */
export function wantOf(f: Filters): RunWant {
  const want: RunWant = { words: f.q, animal: f.horse, arena: f.arena, pattern: f.pattern, tag: f.tag, ground: f.ground, from: f.from, to: f.to, sort: f.sort === "fast" ? "fast" : "" };
  return Object.fromEntries(Object.entries(want).filter(([, v]) => v));
}

export const hasFilters = (f: Filters) => FILTER_KEYS.some((k) => f[k]);

/** The address for these filters. "extra" is kept in front, such as the open tab. */
export function addressOf(path: string, f: Filters, extra: Record<string, string> = {}): string {
  const p = new URLSearchParams(extra);
  for (const k of FILTER_KEYS) if (f[k]) p.set(k, f[k]);
  if (f.sort === "fast") p.set("sort", "fast");
  if (f.page > 1) p.set("page", String(f.page));
  const query = p.toString();
  return query ? `${path}?${query}` : path;
}

/** The arena part of an address. A half-typed code in it is left as it is. */
export function arenaFromPath(segment: string): string {
  try {
    return text(decodeURIComponent(segment));
  } catch {
    return text(segment);
  }
}
