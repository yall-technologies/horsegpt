import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { registryRows, type RegistryLoaded } from "@/lib/registry-read";
import { getFoals, getPedigree, searchHorses, type HorseHit } from "@/lib/registry";
import { median, pickComparables, priceRanges, prospectScore, ageAt, type Comparable, type PriceRange, type ProspectScore, type SaleRow } from "@/lib/sales/score";
import { outcomeOf } from "@/lib/sales/format";
import { loadRows, isMissing, type Loaded } from "@core/data/safe";

// Sale results, catalogs with private notes, price and prospect scoring, registry name check.
// Contract: Wave 4 contract Doc https://docs.google.com/document/d/1W9c1COi9jnZBxIAjaYGAV7Vc1Z_AXrfth4AJ_u8CFtA (section A: yalls-backend read functions via registryRows; section B:
// horsegpt.sale_notes, owner-only RLS, from migration 20261216120000). Buyer and consignor are never read.

export type SaleResult = SaleRow & {
  id: string; hip: string | null; sale_location: string | null; in_foal_to: string | null; total_count: number;
};
export type SaleCatalog = {
  sale_name: string; sale_date: string | null; sale_location: string | null; source_platform: string | null;
  lots: number; sold: number; rno: number; median_price: number | null; top_price: number | null; currency: string | null;
};
export type PriceStat = { year: number; sold: number; rno: number; median_price: number | null; avg_price: number | null; top_price: number | null; currency: string | null };
export type NameHit = { name: string; horse_id: string | null; breed: string | null; foaled: string | null; exact: boolean };

export type SaleSearch = { q?: string; sire?: string; sale?: string; year?: number | null; platform?: string; sort?: "date" | "price"; limit?: number; offset?: number };

const num = (v: unknown) => (v == null || v === "" ? null : Number(v));
const fixResult = (r: SaleResult): SaleResult => ({ ...r, price: num(r.price), total_count: Number(r.total_count ?? 0) });

export async function searchSales(s: SaleSearch): Promise<RegistryLoaded<SaleResult> & { total: number }> {
  const r = await registryRows<SaleResult>("horsegpt_sale_results", {
    p_q: s.q || null, p_sire: s.sire || null, p_sale: s.sale || null, p_year: s.year ?? null, p_platform: s.platform || null,
    p_sort: s.sort === "price" ? "price" : "date", p_limit: Math.min(50, s.limit ?? 25), p_offset: Math.max(0, s.offset ?? 0),
  });
  const rows = r.rows.map(fixResult);
  return { ...r, rows, total: rows[0]?.total_count ?? 0 };
}

/** The newest results when nothing is searched. The lookup answers nothing without a search, so this asks for the year, then the one before. */
export async function latestSales(year: number, s: Pick<SaleSearch, "sort" | "limit" | "offset">) {
  const now = await searchSales({ ...s, year });
  return now.state === "ok" && !now.total && !s.offset ? searchSales({ ...s, year: year - 1 }) : now;
}

export async function saleCatalogs(q: string, year: number | null): Promise<RegistryLoaded<SaleCatalog>> {
  const r = await registryRows<SaleCatalog>("horsegpt_sale_catalogs", { p_q: q || null, p_year: year, p_limit: 50 });
  return { ...r, rows: r.rows.map((c) => ({ ...c, lots: Number(c.lots ?? 0), sold: Number(c.sold ?? 0), rno: Number(c.rno ?? 0), median_price: num(c.median_price), top_price: num(c.top_price) })) };
}

export async function salePriceStats(sire: string): Promise<RegistryLoaded<PriceStat>> {
  const r = await registryRows<PriceStat>("horsegpt_sale_price_stats", { p_sire: sire });
  return { ...r, rows: r.rows.map((x) => ({ ...x, year: Number(x.year), sold: Number(x.sold ?? 0), rno: Number(x.rno ?? 0), median_price: num(x.median_price), avg_price: num(x.avg_price), top_price: num(x.top_price) })).sort((a, b) => b.year - a.year) };
}

