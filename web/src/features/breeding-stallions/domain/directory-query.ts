// What the stallion directory was asked for, read from the address bar, and the booking words its cards use.
import { METHODS, recentYears } from "../../../../lib/incentives.ts";
import { CENTS } from "../config/limits.ts";

export const US_STATES = "AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" ");
export const SORTS = [["name", "Name"], ["fee_low", "Lowest fee"], ["fee_high", "Highest fee"], ["newest", "Newest"]] as const;
export type DirectorySort = (typeof SORTS)[number][0];

const MAX = { name: 80, program: 120, breed: 60, mare: 120, page: 200, fee: 1_000_000 } as const;
const PAST_YEARS = 10;

export type DirectoryQuery = {
  mare: string; q: string; program: string; year: number | null; method: string; state: string; breed: string;
  maxFeeCents: number | null; open: boolean; sort: DirectorySort; page: number;
};
type Params = Record<string, string | string[] | undefined>;

/** Next season first, then this year and the years before it. */
export function directoryYears(now = new Date()): number[] {
  return [now.getUTCFullYear() + 1, ...recentYears(PAST_YEARS, now)];
}

export function readDirectoryQuery(sp: Params, now = new Date()): DirectoryQuery {
  const one = (k: string) => { const v = sp[k]; return String((Array.isArray(v) ? v[0] : v) ?? "").trim(); };
  const year = Number(one("year"));
  const method = one("method");
  const state = one("state").toUpperCase();
  const fee = Number(one("fee").replace(/[$,\s]/g, "") || NaN);
  const page = Math.floor(Number(one("page")) || 1);
  return {
    mare: one("mare").slice(0, MAX.mare),
    q: one("q").slice(0, MAX.name),
    program: one("program").slice(0, MAX.program),
    year: directoryYears(now).includes(year) ? year : null,
    method: Object.hasOwn(METHODS, method) ? method : "",
    state: US_STATES.includes(state) ? state : "",
    breed: one("breed").slice(0, MAX.breed),
    maxFeeCents: Number.isFinite(fee) && fee > 0 && fee <= MAX.fee ? Math.round(fee * CENTS) : null,
    open: ["1", "on", "true"].includes(one("open")),
    sort: SORTS.find(([k]) => k === one("sort"))?.[0] ?? "name",
    page: Math.max(1, Math.min(MAX.page, page)),
  };
}

/** Filters only a stallion standing with a member can answer. */
export const membersOnly = (f: DirectoryQuery) => Boolean(f.method || f.state || f.breed || f.maxFeeCents || f.open);
export const isFiltered = (f: DirectoryQuery) => Boolean(f.q || f.program || f.year) || membersOnly(f);

export function directoryHref(f: DirectoryQuery, page = 1): string {
  const p = new URLSearchParams();
  const values = {
    mare: f.mare, q: f.q, program: f.program, year: f.year ? String(f.year) : "", method: f.method, state: f.state, breed: f.breed,
    fee: f.maxFeeCents ? String(f.maxFeeCents / CENTS) : "", open: f.open ? "1" : "", sort: f.sort === "name" ? "" : f.sort, page: page > 1 ? String(page) : "",
  };
  for (const [k, v] of Object.entries(values)) if (v) p.set(k, v);
  const s = p.toString();
  return s ? `/stallions?${s}` : "/stallions";
}

export type Takes = { accepting: boolean; season_open: boolean; places_left: number | null };

/** Why he can't simply be booked this season, or null when he can. */
export function bookingNote(s: Takes): "Not taking bookings" | "Season full" | null {
  if (!s.accepting) return "Not taking bookings";
  if (s.places_left !== null && s.places_left <= 0) return "Season full";
  return s.season_open ? null : "Not taking bookings";
}

export const placesWords = (n: number | null) => (n === null || n <= 0 ? null : n === 1 ? "1 place left" : `${n} places left`);

export type RequestState = "open" | "full" | "closed";

/** What the request button should say, from the seasons he has posted for this year and next. None posted means ask. */
export function requestState(accepting: boolean, seasons: { is_open: boolean; places_left: number | null }[]): RequestState {
  if (!accepting) return "closed";
  if (!seasons.length || seasons.some((s) => s.is_open && s.places_left !== 0)) return "open";
  return seasons.some((s) => s.is_open) ? "full" : "closed";
}
