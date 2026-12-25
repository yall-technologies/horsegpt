import "server-only";
import { registryRows, type RegistryLoaded } from "@/lib/registry-read";
import { countsForRows, runCounts } from "@/lib/data/run-counts";
import type { RunCount } from "@/lib/run-words";
import { exactMatches, kindFilter, type EntityTab } from "@/lib/entity-core";

import { need } from "../../src/core/data/need.ts";
// Every horse, stallion, mare, rider, breeder and owner we hold, through the key-gated horsegpt_entity_* functions in the
// results database. Public facts only (names, pedigree, results, sale prices); never contact details.
// state "missing" = the function isn't installed yet: screens show an empty state, not an error.

export type EntityHit = { kind: "horse" | "stallion" | "mare" | "person"; slug: string; name: string; detail: string | null; results: number | null; money: number | null; both?: RunCount };
export type EntityHorse = {
  slug: string; name: string; sex: string | null; breed: string | null; foal_year: number | null; color: string | null;
  sire_slug: string | null; dam_slug: string | null; sire_name: string | null; dam_name: string | null; dam_sire_name: string | null;
  breeder_slug: string | null; breeder_name: string | null; results: number | null; money: number | null; sales: number | null; offspring: number | null;
  is_sire: boolean; is_dam: boolean; sources: unknown; first_year: number | null; last_year: number | null;
};
export type Offspring = { slug: string; name: string; sex: string | null; foal_year: number | null; other_parent_slug: string | null; other_parent_name: string | null; results: number | null; money: number | null; both?: RunCount };
export type HorsePerson = { role: string; slug: string; name: string; n: number | null; first_date: string | null; last_date: string | null };
export type EntitySale = { sale_name: string | null; sale_date: string | null; hip: string | null; price: number | null; currency: string | null; status: string | null; source_label: string | null; source_url: string | null };
export type EntityPerson = { slug: string; name: string; roles: string[] | null; city: string | null; state: string | null; results: number | null; money: number | null; horses: number | null; sources: unknown };
export type PersonHorse = { role: string; slug: string; name: string; sex: string | null; foal_year: number | null; sire_name: string | null; n: number | null; results: number | null; money: number | null; both?: RunCount };
export type EntityStat = { kind: string; total: number };

const n = (v: unknown) => (v == null || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null);
const fix = <T, R>(r: RegistryLoaded<T>, f: (x: T) => R): RegistryLoaded<R> => ({ ...r, rows: r.rows.map(f) });
/** Rows of horses or people, each with its runs and class results. */
async function withCounts<T extends { slug: string }>(r: RegistryLoaded<T>, kind: "person" | "horse") {
  const c = await runCounts(kind === "person" ? "rider" : "horse", "page", r.rows.map((x) => x.slug));
  return fix(r, (x) => ({ ...x, both: c.get(x.slug) }));
}
const slugArg = (s: string) => s.slice(0, 40);

