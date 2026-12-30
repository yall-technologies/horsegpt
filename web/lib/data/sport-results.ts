import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { isMissing } from "@core/data/safe";
import type { SportResultStatus } from "@/lib/sport-results-core";

// Member-added results for sports with no published results (migration 20261217270000_horsegpt_sport_result_uploads.sql).
// A row is Pending until an admin reviews it; only reviewed rows count. Writes go through the database functions only.

export type SportResult = {
  id: string; discipline_id: string; event_name: string; event_date: string; location: string | null; class_name: string | null;
  place: number | null; horse_name: string; rider_name: string | null; extra_person: string | null; score_text: string | null;
  money: number | null; source_url: string | null; source_note: string | null; trust_level: 4 | 5; status: SportResultStatus;
  submitted_by: string | null; review_note: string | null; reviewed_at: string | null; appealed_at: string | null; created_at: string;
};
export type SportLog = { upload_id: string; action: string; note: string | null; evidence_url: string | null; created_at: string };
export type Loaded<T> = { state: "ok" | "missing" | "error"; data: T };
export type Done = { ok: true; id?: string } | { ok: false; error: string };

type PgError = { code?: string; message?: string } | null;
const COLS = "id,discipline_id,event_name,event_date,location,class_name,place,horse_name,rider_name,extra_person,score_text,money,source_url,source_note,trust_level,status,submitted_by,review_note,reviewed_at,appealed_at,created_at";
const st = (e: PgError) => (!e ? "ok" : isMissing(e) ? "missing" : "error") as Loaded<unknown>["state"];
function failMsg(e: PgError, what: string): string {
  if (isMissing(e)) return `${what} isn't switched on yet. Nothing was lost.`;
  const hg = /HG_[A-Z_]+: ([^\n]+)$/.exec(e?.message ?? "")?.[1];
  if (hg) return (hg[0] ?? "").toUpperCase() + hg.slice(1) + ".";
  if (e?.code === "23514") return "Some values are out of range. Check the date, placing and money.";
  return `${what} didn't go through. Check your signal and try again.`;
}

export type SubmitInput = {
  discipline: string; event: string; date: string; location: string | null; className: string | null; place: number | null;
  horse: string; rider: string | null; extra: string | null; score: string | null; money: number | null; sourceUrl: string | null; sourceNote: string | null;
};
export async function submitSportResult(x: SubmitInput): Promise<Done> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("sport_result_submit", {
    p_discipline: x.discipline, p_event: x.event, p_date: x.date, p_location: x.location, p_class: x.className, p_place: x.place,
    p_horse: x.horse, p_rider: x.rider, p_extra_person: x.extra, p_score: x.score, p_money: x.money, p_source_url: x.sourceUrl, p_source_note: x.sourceNote,
  });
  return error ? { ok: false, error: failMsg(error, "Adding this result") } : { ok: true, id: data as string };
}

export async function mySportResults(userId: string): Promise<Loaded<SportResult[]>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.from("sport_result_uploads").select(COLS).eq("submitted_by", userId).order("created_at", { ascending: false }).limit(200);
  return { state: st(error), data: (data ?? []) as SportResult[] };
}

// Reviewed rows (approved, plus disputed ones shown with their flag) for one sport, newest event first.
export async function reviewedSportResults(discipline: string): Promise<Loaded<SportResult[]>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.from("sport_result_uploads").select(COLS).eq("discipline_id", discipline).in("status", ["approved", "disputed"])
    .order("event_date", { ascending: false }).order("place", { ascending: true, nullsFirst: false }).limit(300);
  return { state: st(error), data: (data ?? []) as SportResult[] };
}

export async function sportResultCounts(): Promise<Loaded<{ discipline_id: string; reviewed: number; waiting: number }[]>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("sport_result_counts");
  return { state: st(error), data: ((data ?? []) as { discipline_id: string; reviewed: number | string; waiting: number | string }[])
    .map((r) => ({ discipline_id: r.discipline_id, reviewed: Number(r.reviewed), waiting: Number(r.waiting) })) };
}

// Admin queue: pending and disputed rows, oldest first, with their log.
export async function sportResultQueue(): Promise<Loaded<{ rows: SportResult[]; log: SportLog[] }>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.from("sport_result_uploads").select(COLS).in("status", ["pending", "disputed"]).order("created_at", { ascending: true }).limit(200);
  const rows = (data ?? []) as SportResult[];
  if (error || !rows.length) return { state: st(error), data: { rows, log: [] } };
  const { data: lg, error: le } = await sb.from("sport_result_upload_log").select("upload_id,action,note,evidence_url,created_at")
    .in("upload_id", rows.map((r) => r.id)).order("created_at", { ascending: true });
  return { state: st(le), data: { rows, log: (lg ?? []) as SportLog[] } };
}

export async function decideSportResult(id: string, decision: "approved" | "rejected", note: string | null): Promise<Done> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("admin_sport_result_decide", { p_id: id, p_decision: decision, p_note: note });
  return error ? { ok: false, error: failMsg(error, "That decision") } : { ok: true };
}

export async function disputeSportResult(id: string, reason: string, evidence: string | null): Promise<Done> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("sport_result_dispute", { p_id: id, p_reason: reason, p_evidence_url: evidence });
  return error ? { ok: false, error: failMsg(error, "That dispute") } : { ok: true };
}

export async function appealSportResult(id: string, reason: string): Promise<Done> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("sport_result_appeal", { p_id: id, p_reason: reason });
  return error ? { ok: false, error: failMsg(error, "That appeal") } : { ok: true };
}
