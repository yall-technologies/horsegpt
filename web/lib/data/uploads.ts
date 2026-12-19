import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { supabaseServer } from "@core/supabase/server";
import type { Decisions, ExistingRecord, Extraction, FileInfo, HorseRecordData, Proposal, WritePlan } from "@/lib/extract/core";
import { myHorsesRpc } from "./horses";

// Every read and write for smart uploads and the records they make. Each function returns a plain
// result: { ok: true, data } or { ok: false, error, missing } so screens can show an empty or error state
// instead of crashing. `missing` is true when the table or storage bucket doesn't exist yet.
//
// Backend: 20261216110000_horsegpt_uploads.sql (schema horsegpt, private bucket "records", path <user id>/...).
//   upload_create(p_file_path, p_mime, p_size, p_sha256, p_file_name, p_kind_hint, p_animal_id, p_visibility,
//     p_batch_id, p_source) -> {upload_id, duplicate, first_added_at}: one uploads row per file, queued for the
//     backend reader (extraction_jobs). The app's own upload id is the batch id that groups a turn's files.
//   my_uploads(p_status, p_batch) -> the member's files with status queued|reading|needs_review|needs_retake|saved|failed|undone.
//   upload_find_duplicate(p_sha256). Members may update uploads.animal_id (and title, visibility, kind_hint) only.
//   The horse a saved upload made is a horsegpt.animals row; its results are app_runs (lib/data/results.ts).
// Migration 20261216230000_horsegpt_screen_gaps.sql adds the member's own review: uploads.note (what they typed), uploads.review (jsonb
//   object, 20 KB at most: the app keeps its proposal, extractions and answers there so /uploads/[id] can reopen an unsaved review),
//   uploads.member_status 'saved' | 'nothing_saved' and upload_set_review(p_upload, p_review) which sets them (review.status and
//   review.note are copied to the columns). upload_link_record now also works while a file is queued or being read.
//   Ancestors from a paper go to animal_ancestor_set(p_animal, p_path 'sire' | 'dam.sire' ..., p_registry_id, p_name, p_parent_animal,
//   p_source, p_source_ref): up to 5 generations, each with a trust level (a member's own typing is T5; with an upload as source, T4).
export type Result<T> = { ok: true; data: T } | { ok: false; error: string; missing?: boolean };

export const BUCKET = "records";
const ok = <T>(data: T): Result<T> => ({ ok: true, data });
function fail<T>(e: { message?: string; code?: string } | null | undefined, what: string): Result<T> {
  const msg = e?.message ?? "";
  const missing = e?.code === "PGRST205" || e?.code === "PGRST202" || e?.code === "42P01" || /does not exist|could not find the function|schema cache/i.test(msg);
  return { ok: false, missing, error: missing ? `${what} isn't switched on yet.` : `${what} couldn't be reached. Try again in a minute.` };
}

export type UploadFile = FileInfo & { type: string; sha256: string };
export type UploadRow = {
  id: string; files: UploadFile[]; note: string | null; status: "reading" | "needs_review" | "saved" | "failed" | "cancelled";
  proposal: Proposal | null; extractions: Extraction[] | null; decisions: Decisions | null; record_id: string | null; created_at: string;
};

const safeName = (n: string) => n.replace(/[^\w.-]+/g, "_").slice(-80) || "file";

// The file types the records bucket and uploads table accept. Phones sometimes send no type: go by the name.
const MIME_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", heic: "image/heic", heif: "image/heif", webp: "image/webp",
  mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", pdf: "application/pdf", doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", csv: "text/csv",
};
const ALLOWED = new Set(Object.values(MIME_BY_EXT));
export function mimeOf(type: string, name: string): string | null {
  if (ALLOWED.has(type)) return type;
  return MIME_BY_EXT[name.split(".").pop()?.toLowerCase() ?? ""] ?? null;
}
export const sha256Of = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

