import "server-only";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import { matchRow, parseTiming, secondsText, type EntryForMatch } from "@/lib/timing-import";
import { eventClasses, fail, type Saved } from "./events-extra-shared";

// ---------- timing files ----------

export type TimingUpload = { id: string; file_name: string | null; status: string; created_at: string; published_at: string | null; class_name: string | null; rows: number; flagged: number };
export type StagedRow = { id: string; row_no: number; place: number | null; back_number: string | null; rider_name: string | null; horse_name: string | null;
  time_text: string | null; no_time_code: string | null; run_order: number | null; issues: string[]; match_status: string; raw: { note?: string; penalties?: number; raw_time?: string } | null };

export async function classEntries(classId: string): Promise<EntryForMatch[]> {
  const { sb } = await db();
  const r = await loadRows<{ id: string; back_number: string | null; rider_name: string | null; horse_name: string | null; animal_id: string | null; rider_profile_id: string | null }>(
    sb.from("entries").select("id,back_number,rider_name,horse_name,animal_id,rider_profile_id").eq("class_id", classId).neq("status", "cancelled").limit(1000));
  return r.rows.map((e) => ({ id: e.id, back: e.back_number, rider: e.rider_name, horse: e.horse_name, animalId: e.animal_id, riderProfileId: e.rider_profile_id }));
}

/** Reads the file again on the server (never trusts the browser's preview), matches entries, and stages draft rows. */
export async function stageTiming(eventId: string, classId: string, fileName: string, text: string): Promise<Saved & { count?: number }> {
  const { sb } = await db();
  const parsed = parseTiming(text);
  if (!parsed.rows.length) return { ok: false, error: "No rows could be read from that file." };
  const entries = await classEntries(classId);
  const up = await sb.from("result_uploads").insert({ event_id: eventId, file_name: fileName.slice(0, 200), format: "other" }).select("id").single();
  if (up.error) return fail(up.error, "timing upload");
  const uploadId = (up.data as { id: string }).id;
  const rows = parsed.rows.map((r, i) => {
    const m = matchRow(r, entries);
    const dupBack = m.how === "none" && m.note != null;
    return {
      upload_id: uploadId, row_no: i + 1, class_id: classId, place: r.place, back_number: r.back?.slice(0, 10) ?? null,
      rider_name: r.rider?.slice(0, 120) ?? null, horse_name: r.horse?.slice(0, 120) ?? null,
      time_text: r.code ?? secondsText(r.total), time_seconds: r.total, no_time_code: r.code, run_order: r.order && r.order > 0 ? r.order : null,
      issues: r.issues, match_status: dupBack ? "needs_review" : m.entryId ? "matched" : "provisional",
      matched_animal_id: m.animalId, matched_rider_profile_id: m.riderProfileId,
      raw: { line: r.line, cells: r.raw, penalties: r.penalties, raw_time: r.timeText, note: m.note, matched_by: m.how },
    };
  });
  const ins = await sb.from("result_upload_rows").insert(rows);
  if (ins.error) {
    await sb.from("result_uploads").delete().eq("id", uploadId);
    return fail(ins.error, "timing rows");
  }
  return { ok: true, id: uploadId, count: rows.length };
}

export async function timingUploads(eventId: string): Promise<Loaded<TimingUpload>> {
  const { sb } = await db();
  const u = await loadRows<{ id: string; file_name: string | null; status: string; created_at: string; published_at: string | null }>(
    sb.from("result_uploads").select("id,file_name,status,created_at,published_at").eq("event_id", eventId).eq("format", "other").order("created_at", { ascending: false }).limit(30));
  if (u.state !== "ok" || !u.rows.length) return { rows: [], state: u.state };
  const r = await loadRows<{ upload_id: string; issues: string[]; match_status: string; class_id: string | null }>(
    sb.from("result_upload_rows").select("upload_id,issues,match_status,class_id").in("upload_id", u.rows.map((x) => x.id)).limit(5000));
  const cls = await eventClasses(eventId);
  const cname = new Map(cls.rows.map((c) => [c.id, c.name]));
  return {
    state: "ok",
    rows: u.rows.map((x) => {
      const mine = r.rows.filter((y) => y.upload_id === x.id);
      return { ...x, rows: mine.length, flagged: mine.filter((y) => (y.issues ?? []).length > 0 || y.match_status === "needs_review").length,
        class_name: cname.get(mine.find((y) => y.class_id)?.class_id ?? "") ?? null };
    }),
  };
}

export async function stagedRows(uploadId: string): Promise<Loaded<StagedRow>> {
  const { sb } = await db();
  return loadRows<StagedRow>(sb.from("result_upload_rows").select("id,row_no,place,back_number,rider_name,horse_name,time_text,no_time_code,run_order,issues,match_status,raw")
    .eq("upload_id", uploadId).order("row_no"));
}

export async function removeStagedRow(uploadId: string, rowId: string): Promise<Saved> {
  const { sb } = await db();
  const { error, data } = await sb.from("result_upload_rows").delete().eq("id", rowId).eq("upload_id", uploadId).select("id");
  if (!error && !(data ?? []).length) return { ok: false, error: "That row is already gone, or the file is published." };
  return error ? fail(error, "remove row") : { ok: true, id: rowId };
}

export async function discardUpload(uploadId: string): Promise<Saved> {
  const { sb } = await db();
  const { error, data } = await sb.from("result_uploads").delete().eq("id", uploadId).select("id");
  if (!error && !(data ?? []).length) return { ok: false, error: "Published files can't be thrown away here." };
  return error ? fail(error, "discard upload") : { ok: true, id: uploadId };
}

export async function publishTiming(uploadId: string, name: string): Promise<Saved> {
  const { sb } = await db();
  const { data, error } = await sb.rpc("timing_upload_publish", { p_upload: uploadId, p_name: name });
  return error ? fail(error, "publish timing") : { ok: true, id: String(data ?? "published") };
}

export type ClassResult = { place: number | null; horse_name: string | null; rider_name: string | null; time_text: string | null; back_number: string | null; status: string };

export async function publishedResults(eventId: string): Promise<Loaded<ClassResult & { class_id: string }>> {
  const { sb } = await db();
  return loadRows(sb.from("results").select("class_id,place,horse_name,rider_name,time_text,back_number,status").eq("event_id", eventId)
    .in("status", ["unofficial", "official", "corrected"]).order("place", { ascending: true, nullsFirst: false }).limit(1000));
}
