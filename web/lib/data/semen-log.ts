import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { zonedToUtc } from "@/lib/care-dates";
import { isMissing, loadRows, type Loaded } from "@core/data/safe";

// A stallion owner's collection and semen log (table horsegpt.stallion_semen_log, row security: owner only).
// Straws on hand = collected minus shipped, used and discarded. Collection days also go on the calendar.

export type EntryKind = "collection" | "shipped" | "used" | "discarded" | "bill";
export const ENTRY_KINDS: [EntryKind, string][] = [
  ["collection", "Collection (straws made)"], ["shipped", "Shipped to a mare"], ["used", "Used on a mare here"], ["discarded", "Discarded or lost"], ["bill", "Bill only"],
];
export type SemenEntry = {
  id: string; animal_id: string; entry_kind: EntryKind; on_date: string; facility: string | null; straws: number | null;
  cost_cents: number | null; mare_name: string | null; note: string | null; created_at: string;
};
const COLS = "id,animal_id,entry_kind,on_date,facility,straws,cost_cents,mare_name,note,created_at";

export type SemenTotals = { collected: number; shipped: number; used: number; discarded: number; onHand: number; costCents: number; breedings: number; lastCollected: string | null; lastFacility: string | null };

/** Pure: totals for a stallion's log, newest-first rows in. */
export function semenTotals(rows: SemenEntry[]): SemenTotals {
  const sum = (k: EntryKind) => rows.filter((r) => r.entry_kind === k).reduce((a, r) => a + (r.straws ?? 0), 0);
  const collected = sum("collection"), shipped = sum("shipped"), used = sum("used"), discarded = sum("discarded");
  const last = rows.filter((r) => r.entry_kind === "collection").sort((a, b) => b.on_date.localeCompare(a.on_date))[0] ?? null;
  return {
    collected, shipped, used, discarded, onHand: collected - shipped - used - discarded,
    costCents: rows.reduce((a, r) => a + (r.cost_cents ?? 0), 0),
    breedings: rows.filter((r) => (r.entry_kind === "shipped" || r.entry_kind === "used")).length,
    lastCollected: last?.on_date ?? null, lastFacility: last?.facility ?? null,
  };
}

export async function listSemenLog(animalId: string): Promise<Loaded<SemenEntry>> {
  const sb = await supabaseServer();
  return loadRows<SemenEntry>(sb.from("stallion_semen_log").select(COLS).eq("animal_id", animalId).order("on_date", { ascending: false }).order("created_at", { ascending: false }).limit(500));
}

export type SemenSaved = { ok: true } | { ok: false; error: string };
const fail = (e: { code?: string; message?: string } | null): SemenSaved => {
  console.error("[semen log]", e?.message ?? e);
  if (isMissing(e)) return { ok: false, error: "The collection log isn't switched on yet. Nothing was lost: try again later." };
  if (e?.code === "42501") return { ok: false, error: "You can only log this for your own stallions." };
  return { ok: false, error: "That didn't save. Check your signal and try again." };
};

export async function addSemenEntry(e: Omit<SemenEntry, "id" | "created_at"> & { stallionName: string; tz: string; today: string }): Promise<SemenSaved> {
  const sb = await supabaseServer();
  // The log stays his owner's, also when his manager or standing farm keeps it.
  const horse = await sb.from("animals").select("owner_id").eq("id", e.animal_id).maybeSingle();
  if (!horse.data) return fail(horse.error ?? { code: "42501" });
  const { data, error } = await sb.from("stallion_semen_log").insert({
    animal_id: e.animal_id, owner_id: horse.data.owner_id, entry_kind: e.entry_kind, on_date: e.on_date, facility: e.facility, straws: e.straws, cost_cents: e.cost_cents, mare_name: e.mare_name, note: e.note,
  }).select("id").single();
  if (error || !data) return fail(error);
  // Collections today or later go on the calendar (past ones are already history).
  if (e.entry_kind === "collection" && e.on_date >= e.today) {
    const title = `${e.stallionName}: collection${e.facility ? ` at ${e.facility}` : ""}`.slice(0, 200);
    const cal = await sb.from("calendar_events").insert({
      animal_id: e.animal_id, area_code: "breeding", kind: "collection", title, starts_at: zonedToUtc(e.on_date, null, e.tz), all_day: true, tz: e.tz,
      source_table: "stallion_semen_log", source_id: (data as { id: string }).id,
    });
    if (cal.error) console.error("[semen log] calendar:", cal.error.message);
  }
  return { ok: true };
}

export async function deleteSemenEntry(id: string): Promise<SemenSaved> {
  const sb = await supabaseServer();
  const { error } = await sb.from("stallion_semen_log").delete().eq("id", id);
  if (error) return fail(error);
  await sb.from("calendar_events").delete().eq("source_table", "stallion_semen_log").eq("source_id", id);
  return { ok: true };
}
