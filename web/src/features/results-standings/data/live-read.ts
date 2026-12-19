import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { BoardLine } from "../domain/live-board";
import type { PayDivision } from "../domain/rounds";

// W19: one event's head and its placings for the live board. Row security decides which placings show.
export type LiveHead = { id: string; name: string; city: string | null; state: string | null; starts_on: string | null;
  arena_status: string | null; arena_note: string | null; arena_status_at: string | null };
type Row = { id: string; class_id: string; time_seconds: number | null; division: string | null; go_round: number; place: number | null; tie_count: number; time_text: string | null;
  score: number | null; money_cents: number; no_time_code: string | null; back_number: string | null; run_order: number | null;
  horse_name: string | null; rider_name: string | null; status: string; updated_at: string; classes: { name: string | null } | null };
const COLS = "id,class_id,time_seconds,division,go_round,place,tie_count,time_text,score,money_cents,no_time_code,back_number,run_order,horse_name,rider_name,status,updated_at,classes(name)";

export async function liveBoard(eventId: string, limit: number): Promise<{ ok: boolean; head: LiveHead | null; lines: BoardLine[]; divisions: PayDivision[] }> {
  const sb = await supabaseServer();
  const [ev, rs] = await Promise.all([
    sb.from("events").select("id,name,city,state,starts_on,arena_status,arena_note,arena_status_at").eq("id", eventId).maybeSingle(),
    sb.from("results").select(COLS).eq("event_id", eventId).in("status", ["unofficial", "official", "corrected"])
      .order("updated_at", { ascending: false }).limit(limit),
  ]);
  const lines = ((rs.data ?? []) as unknown as Row[]).map((r): BoardLine => ({
    id: r.id, classId: r.class_id, className: r.classes?.name ?? null, goRound: r.go_round, division: r.division, place: r.place, tie: r.tie_count,
    timeText: r.time_text, time: r.time_seconds == null ? null : Number(r.time_seconds), score: r.score, moneyCents: r.money_cents, noTime: r.no_time_code, back: r.back_number,
    runOrder: r.run_order, horse: r.horse_name, rider: r.rider_name, status: r.status, updatedAt: r.updated_at,
  }));
  const classIds = [...new Set(lines.map((l) => l.classId))];
  const dv = classIds.length
    ? await sb.from("class_divisions").select("class_id,division,sort,cutoff_seconds,purse_cents,payout_pcts").in("class_id", classIds).order("sort")
    : { data: [], error: null };
  const divisions = ((dv.data ?? []) as PayDivision[]).map((d) => ({
    ...d, cutoff_seconds: d.cutoff_seconds == null ? null : Number(d.cutoff_seconds), purse_cents: d.purse_cents == null ? null : Number(d.purse_cents),
    payout_pcts: (d.payout_pcts ?? []).map(Number),
  }));
  return { ok: !ev.error && !rs.error && !dv.error, head: (ev.data ?? null) as LiveHead | null, lines, divisions };
}
