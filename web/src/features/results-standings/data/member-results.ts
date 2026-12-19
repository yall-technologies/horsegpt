import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { db } from "@core/data/db";
import { myEntries } from "@/lib/data/events";
import { SOURCE, type SourceTag } from "@core/records/source";
import type { ExistingResult, ResultRow } from "@core/records/result-row";
import { groupByHorse, type EventCard, type HorseResults } from "../domain/results-core";
import type { Result } from "@core/data/result";
import { myHorsesRpc } from "@/lib/data/horses";
import { FIELD, LIST } from "../config/limits";
import { resultsRules } from "./rules";

// Results and events reads/writes. Plain results: { ok, data } or { ok: false, error, missing }.
// Backend: 20261216120000_horsegpt_horses_results.sql (schema horsegpt).
//   results   shared, read-only for members (producers and offices write them): event_id -> events, class_id -> classes,
//             data_source_id -> data_sources, place, tie_count, money_cents, time_text, no_time_code, horse_name,
//             animal_id, rider_name, division, status ('unofficial'|'official'|'corrected'|...).
//   app_runs  the member's own runs (typed, or rows read from their uploaded report): owner_id, animal_id, horse_name,
//             rider_name, event_name, class_name, division, run_on (required), time_text, place, money_cents, source
//             ('typed'|'photo'|'report_equistat'|'report_other'...), upload_id, matched_result_id (= "that's my horse"
//             on a shared result), verification. Private by default.
//   events    name, starts_on, ends_on, city, state, entries_close_at, status ('published'|'live'|'results_in'|'final'...),
//             producer_profile_id -> profiles; my_entries() lists the member's entries.
//   upload_link_record(p_upload, p_target_kind, p_target_id, p_action) records that an upload linked a result.

type Ev = { name: string; starts_on: string | null; city: string | null; state: string | null; profiles: { name: string } | null } | null;
type SharedRow = {
  id: string; place: number | null; tie_count: number | null; money_cents: number | null; time_text: string | null; no_time_code: string | null;
  horse_name: string | null; animal_id: string | null; registry_horse_id: string | null; rider_name: string | null; division: string | null; status: string;
  events: Ev; classes: { name: string } | null; data_sources: { name: string } | null;
};
const SHARED = "id,place,tie_count,money_cents,time_text,no_time_code,horse_name,animal_id,registry_horse_id,rider_name,division,status,events(name,starts_on,city,state,profiles(name)),classes(name),data_sources(name)";
type RunRow = {
  id: string; animal_id: string | null; horse_name: string | null; rider_name: string | null; event_name: string | null; class_name: string | null;
  division: string | null; run_on: string; time_text: string | null; place: number | null; money_cents: number; source: string; matched_result_id: string | null; notes: string | null;
};
const RUN = "id,animal_id,horse_name,rider_name,event_name,class_name,division,run_on,time_text,place,money_cents,source,matched_result_id,notes";

function failed<T>(e: { message?: string; code?: string } | null, what: string): Result<T> {
  const missing = e?.code === "PGRST205" || e?.code === "42P01" || /does not exist|schema cache/i.test(e?.message ?? "");
  return { ok: false, missing, error: missing ? `${what} aren't switched on yet.` : `${what} can't be read right now. Try again in a minute.` };
}

const money = (c: number | null | undefined) => (c == null ? null : Number(c) / 100);
const sharedSource = (r: SharedRow): SourceTag => ({ kind: "report", label: r.data_sources?.name ?? "Event results" });
function fromShared(r: SharedRow): ResultRow & { horse: string; recordId: string | null } {
  return {
    id: r.id, horse: r.horse_name ?? "Horse not named", recordId: r.animal_id, date: r.events?.starts_on ?? null, event: r.events?.name ?? "Event",
    city: [r.events?.city, r.events?.state].filter(Boolean).join(", ") || null, producer: r.events?.profiles?.name ?? null, className: r.classes?.name ?? null,
    division: r.division, place: r.place, tie: (r.tie_count ?? 1) > 1, money: money(r.money_cents), rider: r.rider_name, time: r.time_text ?? r.no_time_code,
    source: sharedSource(r), status: r.status === "unofficial" ? "unofficial" : "official",
  };
}
// How each run source shows (W9): the database list "run_sources", each item's extra.trust and extra.member_label.
type Tags = Map<string, SourceTag>;
async function runSourceTags(): Promise<Tags> {
  const kinds = new Set(Object.keys(SOURCE));
  return new Map((await resultsRules()).list("run_sources").map((i) => {
    const trust = String(i.extra?.trust ?? "upload"), label = i.extra?.member_label;
    const kind = (kinds.has(trust) ? trust : "upload") as keyof typeof SOURCE;
    return [i.item_key, { kind: SOURCE[kind].kind, label: typeof label === "string" && label ? label : i.label }];
  }));
}
function fromRun(r: RunRow, tags: Tags): ResultRow & { horse: string; recordId: string | null } {
  return {
    id: r.id, horse: r.horse_name ?? "Horse not named", recordId: r.animal_id, date: r.run_on, event: r.event_name ?? "Event", city: null,
    producer: r.notes, className: r.class_name, division: r.division, place: r.place, tie: false, money: money(r.money_cents), rider: r.rider_name,
    time: r.time_text, source: r.matched_result_id ? SOURCE.confirmed : tags.get(r.source) ?? SOURCE.upload,
    status: r.matched_result_id ? "confirmed" : r.source === "typed" ? "added-by-rider" : "from-upload",
  };
}
// Shared rows plus the member's runs, without counting a confirmed shared row twice.
function merge(shared: SharedRow[], runs: RunRow[], tags: Tags) {
  const confirmed = new Set(runs.map((r) => r.matched_result_id).filter(Boolean));
  return [...shared.filter((s) => !confirmed.has(s.id)).map(fromShared), ...runs.map((r) => fromRun(r, tags))]
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
}

