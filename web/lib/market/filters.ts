// Browse filters: how they sit in the address, how they reach horsegpt.market_find, and how saved searches and wanted
// ads keep them. One reading for all of them. Plain TypeScript (no path aliases) so node --test can load it.
import { SECTION_LABEL, isSection, type Section } from "./kinds.ts";
import { usd } from "./money.ts";

// Browse tabs. A tab with two kinds shows a small switch inside it (Lease | Share board, Tack | Equipment).
export const TABS = [
  { key: "all", label: "All", kinds: [] as Section[] },
  { key: "horses", label: "Horses", kinds: ["horse_sale"] as Section[] },
  { key: "lease", label: "Lease and share", kinds: ["horse_lease", "horse_share"] as Section[] },
  { key: "rehome", label: "Rehome", kinds: ["rehome"] as Section[] },
  { key: "stallion", label: "Stallion service", kinds: ["stallion_service"] as Section[] },
  { key: "tack", label: "Tack", kinds: ["tack", "equipment"] as Section[] },
  { key: "stock", label: "Cattle and stock", kinds: ["stock"] as Section[] },
  { key: "feed", label: "Hay and feed", kinds: ["feed"] as Section[] },
  { key: "trailers", label: "Trailers", kinds: ["trailer"] as Section[] },
  { key: "property", label: "Property", kinds: ["property"] as Section[] },
] as const;
export type TabKey = (typeof TABS)[number]["key"];
export const tabOf = (kind: Section | null): TabKey => (kind ? TABS.find((t) => t.kinds.includes(kind))?.key ?? "all" : "all");

export const SEXES = [["mare", "Mare"], ["gelding", "Gelding"], ["stallion", "Stallion"], ["filly", "Filly"], ["colt", "Colt"]] as const;
// Used when Admin has no list of its own (settings market_disciplines and market_breeds).
export const DISCIPLINES = ["Barrel racing", "Pole bending", "Team roping", "Tie-down roping", "Breakaway roping", "Cutting", "Reining", "Ranch", "Trail", "Youth", "Breeding"] as const;
export const BREEDS = ["Quarter Horse", "Paint", "Appaloosa", "Thoroughbred", "Mustang", "Grade"] as const;
export const CONDITIONS = ["New", "Like new", "Good", "Fair", "Needs work"] as const;
export const SORTS = [["new", "Newest"], ["featured", "Featured first"], ["price_low", "Price: low to high"], ["price_high", "Price: high to low"], ["near", "Nearest first"]] as const;
export type Sort = (typeof SORTS)[number][0];
export const MILES_CHOICES = [25, 50, 100, 250, 500] as const;
export const DEFAULT_MILES = 100;
export const PAGE_SIZE = 24;
export const MIN_HEIGHT_HANDS = 8;
export const MAX_HEIGHT_HANDS = 20;

const Q_CHARS = 80;
const WORD_CHARS = 40;
const PLACE_CHARS = 120;
const LABEL_CHARS = 120;
const MAX_DOLLARS = 10_000_000;
const MAX_AGE = 40;
const MAX_PAGE = 200;

export type Filters = {
  kind: Section | null; q: string; breed: string; sex: string; color: string; discipline: string; sire: string; state: string; condition: string;
  minPrice: number | null; maxPrice: number | null; minAge: number | null; maxAge: number | null; minHeight: number | null; maxHeight: number | null;
  video: boolean; records: boolean; dropped: boolean; following: boolean; near: string; miles: number | null; group: string; sold: boolean;
  sort: Sort; page: number;
};
export const EMPTY_FILTERS: Filters = {
  kind: null, q: "", breed: "", sex: "", color: "", discipline: "", sire: "", state: "", condition: "", minPrice: null, maxPrice: null,
  minAge: null, maxAge: null, minHeight: null, maxHeight: null, video: false, records: false, dropped: false, following: false,
  near: "", miles: null, group: "", sold: false, sort: "featured", page: 1,
};
/** Where the typed town or ZIP is. */
export type Point = { lat: number; lng: number };

type Params = Record<string, string | string[] | undefined>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const one = (v: string | string[] | undefined) => ((Array.isArray(v) ? v[0] : v) ?? "").trim();
const clip = (s: string, n: number) => s.replace(/[\u0000-\u001f]/g, "").slice(0, n);
const on = (v: string) => v === "1" || v === "true" || v === "on";
function wholeNumber(v: string, max: number): number | null {
  const n = Number(v.replace(/[$,\s]/g, ""));
  return v && Number.isFinite(n) && n >= 0 ? Math.min(Math.floor(n), max) : null;
}
function hands(v: string): number | null {
  const n = Number(v);
  return v && Number.isFinite(n) && n >= MIN_HEIGHT_HANDS && n <= MAX_HEIGHT_HANDS ? n : null;
}

