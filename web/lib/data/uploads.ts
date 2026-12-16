import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { supabaseServer } from "@/lib/supabase/server";
import type { Decisions, ExistingRecord, Extraction, FileInfo, HorseRecordData, Proposal, WritePlan } from "@/lib/extract/core";

// Every read and write for smart uploads and the records they make. Each function returns a plain
// result: { ok: true, data } or { ok: false, error, missing } so screens can show an empty or error state
// instead of crashing. `missing` is true when the table or storage bucket doesn't exist yet.
//
// Assumed backend (schema horsegpt, row security: owner only):
//   storage bucket  records (private)            path  <user id>/<upload id>/<n>-<file name>
//   uploads         id uuid, owner_id uuid default auth.uid(), files jsonb, note text, status text
//                   ('reading'|'needs_review'|'saved'|'failed'|'cancelled'), proposal jsonb, extractions jsonb,
//                   decisions jsonb, record_id uuid, created_at, saved_at
//   extraction_jobs id, upload_id, file_name, model, status ('done'|'failed'), ms int, error text, created_at
//   records         id uuid, owner_id, kind ('horse'|'person'), name, reg_no, registry_ids text[], role text,
//                   data jsonb, upload_id, created_at, updated_at
export type Result<T> = { ok: true; data: T } | { ok: false; error: string; missing?: boolean };

export const BUCKET = "records";
const ok = <T>(data: T): Result<T> => ({ ok: true, data });
function fail<T>(e: { message?: string; code?: string } | null | undefined, what: string): Result<T> {
  const msg = e?.message ?? "";
  const missing = e?.code === "PGRST205" || e?.code === "42P01" || /does not exist|not found|schema cache/i.test(msg);
  return { ok: false, missing, error: missing ? `${what} isn't switched on yet.` : `${what} couldn't be reached. Try again in a minute.` };
}

export type UploadFile = FileInfo & { type: string; sha256: string };
export type UploadRow = {
  id: string; files: UploadFile[]; note: string | null; status: "reading" | "needs_review" | "saved" | "failed" | "cancelled";
  proposal: Proposal | null; extractions: Extraction[] | null; decisions: Decisions | null; record_id: string | null; created_at: string;
};

const safeName = (n: string) => n.replace(/[^\w.-]+/g, "_").slice(-80) || "file";

// Stores one file in the member's private folder. Fails plainly when the bucket isn't there yet.
export async function storeFile(userId: string, uploadId: string, n: number, file: File): Promise<Result<UploadFile>> {
  const sb = await supabaseServer();
  const bytes = new Uint8Array(await file.arrayBuffer());
  const path = `${userId}/${uploadId}/${n}-${safeName(file.name)}`;
  const { error } = await sb.storage.from(BUCKET).upload(path, bytes, { contentType: file.type || "application/octet-stream", upsert: false });
  if (error) {
    const missing = /bucket not found|not found/i.test(error.message);
    return { ok: false, missing, error: missing ? "File storage isn't switched on yet, so nothing was uploaded." : "The file didn't upload. Check your signal and try again." };
  }
  return ok({ name: file.name, kind: kindOf(file.type, file.name), size: file.size, path, type: file.type, sha256: createHash("sha256").update(bytes).digest("hex") });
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

export async function createUpload(id: string, files: UploadFile[], note: string | null): Promise<Result<string>> {
  const sb = await supabaseServer();
  const { error } = await sb.from("uploads").insert({ id, files, note, status: "reading" });
  return error ? fail(error, "Saving uploads") : ok(id);
}

// Same file added before? Returns the earlier upload so the member is told instead of getting duplicates.
export async function findSameFile(sha256: string): Promise<Result<{ id: string; created_at: string } | null>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.from("uploads").select("id,created_at,files").contains("files", JSON.stringify([{ sha256 }])).neq("status", "cancelled").limit(1);
  if (error) return fail(error, "Uploads");
  const row = (data ?? [])[0] as { id: string; created_at: string } | undefined;
  return ok(row ? { id: row.id, created_at: row.created_at } : null);
}

export async function logExtraction(uploadId: string, fileName: string, model: string | null, ms: number, error: string | null) {
  const sb = await supabaseServer();
  await sb.from("extraction_jobs").insert({ upload_id: uploadId, file_name: fileName, model, status: error ? "failed" : "done", ms, error: error?.slice(0, 500) ?? null });
}

