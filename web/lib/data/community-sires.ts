import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { asTrust, type RecordStatus, type SireResult } from "@/lib/community-core";
import { loadRows, type Loaded } from "@core/data/safe";
import { fail } from "./community-shared";

// ---------- Sires ----------

export type SireSummary = {
  sire_key: string; sire_name: string; reg_no: string | null; foal_year: number | null; offspring_count: number; earners: number;
  total_money: number; last_pulled_at: string | null; coverage_note: string | null;
};
type SireRow = { sire_key: string; sire_name: string | null; sire_registry_id: string | null; offspring: number | null; earners: number | null; total_money_cents: number | null };
const SIRE_COLS = "sire_key,sire_name,sire_registry_id,offspring,earners,total_money_cents";
const fixSire = (s: SireRow): SireSummary => ({ sire_key: s.sire_key, sire_name: s.sire_name ?? "Sire not named", reg_no: s.sire_registry_id, foal_year: null,
  offspring_count: Number(s.offspring ?? 0), earners: Number(s.earners ?? 0), total_money: Number(s.total_money_cents ?? 0) / 100, last_pulled_at: null,
  coverage_note: "Counts official and corrected results on horses whose sire is confirmed (levels T1 to T4)." });

export async function searchSires(q: string): Promise<Loaded<SireSummary>> {
  const sb = await supabaseServer();
  const term = q.replace(/[%_,()]/g, " ").trim().slice(0, 80);
  let query = sb.from("sire_stats_v").select(SIRE_COLS);
  if (term) query = query.ilike("sire_name", `%${term}%`);
  const r = await loadRows<SireRow>(query.order("total_money_cents", { ascending: false }).limit(30));
  return { ...r, rows: r.rows.map(fixSire) };
}

export async function getSire(key: string): Promise<{ sire: SireSummary | null; results: SireResult[]; state: Loaded<SireSummary>["state"] }> {
  const sb = await supabaseServer();
  const [s, rs] = await Promise.all([
    loadRows<SireRow>(sb.from("sire_stats_v").select(SIRE_COLS).eq("sire_key", key).limit(1)),
    loadRows<Record<string, unknown>>(sb.from("sire_offspring_results_v")
      .select("offspring_name,offspring_id,offspring_foal_year,parentage_trust,event_name,event_date,discipline,division,place,money_cents,result_status")
      .eq("sire_key", key).limit(5000)),
  ]);
  // The view lists official and corrected results only, so each counts at level T3 (a published source) or better.
  const results: SireResult[] = rs.rows.map((r) => ({
    horse: String(r.offspring_name ?? "Horse not named"), recordId: (r.offspring_id as string) ?? null, foalYear: r.offspring_foal_year == null ? null : Number(r.offspring_foal_year),
    dam: null, parentageTrust: asTrust(r.parentage_trust) ?? 5, event: String(r.event_name ?? ""), date: (r.event_date as string) ?? null,
    discipline: (r.discipline as string) ?? null, division: (r.division as string) ?? null, place: r.place == null ? null : Number(r.place),
    money: r.money_cents == null ? null : Number(r.money_cents) / 100, trust: 3, status: (r.result_status === "corrected" ? "corrected" : "official") as RecordStatus,
    source: "Official results", fromMember: false,
  }));
  return { sire: s.rows[0] ? fixSire(s.rows[0]) : null, results, state: s.state === "ok" ? rs.state : s.state };
}