// Stores one file in the member's private folder. Fails plainly when the bucket isn't there yet.
export async function storeFile(userId: string, uploadId: string, n: number, file: File): Promise<Result<UploadFile>> {
  const mime = mimeOf(file.type, file.name);
  if (!mime) return { ok: false, error: `${file.name} isn't a file type I can keep. Send a photo, PDF, video, Word or Excel file.` };
  const sb = await supabaseServer();
  const bytes = new Uint8Array(await file.arrayBuffer());
  const path = `${userId}/${uploadId}/${n}-${safeName(file.name)}`;
  const { error } = await sb.storage.from(BUCKET).upload(path, bytes, { contentType: mime, upsert: false });
  if (error) {
    const missing = /bucket not found|not found/i.test(error.message);
    return { ok: false, missing, error: missing ? "File storage isn't switched on yet, so nothing was uploaded." : "The file didn't upload. Check your signal and try again." };
  }
  return ok({ name: file.name, kind: kindOf(mime, file.name), size: file.size, path, type: mime, sha256: sha256Of(bytes) });
}

// Reads back a stored file (for a file sent straight to storage from the phone, too big for one request).
export async function readStoredFile(path: string): Promise<Result<Uint8Array>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.storage.from(BUCKET).download(path);
  if (error || !data) return { ok: false, error: "That file couldn't be read back from storage.", missing: /not found/i.test(error?.message ?? "") };
  return ok(new Uint8Array(await data.arrayBuffer()));
}

export function kindOf(type: string, name: string): FileInfo["kind"] {
  if (type.startsWith("image/") || /\.(heic|heif|jpe?g|png|webp)$/i.test(name)) return "photo";
  if (type === "application/pdf" || /\.pdf$/i.test(name)) return "pdf";
  if (type.startsWith("video/") || /\.(mp4|mov|m4v)$/i.test(name)) return "video";
  if (/csv|excel|spreadsheet/.test(type) || /\.(csv|xlsx?)$/i.test(name)) return "sheet";
  return "other";
}

export function newUploadId() {
  return randomUUID();
}

export type Registered = { name: string; uploadId: string; duplicate: boolean; firstAddedAt: string };

// Registers each stored file (upload_create), grouped under the app's upload id as the batch. A file added before
// comes back as duplicate (the earlier row); the new copy is taken out of storage again.
export async function createUpload(batchId: string, files: UploadFile[], source = "chat"): Promise<Result<Registered[]>> {
  const sb = await supabaseServer();
  const out: Registered[] = [];
  for (const f of files) {
    const { data, error } = await sb.rpc("upload_create", {
      p_file_path: f.path, p_mime: f.type, p_size: f.size, p_sha256: f.sha256, p_file_name: f.name.slice(0, 200),
      p_kind_hint: null, p_animal_id: null, p_visibility: "private", p_batch_id: batchId, p_source: source,
    });
    if (error) {
      if (/HG_UPLOAD_LIMIT/.test(error.message ?? "")) return { ok: false, error: "That's 200 files today, the daily limit. Add the rest tomorrow." };
      return fail(error, "Saving uploads");
    }
    const row = (Array.isArray(data) ? data[0] : data) as { upload_id: string; duplicate: boolean; first_added_at: string };
    if (row.duplicate && f.path) await sb.storage.from(BUCKET).remove([f.path]);
    out.push({ name: f.name, uploadId: row.upload_id, duplicate: row.duplicate, firstAddedAt: row.first_added_at });
  }
  return ok(out);
}

// Same file added before? Returns the earlier upload so the member is told instead of getting duplicates.
export async function findSameFile(sha256: string): Promise<Result<{ id: string; created_at: string } | null>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("upload_find_duplicate", { p_sha256: sha256 });
  if (error) return fail(error, "Uploads");
  const row = ((data ?? []) as { upload_id: string; first_added_at: string; status: string }[]).find((r) => r.status !== "undone");
  return ok(row ? { id: row.upload_id, created_at: row.first_added_at } : null);
}