export async function saveProposal(uploadId: string, proposal: Proposal, extractions: Extraction[]): Promise<Result<null>> {
  const sb = await supabaseServer();
  const { error } = await sb.from("uploads").update({ proposal, extractions, status: "needs_review" }).eq("id", uploadId);
  return error ? fail(error, "Saving the review") : ok(null);
}

export async function markFailed(uploadId: string) {
  const sb = await supabaseServer();
  await sb.from("uploads").update({ status: "failed" }).eq("id", uploadId);
}

export async function getUpload(id: string): Promise<Result<UploadRow | null>> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return ok(null);
  const sb = await supabaseServer();
  const { data, error } = await sb.from("uploads").select("id,files,note,status,proposal,extractions,decisions,record_id,created_at").eq("id", id).maybeSingle();
  return error ? fail(error, "Uploads") : ok((data as UploadRow | null) ?? null);
}

export async function listUploads(limit = 30): Promise<Result<Pick<UploadRow, "id" | "files" | "status" | "created_at" | "record_id">[]>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.from("uploads").select("id,files,status,created_at,record_id").order("created_at", { ascending: false }).limit(limit);
  return error ? fail(error, "Uploads") : ok((data ?? []) as Pick<UploadRow, "id" | "files" | "status" | "created_at" | "record_id">[]);
}

// The member's own horse and person records, for matching before anything is created.
export async function myRecordsForMatching(): Promise<Result<ExistingRecord[]>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.from("records").select("id,kind,name,reg_no").limit(500);
  if (error) return fail(error, "Your records");
  return ok((data ?? []) as ExistingRecord[]);
}

// Writes what the member said yes to, as typed rows. Called only after the review is answered.
export async function saveConfirmed(uploadId: string, decisions: Decisions, record: HorseRecordData, plan: WritePlan): Promise<Result<{ recordId: string | null }>> {
  const sb = await supabaseServer();
  if (!plan.saveHorse) {
    const { error } = await sb.from("uploads").update({ decisions, status: "cancelled" }).eq("id", uploadId);
    return error ? fail(error, "Saving") : ok({ recordId: null });
  }
  const { data: horse, error } = await sb.from("records")
    .insert({ kind: "horse", name: plan.horse.name, reg_no: plan.horse.reg_no, registry_ids: plan.horse.registry_ids, role: "subject", data: record, upload_id: uploadId })
    .select("id").single();
  if (error || !horse) return fail(error, "Saving the horse");
  const recordId = (horse as { id: string }).id;
  const rows = [
    ...plan.createHorses.map((h) => ({ kind: "horse", name: h.name, reg_no: h.reg_no, role: h.role, registry_ids: [], data: { createdFrom: recordId }, upload_id: uploadId })),
    ...plan.linkHorses.map((h) => ({ kind: "horse", name: h.name, reg_no: null, role: h.role, registry_ids: h.registry_ids, data: { linkedFrom: recordId }, upload_id: uploadId })),
    ...plan.people.filter((p) => p.link).map((p) => ({ kind: "person", name: p.name, reg_no: null, role: p.roles.join(", "), registry_ids: [], data: { linkedFrom: recordId }, upload_id: uploadId })),
  ];
  if (rows.length) {
    const { error: e2 } = await sb.from("records").insert(rows);
    if (e2) return fail(e2, "Saving linked pages");
  }
  const { error: e3 } = await sb.from("uploads").update({ decisions, status: "saved", record_id: recordId, saved_at: new Date().toISOString() }).eq("id", uploadId);
  if (e3) return fail(e3, "Saving");
  return ok({ recordId });
}

export type HorseRecordRow = { id: string; name: string; data: HorseRecordData; upload_id: string | null; created_at: string };
export async function getHorseRecord(id: string): Promise<Result<HorseRecordRow | null>> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return ok(null);
  const sb = await supabaseServer();
  const { data, error } = await sb.from("records").select("id,name,data,upload_id,created_at").eq("id", id).eq("kind", "horse").maybeSingle();
  return error ? fail(error, "Horse records") : ok((data as HorseRecordRow | null) ?? null);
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
