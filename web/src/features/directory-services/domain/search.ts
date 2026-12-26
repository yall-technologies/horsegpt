// Find a pro: what the address bar asks for, checked, and back into an address.
import { isServiceKind } from "@/components/directory/kinds";
import { DISCIPLINES, PRO_KIND_TO_TYPE, TYPE_TO_PRO_KIND, isBusinessType, type BusinessType } from "@/lib/directory-core";
import { isState } from "@core/config/states";

const WORDS_MAX = 80;
const KEY = /^[a-z0-9_]{1,60}$/;
export const REACHES = ["10", "25", "50", "100", "250"];
export const STAR_CHOICES = ["3", "4", "4.5"];
export type Params = Record<string, string | string[] | undefined>;
export type ProSearch = {
  q: string; type: BusinessType | ""; proKind: string | null; discipline: string; state: string; city: string; tag: string; category: string; miles: string; stars: string; sort: string;
  accepting: boolean; comes: boolean; open: boolean; verified: boolean; lat: number | null; lng: number | null;
};

const one = (v: string | string[] | undefined): string => (Array.isArray(v) ? v[0] : v) ?? "";
const pick = (v: string, list: readonly string[]): string => (list.includes(v) ? v : "");
const point = (v: string, max: number): number | null => (v.trim() !== "" && Math.abs(Number(v)) <= max ? Number(v) : null);
const MAX_LAT = 90;
const MAX_LNG = 180;

export function readSearch(sp: Params): ProSearch {
  // ?kind= takes a business type; older links with a member page kind (chiropractor, breeding_station...) still work.
  const kind = one(sp.kind);
  const type: BusinessType | "" = isBusinessType(kind) ? kind : isServiceKind(kind) ? PRO_KIND_TO_TYPE[kind] ?? "" : "";
  const state = one(sp.state).toUpperCase();
  const lat = point(one(sp.lat), MAX_LAT), lng = point(one(sp.lng), MAX_LNG);
  const near = lat !== null && lng !== null;
  return {
    q: one(sp.q).trim().slice(0, WORDS_MAX), type, proKind: type ? TYPE_TO_PRO_KIND[type] ?? null : null, discipline: pick(one(sp.discipline), DISCIPLINES), state: isState(state) ? state : "", city: one(sp.city).trim().slice(0, WORDS_MAX),
    tag: KEY.test(one(sp.tag)) ? one(sp.tag) : "", category: KEY.test(one(sp.category)) ? one(sp.category) : "", miles: pick(one(sp.miles), REACHES), stars: pick(one(sp.stars), STAR_CHOICES), sort: pick(one(sp.sort), ["rating"]),
    accepting: one(sp.accepting) === "1", comes: one(sp.comes) === "1", open: one(sp.open) === "1", verified: one(sp.verified) === "1", lat: near ? lat : null, lng: near ? lng : null,
  };
}

/** The search as a query string, without where I am standing: that part is never saved or shared. */
export function searchQuery(s: ProSearch): string {
  const on = (b: boolean) => (b ? "1" : "");
  const all: [string, string][] = [["q", s.q], ["kind", s.type], ["discipline", s.discipline], ["state", s.state], ["city", s.city], ["tag", s.tag], ["category", s.category], ["miles", s.miles], ["stars", s.stars], ["sort", s.sort],
    ["accepting", on(s.accepting)], ["comes", on(s.comes)], ["open", on(s.open)], ["verified", on(s.verified)]];
  return new URLSearchParams(all.filter(([, v]) => v)).toString();
}
/** Filters only a business that runs its own page can answer; the public listings have no such facts. */
export const onlyOwnPages = (s: ProSearch): boolean => Boolean(s.tag || s.category || s.stars || s.accepting || s.comes || s.open || s.verified);
export const isNear = (s: ProSearch): boolean => s.lat !== null;

export function searchArgs(s: ProSearch, limit: number): Record<string, unknown> {
  return { q: s.q, kind: s.proKind, state: s.state, city: s.city, tag: s.tag, category: s.category, miles: s.miles || null, stars: s.stars || null, sort: s.sort, accepting: s.accepting, comes: s.comes, open: s.open, verified: s.verified, lat: s.lat, lng: s.lng, limit };
}
