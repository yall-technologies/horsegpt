import { isState } from "../../../core/config/states.ts";
import { isYmd } from "../../../../lib/care-dates.ts";
import { ADDED_MONEY, RADII_MILES, SORTS, VIEWS, WHO, WORDS_MAX, type View } from "../config/finder.ts";
import { isMonth, monthOf } from "./days.ts";

// What a member asked the finder for: read from the page address, sent to the database, saved as an alert and written
// back to an address. One shape for all four, so a saved search always opens the same list.
export type Filters = {
  q?: string; states?: string[]; kinds?: string[]; disciplines?: string[]; from?: string; to?: string; lat?: number; lng?: number; miles?: number;
  added?: number; open?: boolean; who?: string; sort?: string; cover?: string; ground?: string; group?: string;
};
export type Params = Record<string, string | string[] | undefined>;

const LAT_MAX = 90, LNG_MAX = 180;
const many = (v: string | string[] | undefined) => [...new Set((Array.isArray(v) ? v : (v ?? "").split(",")).map((x) => x.trim()).filter(Boolean))];
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
const inside = (text: string, max: number) => (text !== "" && Number.isFinite(Number(text)) && Math.abs(Number(text)) <= max ? Number(text) : undefined);

export const readView = (p: Params): View => VIEWS.find((v) => v.key === one(p.view))?.key ?? "list";
export const readMonth = (p: Params, today: string) => { const m = one(p.month); return isMonth(m) ? m : monthOf(today); };

/** Anything not on a list is dropped, so a mistyped address opens a wider search, never an error. */
type Lists = { disciplines: readonly string[]; kinds: readonly string[]; covers?: readonly string[]; grounds?: readonly string[]; groups?: readonly string[] };
const listed = (list: readonly string[] | undefined, v: string) => list?.find((x) => x.toLowerCase() === v.toLowerCase());
export function readFilters(p: Params, lists: Lists): Filters {
  const lat = inside(one(p.lat), LAT_MAX), lng = inside(one(p.lng), LNG_MAX);
  const near = lat !== undefined && lng !== undefined;
  const known = new Map(lists.disciplines.map((d) => [d.toLowerCase(), d]));
  const f: Filters = {
    q: one(p.q).slice(0, WORDS_MAX) || undefined,
    states: many(p.state).map((s) => s.toUpperCase()).filter(isState),
    kinds: many(p.kind).filter((k) => lists.kinds.includes(k)),
    disciplines: many(p.sport).flatMap((d) => known.get(d.toLowerCase()) ?? []),
    from: isYmd(one(p.from)) ? one(p.from) : undefined, to: isYmd(one(p.to)) ? one(p.to) : undefined,
    ...(near ? { lat, lng, miles: RADII_MILES.find((r) => r === Number(one(p.r))) } : {}),
    added: ADDED_MONEY.find((n) => n === Number(one(p.added))),
    open: one(p.open) === "1" || undefined,
    who: WHO.find((w) => w.key && w.key === one(p.who))?.key,
    sort: SORTS.find((s) => s.key === one(p.sort) && (s.key !== "near" || near))?.key,
    cover: listed(lists.covers, one(p.cover)), ground: listed(lists.grounds, one(p.ground)), group: listed(lists.groups, one(p.group)),
  };
  return Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined && !(Array.isArray(v) && v.length === 0)));
}

const NAMES: Partial<Record<keyof Filters, string>> = { states: "state", kinds: "kind", disciplines: "sport", miles: "r" };
/** The page address for a search. `more` adds or replaces plain parts, like the view or the month. */
export function finderHref(f: Filters, more: Record<string, string | undefined> = {}): string {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(f) as [keyof Filters, unknown][]) {
    if (v === undefined || v === "") continue;
    u.set(NAMES[k] ?? k, Array.isArray(v) ? v.join(",") : v === true ? "1" : String(v));
  }
  for (const [k, v] of Object.entries(more)) if (v) u.set(k, v); else u.delete(k);
  const s = u.toString();
  return s ? `/events?${s}` : "/events";
}
/** Is anything narrowed down? Sorting alone doesn't count. */
export const isNarrowed = (f: Filters) => Object.keys(f).some((k) => k !== "sort");

/** A saved search in words: "Barrel racing · TX, OK · within 100 miles". */
export function filterWords(f: Filters, kindLabel: (k: string) => string): string {
  return [f.q && `“${f.q}”`, f.disciplines?.join(", "), f.cover, f.ground, f.group, f.kinds?.map(kindLabel).join(", "), f.states?.join(", "),
    f.miles && f.lat !== undefined && `within ${f.miles} miles`, f.added && `$${f.added.toLocaleString("en-US")} added or more`,
    f.from && `from ${f.from}`, f.to && `to ${f.to}`, f.open && "entries open", WHO.find((w) => w.key === f.who)?.label].filter(Boolean).join(" · ") || "Every new event";
}