// Filters live in the address so Back, sharing and saved searches all work.
export function parseFilters(sp: Params): Filters {
  const kind = one(sp.kind);
  const sort = one(sp.sort);
  const state = one(sp.state).toUpperCase();
  const near = clip(one(sp.near), PLACE_CHARS);
  const miles = wholeNumber(one(sp.miles), MAX_DOLLARS);
  const f: Filters = {
    kind: isSection(kind) ? kind : null,
    q: clip(one(sp.q), Q_CHARS),
    breed: clip(one(sp.breed), WORD_CHARS),
    sex: SEXES.some(([v]) => v === one(sp.sex)) ? one(sp.sex) : "",
    color: clip(one(sp.color), WORD_CHARS),
    discipline: clip(one(sp.discipline), WORD_CHARS),
    sire: clip(one(sp.sire), Q_CHARS),
    state: /^[A-Z]{2}$/.test(state) ? state : "",
    condition: (CONDITIONS as readonly string[]).includes(one(sp.cond)) ? one(sp.cond) : "",
    minPrice: wholeNumber(one(sp.min), MAX_DOLLARS),
    maxPrice: wholeNumber(one(sp.max), MAX_DOLLARS),
    minAge: wholeNumber(one(sp.min_age), MAX_AGE),
    maxAge: wholeNumber(one(sp.max_age), MAX_AGE),
    minHeight: hands(one(sp.min_h)),
    maxHeight: hands(one(sp.max_h)),
    video: on(one(sp.video)),
    records: on(one(sp.records)),
    dropped: on(one(sp.dropped)),
    following: on(one(sp.following)),
    near,
    miles: near ? (MILES_CHOICES.find((m) => m === miles) ?? DEFAULT_MILES) : null,
    group: UUID.test(one(sp.group)) ? one(sp.group) : "",
    sold: on(one(sp.sold)),
    sort: SORTS.some(([v]) => v === sort) ? (sort as Sort) : "featured",
    page: Math.max(1, Math.min(wholeNumber(one(sp.page), MAX_PAGE) ?? 1, MAX_PAGE)),
  };
  if (f.minPrice != null && f.maxPrice != null && f.minPrice > f.maxPrice) [f.minPrice, f.maxPrice] = [f.maxPrice, f.minPrice];
  if (f.minAge != null && f.maxAge != null && f.minAge > f.maxAge) [f.minAge, f.maxAge] = [f.maxAge, f.minAge];
  if (f.minHeight != null && f.maxHeight != null && f.minHeight > f.maxHeight) [f.minHeight, f.maxHeight] = [f.maxHeight, f.minHeight];
  return f;
}

// Filter name, address name. Order is the order in the address.
const ADDRESS = [
  ["kind", "kind"], ["q", "q"], ["breed", "breed"], ["sex", "sex"], ["color", "color"], ["discipline", "discipline"], ["sire", "sire"],
  ["state", "state"], ["condition", "cond"], ["minPrice", "min"], ["maxPrice", "max"], ["minAge", "min_age"], ["maxAge", "max_age"],
  ["minHeight", "min_h"], ["maxHeight", "max_h"], ["video", "video"], ["records", "records"], ["dropped", "dropped"],
  ["following", "following"], ["near", "near"], ["miles", "miles"], ["group", "group"], ["sold", "sold"],
] as const satisfies readonly (readonly [keyof Filters, string])[];

// Back to a query string. Defaults are left out so addresses stay short. `patch` changes some values.
export function filtersToQuery(f: Filters, patch: Partial<Filters> = {}): string {
  const x = { ...f, ...patch };
  const p = new URLSearchParams();
  for (const [key, name] of ADDRESS) {
    const v = x[key];
    if (v === null || v === "" || v === false) continue;
    p.set(name, v === true ? "1" : String(v));
  }
  if (x.sort !== "featured") p.set("sort", x.sort);
  if (x.page > 1) p.set("page", String(x.page));
  return p.toString();
}

export function filtersHref(path: string, f: Filters, patch: Partial<Filters> = {}) {
  const q = filtersToQuery(f, { page: 1, ...patch });
  return q ? `${path}?${q}` : path;
}
export const marketHref = (f: Filters, patch: Partial<Filters> = {}) => filtersHref("/market", f, patch);

// How many filters (besides kind, sold, group, sort and page) are on: shown on the phone's "Filters" button.
export function activeFilterCount(f: Filters) {
  return [f.q, f.breed, f.sex, f.color, f.discipline, f.sire, f.state, f.condition, f.near].filter(Boolean).length
    + [f.minPrice, f.maxPrice, f.minAge, f.maxAge, f.minHeight, f.maxHeight].filter((v) => v != null).length
    + [f.video, f.records, f.dropped, f.following].filter(Boolean).length;
}