// A batch still "queued" with no review after 30 minutes was never read (the app reads files while you wait):
// show "Couldn't read" instead of "Reading" forever.
const STALE_MS = 30 * 60_000;
const stale = (rows: { created_at: string }[]) => rows.every((r) => Date.now() - Date.parse(r.created_at) > STALE_MS);

type MyUpload = { id: string; file_name: string | null; mime_type: string; kind: string; status: string; animal_id: string | null; created_at: string; batch_id: string | null };

// One app upload (a batch of files) from its rows. Saved = the app tied the files to a horse (animal_id).
type ReviewRow = { id: string; note: string | null; review: { proposal?: Proposal; extractions?: Extraction[]; decisions?: Decisions } | null; member_status: string | null };
function batchOf(id: string, rows: MyUpload[], reviews: ReviewRow[] = []): UploadRow {
  const st = rows.map((r) => r.status);
  const animal = rows.find((r) => r.animal_id)?.animal_id ?? null;
  const mine = reviews.find((r) => r.review?.proposal) ?? null;
  const nothing = reviews.length > 0 && reviews.every((r) => r.member_status === "nothing_saved");
  // A review the app already built (chat files waiting on the member's answers) means "Needs your review", not "Reading",
  // even while the backend's own reader still has the files queued.
  const status: UploadRow["status"] = nothing ? "cancelled" : animal || st.every((s) => s === "saved") ? "saved"
    : mine || st.includes("needs_review") ? "needs_review"
    : st.some((s) => s === "queued" || s === "reading") && !stale(rows) ? "reading"
    : st.every((s) => s === "undone") ? "cancelled" : "failed";
  return {
    id, note: reviews.find((r) => r.note)?.note ?? null, status, proposal: mine?.review?.proposal ?? null, extractions: mine?.review?.extractions ?? null,
    decisions: mine?.review?.decisions ?? null, record_id: animal,
    created_at: rows.map((r) => r.created_at).sort()[0],
    files: rows.map((r) => ({ name: r.file_name ?? "File", kind: kindOf(r.mime_type, r.file_name ?? ""), size: 0, path: null, type: r.mime_type, sha256: "" })),
  };
}

export async function getUpload(id: string): Promise<Result<UploadRow | null>> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return ok(null);
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("my_uploads", { p_status: null, p_batch: id });
  if (error) return fail(error, "Uploads");
  let rows = (data ?? []) as MyUpload[];
  if (!rows.length) {
    const all = await sb.rpc("my_uploads", { p_status: null, p_batch: null });
    if (all.error) return fail(all.error, "Uploads");
    rows = ((all.data ?? []) as MyUpload[]).filter((r) => r.id === id);
  }
  if (!rows.length) return ok(null);
  const rev = await sb.from("uploads").select("id,note,review,member_status").eq("batch_id", id).neq("status", "undone");
  return ok(batchOf(id, rows, (rev.data ?? []) as ReviewRow[]));
}

// Keeps the member's own review with their files: what they typed, and what the app read and asked, so the review can be reopened
// from Uploads. Too large to keep (over 18 KB) is left out; the phone still has it.
export async function saveReview(batchId: string, review: { note?: string | null; proposal?: Proposal; extractions?: Extraction[]; decisions?: Decisions; status?: "saved" | "nothing_saved" }): Promise<void> {
  const ids = await uploadRowIds(batchId);
  if (!ids.length) return;
  // The database keeps at most ~20 KB per review (stored size, which runs larger than the text). Keep the most useful part that fits:
  // everything, then without the raw reads (the review reopens from the proposal alone), then only the answers and note.
  const { proposal, extractions, ...rest } = review;
  const tries: Record<string, unknown>[] = [{ ...rest, proposal, extractions }, { ...rest, proposal }, rest]
    .filter((b) => Buffer.byteLength(JSON.stringify(b)) <= 16_000);
  if (!tries.length) tries.push(rest);
  const sb = await supabaseServer();
  for (const id of ids) {
    for (const [i, body] of tries.entries()) {
      const { error } = await sb.rpc("upload_set_review", { p_upload: id, p_review: body });
      if (!error) break;
      if (!/HG_BAD_REVIEW/.test(error.message) || i === tries.length - 1) { console.error("[uploads] upload_set_review:", error.message); break; }
    }
  }
}