// Results we already hold for these horses (and rider-only rows for their riders), for matching an upload.
export async function findExistingResults(horseNames: string[], riders: string[]): Promise<Result<ExistingResult[]>> {
  const sb = await supabaseServer();
  const names = [...new Set(horseNames.flatMap((n) => [n, n.toUpperCase()]))].slice(0, LIST.horseNames);
  const ppl = [...new Set(riders)].slice(0, LIST.riders);
  const q1 = names.length ? await sb.from("results").select(SHARED).in("horse_name", names).limit(500) : { data: [], error: null };
  if (q1.error) return failed(q1.error, "Results");
  const q2 = ppl.length ? await sb.from("results").select(SHARED).is("horse_name", null).in("rider_name", ppl).limit(200) : { data: [], error: null };
  if (q2.error) return failed(q2.error, "Results");
  const rows = [...((q1.data ?? []) as unknown as SharedRow[]), ...((q2.data ?? []) as unknown as SharedRow[])];
  return {
    ok: true,
    data: rows.map((r) => ({
      id: r.id, horse_name: r.horse_name, rider: r.rider_name, event: r.events?.name ?? "Event", place_name: r.events?.city ?? null, date: r.events?.starts_on ?? null,
      place: r.place, money: money(r.money_cents), producer: r.events?.profiles?.name ?? null, source: sharedSource(r).label, class_name: r.classes?.name ?? null,
      time: r.time_text ?? r.no_time_code, division: r.division, has_pedigree: Boolean(r.animal_id || r.registry_horse_id),
    })),
  };
}

// The member's result history, grouped by horse, across producers and sources: their own runs, and shared
// results on horses they own or are tied to (my_horses()).
export async function myResultsByHorse(): Promise<Result<HorseResults[]>> {
  const { sb, userId } = await db(); // token checked locally, no sign-in server round trip (load test Dec 16)
  if (!userId) return { ok: true, data: [] };
  const [mine, runs, tags] = await Promise.all([
    myHorsesRpc(),
    sb.from("app_runs").select(RUN).eq("owner_id", userId).order("run_on", { ascending: false }).limit(LIST.myRuns),
    runSourceTags(),
  ]);
  if (mine.error) return failed(mine.error, "Results");
  if (runs.error) return failed(runs.error, "Results");
  const ids = ((mine.data ?? []) as { id: string }[]).map((h) => h.id).slice(0, LIST.myHorses);
  const shared = ids.length ? await sb.from("results").select(SHARED).in("animal_id", ids).limit(LIST.sharedResults) : { data: [], error: null };
  if (shared.error) return failed(shared.error, "Results");
  return { ok: true, data: groupByHorse(merge((shared.data ?? []) as unknown as SharedRow[], (runs.data ?? []) as RunRow[], tags)) };
}

// Everything on one horse (recordId = horsegpt.animals id).
export async function resultsForRecord(recordId: string): Promise<Result<ResultRow[]>> {
  if (!/^[0-9a-f-]{36}$/i.test(recordId)) return { ok: true, data: [] };
  const sb = await supabaseServer();
  const [shared, runs, tags] = await Promise.all([
    sb.from("results").select(SHARED).eq("animal_id", recordId).limit(500),
    sb.from("app_runs").select(RUN).eq("animal_id", recordId).order("run_on", { ascending: false }).limit(500),
    runSourceTags(),
  ]);
  if (shared.error) return failed(shared.error, "Results");
  if (runs.error) return failed(runs.error, "Results");
  return { ok: true, data: merge((shared.data ?? []) as unknown as SharedRow[], (runs.data ?? []) as RunRow[], tags) };
}

const clip = (s: string | null | undefined, n: number) => (s ? s.trim().slice(0, n) || null : null);
function runSource(s: SourceTag): string {
  if (s.kind === "report") return /equi-?stat/i.test(s.label) ? "report_equistat" : "report_other";
  return s.kind === "confirmed" ? "typed" : "photo";
}