// The part of the filters the database matches ads with, in its own key names. Only what is set.
function matchKeys(f: Filters, point?: Point | null): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  const words = { kind: f.kind, q: f.q, breed: f.breed, sex: f.sex, color: f.color, discipline: f.discipline, sire: f.sire, state: f.state, condition: f.condition };
  for (const [k, v] of Object.entries(words)) if (v) out[k] = v;
  const numbers = { minPrice: f.minPrice, maxPrice: f.maxPrice, minAge: f.minAge, maxAge: f.maxAge, minHeight: f.minHeight, maxHeight: f.maxHeight };
  for (const [k, v] of Object.entries(numbers)) if (v != null) out[k] = v;
  const flags = { video: f.video, records: f.records, dropped: f.dropped, following: f.following };
  for (const [k, v] of Object.entries(flags)) if (v) out[k] = "true";
  if (point && f.miles != null) Object.assign(out, { miles: f.miles, lat: point.lat, lng: point.lng });
  return out;
}

// Arguments for horsegpt.market_search. Prices are whole dollars in the address and cents in the database.
export function searchArgs(f: Filters, limit = PAGE_SIZE) {
  return {
    p_kind: f.kind, p_q: f.q || null, p_breed: f.breed || null, p_sex: f.sex || null, p_discipline: f.discipline || null,
    p_state: f.state || null, p_min_cents: f.minPrice == null ? null : f.minPrice * 100, p_max_cents: f.maxPrice == null ? null : f.maxPrice * 100,
    p_min_age: f.minAge, p_max_age: f.maxAge, p_sort: f.sort === "near" ? "new" : f.sort, p_limit: limit, p_offset: (f.page - 1) * limit,
  };
}

// Arguments for horsegpt.market_find. Prices are whole dollars here and in the database function.
export function findArgs(f: Filters, limit = PAGE_SIZE, point?: Point | null) {
  return {
    p: {
      ...matchKeys(f, point), ...(f.group ? { group: f.group } : {}), ...(f.sold ? { sold: "true" } : {}),
      // Nearest first needs a place; without one, newest first.
      sort: f.sort === "near" && !point ? "new" : f.sort,
      ...(point ? { lat: point.lat, lng: point.lng } : {}), limit, offset: (f.page - 1) * limit,
    },
  };
}

function span(lo: number | null, hi: number | null, word: (n: number) => string, both: (a: number, b: number) => string, from: (s: string) => string) {
  if (lo != null && hi != null) return both(lo, hi);
  if (lo != null) return from(word(lo));
  return hi != null ? `up to ${word(hi)}` : null;
}

// The saved-search label: "Horse for sale · Mare · TX · up to $25,000".
export function describeFilters(f: Filters): string {
  const dollars = (n: number) => usd(n * 100);
  const parts = [
    f.kind ? SECTION_LABEL[f.kind] : "All ads",
    f.sold && "Sold",
    f.q && `"${f.q}"`, f.breed, f.sex && (SEXES.find(([v]) => v === f.sex)?.[1] ?? f.sex), f.color, f.discipline,
    f.sire && `Sire or dam ${f.sire}`, f.condition, f.state,
    f.near && f.miles != null && `within ${f.miles} miles of ${f.near}`,
    span(f.minPrice, f.maxPrice, dollars, (a, b) => `${dollars(a)} to ${dollars(b)}`, (s) => `from ${s}`),
    span(f.minAge, f.maxAge, (n) => `${n} years`, (a, b) => `${a} to ${b} years`, (s) => `${s.replace(" years", "")}+ years`),
    span(f.minHeight, f.maxHeight, (n) => `${n} hands`, (a, b) => `${a} to ${b} hands`, (s) => `from ${s}`),
    f.video && "With video", f.records && "Records shared", f.dropped && "Price dropped", f.following && "From people you follow",
  ];
  return parts.filter(Boolean).join(" · ").slice(0, LABEL_CHARS);
}

// Saved searches keep what the database matches on (not the page or sort), plus the typed place and the group.
export function alertFilters(f: Filters, point?: Point | null): Record<string, string | number> {
  return { ...matchKeys(f, point), ...(f.near && f.miles != null ? { near: f.near, miles: f.miles } : {}), ...(f.group ? { group: f.group } : {}) };
}

const record = (j: unknown) => (j && typeof j === "object" ? j : {}) as Record<string, unknown>;

/** The point a saved search was saved with, if it had one. */
export function pointFromAlert(j: unknown): Point | null {
  const { lat, lng } = record(j);
  return typeof lat === "number" && typeof lng === "number" ? { lat, lng } : null;
}

// Also reads searches saved before the newer filters existed (null and empty values mean "not set").
export function filtersFromAlert(j: unknown): Filters {
  const o = record(j);
  const sp: Params = { sort: "new" };
  for (const [key, name] of ADDRESS) if (o[key] != null) sp[name] = String(o[key]);
  return parseFilters(sp);
}