export async function nameCheck(name: string): Promise<RegistryLoaded<NameHit>> {
  const r = await registryRows<NameHit>("horsegpt_name_check", { p_name: name });
  return { ...r, rows: r.rows.map((h) => ({ ...h, exact: Boolean(h.exact) })) };
}

// ---------- Catalog lots with my private notes (horsegpt.sale_notes) ----------

export type SaleNote = { id: string; sale_name: string | null; lot: string | null; horse_name: string | null; rating: number | null; note: string; created_at: string };

export async function myNotesForSale(saleName: string): Promise<Loaded<SaleNote>> {
  const sb = await supabaseServer();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return { rows: [], state: "ok" };
  return loadRows<SaleNote>(sb.from("sale_notes").select("id,sale_name,lot,horse_name,rating,note,created_at")
    .eq("owner_id", u.user.id).eq("sale_name", saleName).order("created_at", { ascending: false }).limit(500));
}

export type Result<T> = { ok: true; data: T } | { ok: false; error: string; missing?: boolean };

// One note per lot per member: updates the existing note for this sale + hip, otherwise adds one.
// The table needs a note; a rating with no words is saved as "Rated 4 of 5".
export async function saveSaleNote(n: { sale_name: string; lot: string; horse_name: string; rating: number | null; note: string }): Promise<Result<{ id: string }>> {
  const sb = await supabaseServer();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return { ok: false, error: "Sign in again to save notes." };
  const note = n.note.trim() || (n.rating ? `Rated ${n.rating} of 5` : "");
  if (!note) return { ok: false, error: "Add a note or a rating first." };
  const row = { sale_name: n.sale_name.slice(0, 160), lot: n.lot.slice(0, 20), horse_name: n.horse_name.slice(0, 120), rating: n.rating, note: note.slice(0, 2000) };
  const found = await sb.from("sale_notes").select("id").eq("owner_id", u.user.id).eq("sale_name", row.sale_name).eq("lot", row.lot).limit(1);
  if (found.error) return failNote(found.error);
  const id = (found.data?.[0] as { id?: string } | undefined)?.id;
  const res = id
    ? await sb.from("sale_notes").update({ rating: row.rating, note: row.note, horse_name: row.horse_name }).eq("id", id).select("id").limit(1)
    : await sb.from("sale_notes").insert(row).select("id").limit(1);
  if (res.error) return failNote(res.error);
  return { ok: true, data: { id: (res.data?.[0] as { id?: string } | undefined)?.id ?? id ?? "" } };
}

export async function deleteSaleNote(id: string): Promise<Result<null>> {
  const sb = await supabaseServer();
  const { error } = await sb.from("sale_notes").delete().eq("id", id);
  return error ? failNote(error) : { ok: true, data: null };
}

function failNote(e: { code?: string; message?: string }): Result<never> {
  const missing = isMissing(e);
  return { ok: false, missing, error: missing ? "Sale notes aren't switched on yet. Nothing was lost." : "The note didn't save. Check your signal and try again." };
}

// ---------- Price and prospect scoring ----------

export type PriceSubject = {
  name: string | null; sire: string; grandsire: string | null; dam: string | null; sex: string | null; foalYear: number | null; from: "mine" | "registry" | "typed";
};
export type MyHorseForPrice = { id: string; name: string; sex: string | null; foal_year: number | null; sire: string | null; dam: string | null; registry_ref: string | null };

export async function myHorsesForPrice(): Promise<Loaded<MyHorseForPrice>> {
  const sb = await supabaseServer();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return { rows: [], state: "ok" };
  const r = await loadRows<MyHorseForPrice>(sb.from("animals").select("id,name,sex,foal_year,sire,dam,registry_ref").eq("owner_id", u.user.id).order("name").limit(200));
  if (r.state !== "missing") return r;
  // Older copies of animals have no sire/dam columns: read without them.
  const r2 = await loadRows<MyHorseForPrice>(sb.from("animals").select("id,name,sex,foal_year,registry_ref").eq("owner_id", u.user.id).order("name").limit(200));
  return { ...r2, rows: r2.rows.map((h) => ({ ...h, sire: null, dam: null })) };
}