// The uploads rows (one per file) of an app upload, for linking what it made.
// The stored files of one upload (a batch, or a single file's own id), in the order added, so they can be read again
// after a read failed or timed out. Row security limits this to the member's own files.
export async function storedFilesOf(id: string): Promise<Result<UploadFile[]>> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return ok([]);
  const sb = await supabaseServer();
  const { data, error } = await sb.from("uploads").select("id,file_path,file_name,mime_type,size_bytes,file_sha256,created_at")
    .or(`batch_id.eq.${id},id.eq.${id}`).neq("status", "undone").order("created_at", { ascending: true });
  if (error) return fail(error, "Uploads");
  type Row = { file_path: string; file_name: string | null; mime_type: string; size_bytes: number; file_sha256: string };
  return ok(((data ?? []) as Row[]).map((r) => ({
    name: r.file_name ?? "File", kind: kindOf(r.mime_type, r.file_name ?? ""), size: Number(r.size_bytes), path: r.file_path,
    type: r.mime_type, sha256: r.file_sha256,
  })));
}

export async function uploadRowIds(batchId: string): Promise<string[]> {
  const sb = await supabaseServer();
  const { data } = await sb.rpc("my_uploads", { p_status: null, p_batch: batchId });
  return ((data ?? []) as MyUpload[]).map((r) => r.id);
}

export async function listUploads(limit = 30): Promise<Result<Pick<UploadRow, "id" | "files" | "status" | "created_at" | "record_id">[]>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("my_uploads", { p_status: null, p_batch: null });
  if (error) return fail(error, "Uploads");
  const groups = new Map<string, MyUpload[]>();
  for (const r of (data ?? []) as MyUpload[]) {
    const k = r.batch_id ?? r.id;
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  // Which batches have a review waiting or were answered "nothing saved" (only a flag of the proposal, not the whole review).
  const batchIds = [...groups.keys()].filter((k) => /^[0-9a-f-]{36}$/i.test(k)).slice(0, 300);
  const reviews = new Map<string, ReviewRow[]>();
  if (batchIds.length) {
    const rev = await sb.from("uploads").select("id,batch_id,note,member_status,has:review->proposal->>version").in("batch_id", batchIds).neq("status", "undone");
    for (const r of (rev.data ?? []) as { id: string; batch_id: string; note: string | null; member_status: string | null; has: string | null }[])
      reviews.set(r.batch_id, [...(reviews.get(r.batch_id) ?? []), { id: r.id, note: r.note, member_status: r.member_status, review: r.has ? { proposal: {} as Proposal } : null }]);
  }
  return ok([...groups.entries()].map(([k, rows]) => batchOf(k, rows, reviews.get(k) ?? [])).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, limit));
}

// The member's own horses, for matching before anything is created.
export async function myRecordsForMatching(): Promise<Result<ExistingRecord[]>> {
  const sb = await supabaseServer();
  const { data, error } = await myHorsesRpc();
  if (error) return fail(error, "Your records");
  return ok(((data ?? []) as { id: string; name: string; registry_ref: string | null }[]).map((h) => ({ id: h.id, kind: "horse" as const, name: h.name, reg_no: h.registry_ref })));
}

const SEXES = new Set(["mare", "stallion", "gelding", "filly", "colt"]);

