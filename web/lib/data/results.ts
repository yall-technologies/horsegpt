import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import type { ExistingResult, ResultRow, SourceKind } from "@/lib/extract/core";
import { groupByHorse, type EventCard, type HorseResults } from "@/lib/results-core";
import type { Result } from "./uploads";

// Results and events reads/writes. Plain results: { ok, data } or { ok: false, error, missing }.
//
// Assumed backend (schema horsegpt):
//   results  id uuid, owner_id uuid null (null = shared data), record_id uuid null, horse_name text, event_name text,
//            event_date date, city text, producer text, class_name text, division text, place int, tie bool,
//            money numeric, time_text text, rider text, source_kind text ('paper'|'report'|'registry'|'upload'|'confirmed'|'web'),
//            source_label text, status text ('official'|'unofficial'|'from-upload'|'added-by-rider'|'confirmed'),
//            has_pedigree bool, upload_id uuid, created_at
//   events / entries: as in the results backend (see listEvents below).
// Row security: members read shared rows (owner_id null) and their own; they write only their own.
type Row = {
  id: string; record_id: string | null; horse_name: string | null; event_name: string; event_date: string | null; city: string | null;
  producer: string | null; class_name: string | null; division: string | null; place: number | null; tie: boolean | null; money: number | string | null;
  time_text: string | null; rider: string | null; source_kind: string | null; source_label: string | null; status: string | null; has_pedigree: boolean | null;
};
const COLS = "id,record_id,horse_name,event_name,event_date,city,producer,class_name,division,place,tie,money,time_text,rider,source_kind,source_label,status,has_pedigree";

function failed<T>(e: { message?: string; code?: string } | null, what: string): Result<T> {
  const missing = e?.code === "PGRST205" || e?.code === "42P01" || /does not exist|schema cache/i.test(e?.message ?? "");
  return { ok: false, missing, error: missing ? `${what} aren't switched on yet.` : `${what} can't be read right now. Try again in a minute.` };
}

function toRow(r: Row): ResultRow & { horse: string; recordId: string | null } {
  const kind = (r.source_kind ?? "registry") as SourceKind;
  return {
    id: r.id, horse: r.horse_name ?? "Horse not named", recordId: r.record_id, date: r.event_date, event: r.event_name, city: r.city, producer: r.producer,
    className: r.class_name, division: r.division, place: r.place, tie: Boolean(r.tie), money: r.money == null ? null : Number(r.money),
    rider: r.rider, time: r.time_text, source: { kind, label: r.source_label ?? "Registry data" },
    status: (r.status ?? "official") as ResultRow["status"],
  };
}

// Results we already hold for these horses (and rider-only rows for their riders), for matching an upload.
export async function findExistingResults(horseNames: string[], riders: string[]): Promise<Result<ExistingResult[]>> {
  const sb = await supabaseServer();
  const names = [...new Set(horseNames.map((n) => n.toUpperCase()))].slice(0, 30);
  const ppl = [...new Set(riders)].slice(0, 20);
  const q1 = names.length ? await sb.from("results").select(COLS).in("horse_name", names).limit(500) : { data: [], error: null };
  if (q1.error) return failed(q1.error, "Results");
  const q2 = ppl.length ? await sb.from("results").select(COLS).is("horse_name", null).in("rider", ppl).limit(200) : { data: [], error: null };
  if (q2.error) return failed(q2.error, "Results");
  const rows = [...((q1.data ?? []) as Row[]), ...((q2.data ?? []) as Row[])];
  return {
    ok: true,
    data: rows.map((r) => ({
      id: r.id, horse_name: r.horse_name, rider: r.rider, event: r.event_name, place_name: r.city, date: r.event_date, place: r.place,
      money: r.money == null ? null : Number(r.money), producer: r.producer, source: r.source_label ?? "Registry data", class_name: r.class_name,
      time: r.time_text, division: r.division, has_pedigree: r.has_pedigree ?? true,
    })),
  };
}

// The member's result history, grouped by horse, across producers and sources.
export async function myResultsByHorse(): Promise<Result<HorseResults[]>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.from("results").select(COLS).not("record_id", "is", null).order("event_date", { ascending: false }).limit(1000);
  if (error) return failed(error, "Results");
  return { ok: true, data: groupByHorse(((data ?? []) as Row[]).map(toRow)) };
}

export async function resultsForRecord(recordId: string): Promise<Result<ResultRow[]>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.from("results").select(COLS).eq("record_id", recordId).order("event_date", { ascending: false }).limit(500);
  if (error) return failed(error, "Results");
  return { ok: true, data: ((data ?? []) as Row[]).map(toRow) };
}

// Saves rows read from an upload (after the member said Add all), labelled with where they came from.
export async function addResults(recordId: string, uploadId: string, horse: string, rows: ResultRow[]): Promise<Result<number>> {
  if (!rows.length) return { ok: true, data: 0 };
  const sb = await supabaseServer();
  const { error } = await sb.from("results").insert(rows.map((r) => ({
    record_id: recordId, upload_id: uploadId, horse_name: horse.toUpperCase(), event_name: r.event, event_date: r.date, city: r.city ?? null,
    producer: r.producer ?? null, class_name: r.className ?? null, division: r.division ?? null, place: r.place, tie: r.tie ?? false,
    money: r.money, time_text: r.time ?? null, rider: r.rider, source_kind: r.source.kind, source_label: r.source.label, status: r.status, has_pedigree: true,
  })));
  return error ? failed(error, "Results") : { ok: true, data: rows.length };
}

// "Yes, that's him" on a possible match: the shared row is tied to the member's horse.
export async function confirmResults(recordId: string, ids: string[]): Promise<Result<number>> {
  if (!ids.length) return { ok: true, data: 0 };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("results_confirm_for_record", { p_record: recordId, p_result_ids: ids });
  return error ? failed(error, "Results") : { ok: true, data: ids.length };
}

// Events as the results backend stores them (20261216120000_horsegpt_horses_results.sql): status draft | published | live |
// results_in | final | cancelled. "Entered" = the member has an entry in it.
type EventRow = { id: string; name: string; starts_on: string | null; ends_on: string | null; city: string | null; state: string | null;
  entries_close_at: string | null; status: string | null };

export async function listEvents(): Promise<Result<EventCard[]>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.from("events")
    .select("id,name,starts_on,ends_on,city,state,entries_close_at,status")
    .neq("status", "cancelled").order("starts_on", { ascending: false }).limit(300);
  if (error) return failed(error, "Events");
  const { data: me } = await sb.auth.getUser().catch(() => ({ data: { user: null } }));
  const mine = me.user ? await sb.from("entries").select("event_id").eq("entrant_id", me.user.id).limit(1000) : { data: [] };
  const entered = new Set(((mine.data ?? []) as { event_id: string }[]).map((x) => x.event_id));
  return {
    ok: true,
    data: ((data ?? []) as EventRow[]).map((e) => ({
      id: e.id, name: e.name, startsOn: e.starts_on, endsOn: e.ends_on, city: [e.city, e.state].filter(Boolean).join(", ") || null, producer: null,
      entriesCloseAt: e.entries_close_at, resultsStatus: e.status === "final" ? "final" : e.status === "results_in" ? "in" : "none",
      entered: entered.has(e.id), source: e.status === "draft" ? "Draft: only you and your staff see it" : null,
    })),
  };
}