export async function registryHorseHits(q: string): Promise<{ rows: HorseHit[]; problem: string | null }> {
  try { return { rows: (await searchHorses(q)).slice(0, 10), problem: null }; }
  catch { return { rows: [], problem: "Horse records could not be read right now." }; }
}

// Sire, sire's sire and dam from the registry pedigree (registry horses only).
export async function registryParents(horseId: string): Promise<{ sire: string | null; grandsire: string | null; dam: string | null }> {
  try {
    const ped = await getPedigree(horseId);
    const at = (p: string) => ped.find((a) => a.path === p)?.ancestor_name ?? null;
    return { sire: at("S"), grandsire: at("SS"), dam: at("D") };
  } catch { return { sire: null, grandsire: null, dam: null }; }
}

export type PriceReport = {
  subject: PriceSubject; comparables: Comparable<SaleResult>[]; ranges: PriceRange[]; sireStats: PriceStat[]; allMedian: number | null;
  sireMedian: number | null; programs: { program: string; year: string; source_url: string | null }[]; damProduce: number | null;
  score: ProspectScore; state: "ok" | "missing" | "error"; problem?: string;
};

type ProgramRow = { program: string; year: string; status: string | null; discipline: string | null; source_url: string | null };

export async function priceReport(subject: PriceSubject): Promise<PriceReport> {
  const year = new Date().getUTCFullYear();
  const [bySire, byGs, stats, catalogs, programs, damFoals] = await Promise.all([
    searchSales({ sire: subject.sire, sort: "date", limit: 50 }),
    subject.grandsire ? searchSales({ sire: subject.grandsire, sort: "date", limit: 50 }) : Promise.resolve(null),
    salePriceStats(subject.sire),
    registryRows<SaleCatalog>("horsegpt_sale_catalogs", { p_q: null, p_year: null, p_limit: 50 }),
    registryRows<ProgramRow>("horsegpt_stallion_programs", { p_stallion: subject.sire }),
    subject.dam ? getFoals(subject.dam).then((f) => f.filter((x) => x.parent === "D").length).catch(() => null) : Promise.resolve(null),
  ]);
  const comparables = pickComparables(bySire.rows, byGs?.rows ?? [], subject.name);
  const ranges = priceRanges(comparables);
  const main = ranges[0]?.currency ?? "USD";
  const sireSold = bySire.rows.filter((r) => outcomeOf(r.result_status, r.price) === "sold" && r.price && (r.currency ?? "USD").toUpperCase() === main).map((r) => Number(r.price));
  const sireMedian = median(sireSold);
  const allMedian = median(catalogs.rows.filter((c) => (c.currency ?? "USD").toUpperCase() === main && c.median_price != null).map((c) => Number(c.median_price)));
  const progRows = programs.state === "ok" ? programs.rows : [];
  const distinct = new Set(progRows.map((p) => p.program));
  const soldComps = comparables.filter((c) => outcomeOf(c.result_status, c.price) === "sold").length;
  const score = prospectScore({
    sireMedian, allMedian, sirePrograms: programs.state === "ok" ? distinct.size : null, damProduce: damFoals ? damFoals : null, // 0 = not in our registry copy, not proof of a maiden
    age: ageAt(subject.foalYear, year), soldComparables: soldComps,
  });
  const state = bySire.state === "error" ? "error" : bySire.state === "missing" ? "missing" : "ok";
  return {
    subject, comparables, ranges, sireStats: stats.rows, allMedian, sireMedian, damProduce: damFoals, score, state, problem: bySire.problem,
    programs: progRows.slice(0, 30).map((p) => ({ program: p.program, year: p.year, source_url: p.source_url })),
  };
}