// Writes what the member said yes to. Called only after the review is answered.
// The horse becomes (or reuses) one of the member's horsegpt.animals rows, and the upload's files are tied to it.
// Ancestors and people from the paper are shown on the review only: the backend has no way yet to keep a
// pedigree horse or a person by name alone (see the report to the backend thread). Sire and dam names go on the horse.
export async function saveConfirmed(batchId: string, _decisions: Decisions, record: HorseRecordData, plan: WritePlan): Promise<Result<{ recordId: string | null }>> {
  if (!plan.saveHorse) return ok({ recordId: null }); // nothing saved; the files stay in Uploads to review later
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return { ok: false, error: "Sign in again to save." };
  const reg = plan.horse.registry_ids[0] ?? null;
  const name = plan.horse.name.trim().slice(0, 120) || record.name.slice(0, 120);
  // The same horse already on the member's list (same registry record, or same name): use it.
  const mine = await sb.from("animals").select("id,name,registry_ref").eq("owner_id", auth.user.id).is("hidden_at", null).limit(1000);
  if (mine.error) return fail(mine.error, "Saving the horse");
  const same = ((mine.data ?? []) as { id: string; name: string; registry_ref: string | null }[])
    .find((h) => (reg && h.registry_ref === reg) || h.name.trim().toUpperCase() === name.toUpperCase());
  let recordId = same?.id ?? null;
  if (!recordId) {
    const foaled = record.facts.find((f) => /^foaled$/i.test(f.label))?.value.match(/\b(19[5-9]\d|20\d\d)\b/)?.[1];
    const sex = record.sex?.toLowerCase().trim() ?? "";
    const { data, error } = await sb.from("animals").insert({
      name, registry_ref: reg, sex: SEXES.has(sex) ? sex : null, foal_year: foaled ? Number(foaled) : null,
      sire: record.pedigree.find((p) => p.path === "S")?.name.slice(0, 120) ?? null, dam: record.pedigree.find((p) => p.path === "D")?.name.slice(0, 120) ?? null,
    }).select("id").single();
    if (error || !data) return fail(error, "Saving the horse");
    recordId = (data as { id: string }).id;
  }
  const { error: e2 } = await sb.from("uploads").update({ animal_id: recordId }).eq("batch_id", batchId).eq("owner_id", auth.user.id);
  if (e2) return fail(e2, "Saving");
  // The ancestors the paper shows (S, D, SS, SD ...) are kept on the horse with the upload as their source.
  if (!same) {
    for (const n of record.pedigree) {
      if ((n.status !== "new" && n.status !== "linked") || !/^[SD]{1,5}$/.test(n.path) || !n.name.trim()) continue;
      const path = [...n.path].map((c) => (c === "S" ? "sire" : "dam")).join(".");
      const { error } = await sb.rpc("animal_ancestor_set", {
        p_animal: recordId, p_path: path, p_registry_id: n.regNo?.slice(0, 80) ?? null, p_name: n.name.slice(0, 120), p_parent_animal: null, p_source: "upload", p_source_ref: `upload:${batchId}`,
      });
      if (error) console.error("[uploads] animal_ancestor_set:", error.message);
    }
  }
  return ok({ recordId });
}

// Is this one of the horses the member can open (horsegpt.animals)? Saved uploads open on the horse page.
export async function isHorse(id: string): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return false;
  const sb = await supabaseServer();
  const { data } = await sb.from("animals").select("id").eq("id", id).maybeSingle();
  return Boolean(data);
}

export type HorseRecordRow = { id: string; name: string; data: HorseRecordData; upload_id: string | null; created_at: string };
// The backend keeps no assembled record page (the horse, its facts and runs live in their own tables), so there is
// nothing to show here: /records/[id] sends the member to the horse page instead.
export async function getHorseRecord(id: string): Promise<Result<HorseRecordRow | null>> {
  void id;
  return ok(null);
}

// Signed links (10 minutes) so the member can open their own original files. Never public links.
export async function signedLinks(paths: string[]): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const sb = await supabaseServer();
  const { data } = await sb.storage.from(BUCKET).createSignedUrls(paths, 600);
  const out: Record<string, string> = {};
  for (const d of Array.isArray(data) ? data : []) if (d.path && d.signedUrl) out[d.path] = d.signedUrl;
  return out;
}