export async function searchEntities(q: string, tab: EntityTab = "all", limit = 40, offset = 0) {
  const r = await registryRows<EntityHit>("horsegpt_entity_search", { p_q: q.slice(0, 80), p_kind: kindFilter(tab), p_limit: limit, ...(offset > 0 ? { p_offset: offset } : {}) });
  const c = await countsForRows(r.rows, "page", (h) => ({ kind: h.kind === "person" ? "rider" : "horse", ref: h.slug }));
  return fix(r, (h) => ({ ...h, results: n(h.results), money: n(h.money), both: c.get(h) }));
}
export async function entityStats() {
  const r = await registryRows<EntityStat>("horsegpt_entity_stats", {});
  return fix(r, (s) => ({ ...s, total: Number(s.total) || 0 }));
}
export async function getHorse(slug: string) {
  const r = await registryRows<EntityHorse>("horsegpt_entity_horse", { p_slug: slugArg(slug) });
  return fix(r, (h) => ({ ...h, foal_year: n(h.foal_year), results: n(h.results), money: n(h.money), sales: n(h.sales), offspring: n(h.offspring) }));
}
export async function horseOffspring(slug: string, limit = 200) {
  const r = await registryRows<Offspring>("horsegpt_entity_offspring", { p_slug: slugArg(slug), p_limit: limit });
  return withCounts(fix(r, (o) => ({ ...o, results: n(o.results), money: n(o.money) })), "horse");
}
export const horsePeople = (slug: string) => registryRows<HorsePerson>("horsegpt_entity_horse_people", { p_slug: slugArg(slug) });
export async function horseSales(slug: string) {
  const r = await registryRows<EntitySale>("horsegpt_entity_sales", { p_slug: slugArg(slug) });
  return fix(r, (s) => ({ ...s, price: n(s.price) }));
}
export async function getPerson(slug: string) {
  const r = await registryRows<EntityPerson>("horsegpt_entity_person", { p_slug: slugArg(slug) });
  return fix(r, (p) => ({ ...p, results: n(p.results), money: n(p.money), horses: n(p.horses) }));
}
export async function personHorses(slug: string, limit = 300) {
  const r = await registryRows<PersonHorse>("horsegpt_entity_person_horses", { p_slug: slugArg(slug), p_limit: limit });
  return withCounts(fix(r, (h) => ({ ...h, results: n(h.results), money: n(h.money) })), "horse");
}

/** Our page for a horse or person we already know by name (results and stallion pages): the exact-name hit, only when unambiguous. */
export async function entityForName(name: string, kind: "horse" | "person"): Promise<EntityHit | null> {
  if (name.trim().length < 3) return null;
  const r = await searchEntities(name, kind === "person" ? "person" : "all", 10);
  if (r.state !== "ok") return null;
  const m = exactMatches(r.rows.filter((h) => (kind === "person" ? h.kind === "person" : h.kind !== "person")), name);
  return m.length === 1 ? need(m[0], "m[0]") : null;
}

/** Name of the horse behind a results source key (e.g. equine 217403), from the entity index. The index slug is
 *  md5("<src>:<key>") cut to 12 when that source key leads the horse's group; we check the sources list so a slug
 *  collision or a different lead source never shows a wrong name. Returns null when unknown. */
export async function horseNameBySource(src: string, ref: string): Promise<string | null> {
  if (!/^(equine|barrel|roping)$/.test(src) || !ref) return null;
  const { createHash } = await import("node:crypto");
  const r = await getHorse(createHash("md5").update(`${src}:${ref}`).digest("hex").slice(0, 12));
  const h = r.state === "ok" ? r.rows[0] : null;
  if (!h || !h.name) return null;
  const keys = (h.sources && typeof h.sources === "object" ? (h.sources as Record<string, unknown>)[src] : null);
  return Array.isArray(keys) && keys.map(String).includes(ref) ? h.name : null;
}

/** "Possibly the same person/horse" pairs found by name rules (yalls-backend/20261223_names_2_find.sql). Only proven pairs are joined; these are the rest. */
export type MaybeSame = { slug: string; name: string; reason: string; score: number; status: "open" | "same" | "different"; results: number | null; money: number | null; both?: RunCount };
export async function maybeSame(kind: "person" | "horse", slug: string) {
  const r = await registryRows<MaybeSame>("horsegpt_entity_maybe_same", { p_kind: kind, p_slug: slugArg(slug) });
  return withCounts(fix(r, (m) => ({ ...m, score: Number(m.score) || 0, results: n(m.results), money: n(m.money) })), kind);
}

/** Other names joined to a person, who a two-person name belongs to, and names they are listed together with. */
export type OtherName = {
  what: "name" | "person" | "listed_with"; slug: string; name: string; reason: string;
  horses: number | null; checks: number | null; first_year: number | null; last_year: number | null;
};
export async function entityNames(slug: string) {
  const r = await registryRows<OtherName>("horsegpt_entity_names", { p_slug: slugArg(slug) });
  return fix(r, (o) => ({ ...o, horses: n(o.horses), checks: n(o.checks), first_year: n(o.first_year), last_year: n(o.last_year) }));
}
