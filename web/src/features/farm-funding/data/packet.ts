import "server-only";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import { myResultsByHorse } from "@/lib/data/results";
import type { Book } from "@features/money";
import { SHOWN } from "../config/limits";
import { inParts } from "./in-parts";

export type StockRow = { id: string; name: string; breed: string | null; sex: string | null; year: number | null };
type HorseRow = { id: string; name: string; breed: string | null; sex: string | null; foal_year: number | null };

/** Whose horses count as the book's own: the member's, or the barn owner's for a barn. A client's horse never does. */
async function keeperOf(book: Book): Promise<string | null> {
  if (!book.barnId) return book.ownerId;
  const { sb } = await db();
  const { data } = await sb.from("profiles").select("owner_id").eq("id", book.barnId).maybeSingle();
  return (data as { owner_id: string | null } | null)?.owner_id ?? null;
}
export async function stockOf(book: Book): Promise<{ failed: boolean; rows: StockRow[] }> {
  const { sb } = await db();
  const owner = await keeperOf(book);
  if (!owner) return { failed: true, rows: [] };
  const own = () => sb.from("animals").select("id,name,breed,sex,foal_year").eq("owner_id", owner);
  const r = book.barnId ? await keptOf(book.barnId, (some) => loadRows<HorseRow>(own().in("id", some))) : await loadRows<HorseRow>(own());
  const rows = [...r.rows].sort((a, b) => a.name.localeCompare(b.name));
  return { failed: r.state !== "ok", rows: rows.map((h) => ({ id: h.id, name: h.name, breed: h.breed, sex: h.sex, year: h.foal_year })) };
}
/** The horses on a barn's list. One that left the barn stays in: a loss is often written down after the horse is gone. */
async function keptOf(barnId: string, read: (some: string[]) => Promise<Loaded<HorseRow>>): Promise<Loaded<HorseRow>> {
  const { sb } = await db();
  const kept = await loadRows<{ animal_id: string }>(sb.from("barn_horses").select("animal_id").eq("barn_id", barnId));
  return kept.state === "ok" ? inParts(kept.rows.map((h) => h.animal_id), read) : { rows: [], state: kept.state };
}
/** Places on the member's own AcreBook. Its acres join this once that app is live. */
export async function placesOf(book: Book): Promise<{ failed: boolean; names: string[] }> {
  if (book.barnId) return { failed: false, names: [] };
  const { sb } = await db();
  const r = await loadRows<{ parcel_label: string }>(sb.from("acrebook_parcels").select("parcel_label").eq("owner_id", book.ownerId).eq("status", "active").order("parcel_label"));
  return { failed: r.state !== "ok", names: r.rows.map((x) => x.parcel_label) };
}
export type ResultLine = { id: string; horse: string; event: string; day: string | null; place: number | string | null };
/** The newest show results on the member's horses. A barn's packet has none: results are a person's. */
export async function resultsOf(book: Book): Promise<{ failed: boolean; rows: ResultLine[] }> {
  if (book.barnId) return { failed: false, rows: [] };
  const r = await myResultsByHorse();
  if (!r.ok) return { failed: true, rows: [] };
  const all = r.data.flatMap((h) => h.rows.map((x) => ({ id: x.id, horse: h.horse, event: x.event, day: x.date, place: x.place })));
  return { failed: false, rows: all.sort((a, b) => (b.day ?? "").localeCompare(a.day ?? "")).slice(0, SHOWN.results) };
}