// Saves rows read from an upload (after the member said Add all) as the member's own runs, labelled with where
// they came from. Rows without a date are left out (a run needs its date).
export async function addResults(recordId: string, uploadId: string | null, horse: string, rows: ResultRow[]): Promise<Result<number>> {
  const dated = rows.filter((r) => r.date);
  if (!dated.length) return { ok: true, data: 0 };
  const sb = await supabaseServer();
  const { error } = await sb.from("app_runs").insert(dated.map((r) => ({
    animal_id: recordId, horse_name: clip(horse, FIELD.name), rider_name: clip(r.rider, FIELD.name), event_name: clip(r.event, FIELD.place), class_name: clip(r.className, FIELD.name),
    division: clip(r.division, FIELD.division), run_on: r.date, time_text: clip(r.time, FIELD.time), place: r.place && r.place >= 1 ? Math.floor(r.place) : null,
    money_cents: Math.max(0, Math.round((r.money ?? 0) * 100)), source: runSource(r.source), upload_id: uploadId,
    notes: clip([r.producer, r.city, r.note].filter(Boolean).join(" · "), FIELD.note),
  })));
  return error ? failed(error, "Results") : { ok: true, data: dated.length };
}

// "Yes, that's him" on a shared result: kept as the member's run pointing at it (app_runs.matched_result_id), and
// recorded on the upload that found it (upload_link_record) when there is one.
export async function confirmResults(recordId: string, ids: string[], uploadId?: string | null): Promise<Result<number>> {
  const want = ids.filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  if (!want.length) return { ok: true, data: 0 };
  const sb = await supabaseServer();
  const [shared, have] = await Promise.all([
    sb.from("results").select(SHARED).in("id", want),
    sb.from("app_runs").select("matched_result_id").eq("animal_id", recordId).in("matched_result_id", want),
  ]);
  if (shared.error) return failed(shared.error, "Results");
  if (have.error) return failed(have.error, "Results");
  const done = new Set(((have.data ?? []) as { matched_result_id: string }[]).map((r) => r.matched_result_id));
  const rows = ((shared.data ?? []) as unknown as SharedRow[]).filter((r) => !done.has(r.id) && r.events?.starts_on);
  if (rows.length) {
    const { error } = await sb.from("app_runs").insert(rows.map((r) => ({
      animal_id: recordId, horse_name: clip(r.horse_name, FIELD.name), rider_name: clip(r.rider_name, FIELD.name), event_name: clip(r.events?.name, FIELD.place),
      class_name: clip(r.classes?.name, FIELD.name), division: clip(r.division, FIELD.division), run_on: r.events!.starts_on, time_text: clip(r.time_text ?? r.no_time_code, FIELD.time),
      place: r.place, money_cents: Math.max(0, Number(r.money_cents ?? 0)), source: "typed", matched_result_id: r.id, upload_id: uploadId ?? null,
    })));
    if (error) return failed(error, "Results");
  }
  if (uploadId) {
    for (const id of want) {
      const { error } = await sb.rpc("upload_link_record", { p_upload: uploadId, p_target_kind: "run", p_target_id: id, p_action: "linked" });
      // Refused while the backend is still reading the file (status queued/reading): the run above keeps the link.
      if (error) console.error("[results] upload_link_record:", error.message);
    }
  }
  return { ok: true, data: want.length };
}

type EventRow = {
  id: string; name: string; starts_on: string | null; ends_on: string | null; city: string | null; state: string | null; entries_close_at: string | null;
  status: string; profiles: { name: string } | null; data_sources: { name: string } | null;
};

export async function listEvents(): Promise<Result<EventCard[]>> {
  const sb = await supabaseServer();
  const [ev, mine] = await Promise.all([
    sb.from("events").select("id,name,starts_on,ends_on,city,state,entries_close_at,status,profiles(name),data_sources(name)")
      .neq("status", "draft").neq("status", "cancelled").is("hidden_at", null).order("starts_on", { ascending: false }).limit(LIST.upcomingEvents),
    myEntries(),
  ]);
  if (ev.error) return failed(ev.error, "Events");
  const entered = new Set(mine.rows.map((e) => e.event_id));
  return {
    ok: true,
    data: ((ev.data ?? []) as unknown as EventRow[]).map((e) => ({
      id: e.id, name: e.name, startsOn: e.starts_on, endsOn: e.ends_on, city: [e.city, e.state].filter(Boolean).join(", ") || null,
      producer: e.profiles?.name ?? null, entriesCloseAt: e.entries_close_at,
      resultsStatus: e.status === "final" ? "final" : e.status === "results_in" ? "in" : "none", entered: entered.has(e.id), source: e.data_sources?.name ?? null,
    })),
  };
}
