import "server-only";
import { db, loaded, savedError, type Loaded, type Saved } from "@core/data/db";
import type { Run } from "../domain/runs";
import { SIGN_IN } from "./shared";
import { isUuid } from "../domain/form";

// Saved runs: training_logs rows of kind "run". Row security limits all of it to the signed-in member.
export type RunSource = "timer" | "manual" | "video";
export type SavedRun = Run & { eventName: string | null; notes: string | null; source: string };
type RunRow = { id: string; animal_id: string | null; on_date: string; run_time_ms: number; splits_ms: number[] | null; pattern: string | null; event_name: string | null; notes: string | null; source: string; created_at: string };
const COLUMNS = "id,animal_id,on_date,run_time_ms,splits_ms,pattern,event_name,notes,source,created_at";
const toRun = (r: RunRow): SavedRun => ({
  id: r.id, horseId: r.animal_id, date: r.on_date, ms: r.run_time_ms, splits: r.splits_ms, pattern: r.pattern,
  eventName: r.event_name, notes: r.notes, source: r.source, createdAt: r.created_at,
});

/** The database answers at most this many rows at a time (supabase max_rows). */
const PAGE = 1000;

/** The newest runs first, up to `most`, read a page at a time. */
export async function listRuns(most: number): Promise<Loaded<SavedRun>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const rows: SavedRun[] = [];
  for (let from = 0; from < most; from += PAGE) {
    const to = Math.min(from + PAGE, most) - 1;
    const { data, error } = await sb.from("training_logs").select(COLUMNS)
      .eq("rider_id", userId).eq("kind", "run").not("run_time_ms", "is", null)
      .order("on_date", { ascending: false }).order("created_at", { ascending: false }).order("id").range(from, to);
    const out = loaded((data ?? []) as RunRow[], error, "listRuns");
    if (out.failed) return { failed: true, rows };
    rows.push(...out.rows.map(toRun));
    if (out.rows.length <= to - from) break;
  }
  return { failed: false, rows };
}
export async function getRun(id: string): Promise<{ run: SavedRun | null; failed: boolean }> {
  if (!isUuid(id)) return { run: null, failed: false };
  const { sb, userId } = await db();
  if (!userId) return { run: null, failed: false };
  const { data, error } = await sb.from("training_logs").select(COLUMNS).eq("id", id).eq("rider_id", userId).eq("kind", "run").not("run_time_ms", "is", null).maybeSingle();
  if (error) console.error("getRun", error.message);
  return { run: data ? toRun(data as RunRow) : null, failed: Boolean(error) };
}

export type RunInput = { horseId: string | null; date: string; ms: number; splits: number[] | null; pattern: string | null; eventName: string | null; notes: string | null };
const columns = (r: RunInput) => ({
  animal_id: r.horseId, on_date: r.date, run_time_ms: r.ms, splits_ms: r.splits?.length ? r.splits : null,
  pattern: r.pattern, event_name: r.eventName, notes: r.notes, what: r.pattern ? `${r.pattern} run` : "Run",
});
export async function addRun(r: RunInput & { source: RunSource }): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.from("training_logs").insert({ rider_id: userId, kind: "run", source: r.source, ...columns(r) }).select("id").single();
  if (error || !data) return savedError(error, "addRun");
  return { ok: true, id: (data as { id: string }).id };
}
export async function updateRun(id: string, r: RunInput): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.from("training_logs").update(columns(r)).eq("id", id).eq("rider_id", userId).eq("kind", "run").select("id");
  if (error) return savedError(error, "updateRun");
  return data?.length ? { ok: true, id } : { ok: false, error: "That run is gone. It may have been deleted on another device." };
}
export async function deleteRun(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.from("training_logs").delete().eq("id", id).eq("rider_id", userId).eq("kind", "run");
  if (error) return savedError(error, "deleteRun");
  return { ok: true, id };
}
