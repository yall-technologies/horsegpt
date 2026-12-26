import "server-only";
import { getTz } from "@core/config/tz";
import { supabaseServer } from "@core/supabase/server";
import { todayIn } from "@/lib/care-dates";
import { addCareRecord } from "@/lib/data/care";
import { madeFromPaper, type CheckedLine, type PaperCost, type PaperRecord, type PaperWarning } from "../domain/paper-records";

export type Filed = { records: number; cost: boolean; warning: PaperWarning; failed: boolean };
type Sb = Awaited<ReturnType<typeof supabaseServer>>;
type Paper = { id: string; animal_id: string | null; file_path: string; kind: string };

async function checkedPaper(sb: Sb, uploadId: string): Promise<{ paper: Paper; lines: CheckedLine[] } | null> {
  const [up, read] = await Promise.all([
    sb.from("uploads").select("id,animal_id,file_path,kind_detected,kind_hint").eq("id", uploadId).eq("status", "saved").maybeSingle(),
    sb.from("upload_fields").select("field,value,fixed_value").eq("upload_id", uploadId).in("decision", ["confirmed", "fixed"]).order("seq"),
  ]);
  const u = up.data as { id: string; animal_id: string | null; file_path: string; kind_detected: string | null; kind_hint: string | null } | null;
  if (up.error || read.error || !u) return null;
  const rows = (read.data ?? []) as { field: string; value: string | null; fixed_value: string | null }[];
  return { paper: { ...u, kind: u.kind_detected ?? u.kind_hint ?? "unknown" }, lines: rows.map((r) => ({ field: r.field, value: r.fixed_value ?? r.value ?? "" })) };
}

/** The same test or shot may already be on the horse, typed in or scanned before. */
async function alreadyThere(sb: Sb, horse: string, r: PaperRecord): Promise<boolean> {
  const { data } = await sb.from("care_records").select("title").eq("animal_id", horse).eq("kind", r.kind).eq("occurred_on", r.date).limit(50);
  const same = (data ?? []) as { title: string | null }[];
  return r.kind === "vaccine" ? same.some((x) => x.title?.toLowerCase() === r.title.toLowerCase()) : same.length > 0;
}

async function addRecord(sb: Sb, paper: Paper & { animal_id: string }, r: PaperRecord): Promise<boolean> {
  const next = r.endsOn && r.endsOn > r.date ? r.endsOn : null;
  const saved = await addCareRecord({ animalId: paper.animal_id, area: r.area, kind: r.kind, title: r.title, date: r.date, details: { ...r.details, filePath: paper.file_path }, nextDueOn: next });
  if (!saved.ok) return false;
  // care_record_add sets next_due_on. Trips and the show gate read expires_on, so a positive test is out of date the day it was taken.
  if (r.endsOn && r.kind !== "vaccine") {
    const { error } = await sb.from("care_records").update({ expires_on: r.endsOn }).eq("id", saved.id);
    if (error) console.error("[uploads] end date on the health record:", error.message);
  }
  const { error } = await sb.rpc("upload_made_record", { p_upload: paper.id, p_record: saved.id });
  if (error) console.error("[uploads] upload_made_record:", error.message);
  return true;
}

async function addCost(sb: Sb, paper: Paper, c: PaperCost): Promise<boolean> {
  const had = await sb.from("expenses").select("id").eq("receipt_path", paper.file_path).limit(1);
  if (had.data?.length) return true;
  const { error } = await sb.from("expenses").insert({ kind: c.kind, amount_cents: c.cents, spent_on: c.date, vendor: c.vendor?.slice(0, 120) ?? null, animal_id: paper.animal_id, receipt_path: paper.file_path });
  if (error) console.error("[uploads] cost from a bill:", error.message);
  return !error;
}

/** Puts a checked paper where it belongs: its test, certificate or shots on the horse's health record, a bill in costs. Safe to run twice. */
export async function filePaper(uploadId: string): Promise<Filed> {
  const sb = await supabaseServer();
  const checked = await checkedPaper(sb, uploadId);
  if (!checked) return { records: 0, cost: false, warning: null, failed: true };
  const { paper, lines } = checked;
  const made = madeFromPaper(paper.kind, lines, todayIn(await getTz()));
  const out: Filed = { records: 0, cost: false, warning: made.warning, failed: false };
  if (paper.animal_id) {
    for (const r of made.records) {
      if (await alreadyThere(sb, paper.animal_id, r)) continue;
      if (await addRecord(sb, { ...paper, animal_id: paper.animal_id }, r)) out.records++;
      else out.failed = true;
    }
  }
  if (made.cost) { out.cost = await addCost(sb, paper, made.cost); out.failed ||= !out.cost; }
  return out;
}
