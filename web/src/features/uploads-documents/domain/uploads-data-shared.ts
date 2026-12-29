import "server-only";
import type { Decisions, Extraction, FileInfo, Proposal } from "./extract-core.ts";
import { kindOf } from "../services/kind-of.ts";
import { MS_PER_MINUTE } from "../../../core/config/units.ts";

const STALE_MINUTES = 30;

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
export type { Result } from "../../../core/data/result.ts";
import type { Result } from "../../../core/data/result.ts";


export const BUCKET = "records";

export const ok = <T>(data: T): Result<T> => ({ ok: true, data });

export function fail<T>(e: { message?: string; code?: string } | null | undefined, what: string): Result<T> {
  const msg = e?.message ?? "";
  const missing = e?.code === "PGRST205" || e?.code === "PGRST202" || e?.code === "42P01" || /does not exist|could not find the function|schema cache/i.test(msg);
  return { ok: false, missing, error: missing ? `${what} isn't switched on yet.` : `${what} couldn't be reached. Try again in a minute.` };
}


export type UploadFile = FileInfo & { type: string; sha256: string };

export type FileAs = "coggins" | "event_flyer";
export type UploadRow = {
  id: string; files: UploadFile[]; note: string | null; status: "reading" | "waiting" | "needs_review" | "saved" | "failed" | "cancelled";
  proposal: Proposal | null; extractions: Extraction[] | null; decisions: Decisions | null; record_id: string | null; created_at: string; lines_waiting?: boolean;
  /** Set while the reader still has to file it by itself (a Coggins or a flyer), and why it sent the paper back. */
  file_as?: FileAs | null; retake_tip?: string | null;
  /** Every try to read it is used up, so the member may have it tried once more. */
  tries_over?: boolean;
};


// A file still "queued" after 30 minutes is waiting for an AI: it is saved, its tries are left and the timed job reads it, so it says
// "Waiting to be read". One that has been "reading" that long never finished: "Couldn't read".
const STALE_MS = STALE_MINUTES * MS_PER_MINUTE;

const stale = (rows: { created_at: string }[]) => rows.every((r) => Date.now() - Date.parse(r.created_at) > STALE_MS);


export type MyUpload = { id: string; file_name: string | null; mime_type: string; kind: string; status: string; animal_id: string | null; created_at: string; batch_id: string | null };


// One app upload (a batch of files) from its rows. Saved = the app tied the files to a horse (animal_id).
export type ReviewRow = { id: string; note: string | null; review: { proposal?: Proposal; extractions?: Extraction[]; decisions?: Decisions } | null; member_status: string | null; file_as?: FileAs | null; retake_tip?: string | null };

export function batchOf(id: string, rows: MyUpload[], reviews: ReviewRow[] = []): UploadRow {
  const st = rows.map((r) => r.status);
  const animal = rows.find((r) => r.animal_id)?.animal_id ?? null;
  const mine = reviews.find((r) => r.review?.proposal) ?? null;
  const nothing = reviews.length > 0 && reviews.every((r) => r.member_status === "nothing_saved");
  // A review the app already built (chat files waiting on the member's answers) means "Needs your review", not "Reading",
  // even while the backend's own reader still has the files queued.
  // A paper the reader still has to file isn't saved yet, though it is already in a horse's files.
  const toFile = reviews.find((r) => r.file_as) ?? null;
  // One being read is really being read: its reader is stopped after a while, and then it says failed.
  const status: UploadRow["status"] = nothing ? "cancelled" : (animal && !toFile) || st.every((s) => s === "saved") ? "saved"
    : mine || st.includes("needs_review") ? "needs_review"
    : (toFile && st.includes("reading")) || st.some((s) => s === "queued" || s === "reading") && !stale(rows) ? "reading"
    : st.includes("queued") ? "waiting"
    : st.every((s) => s === "undone") ? "cancelled" : "failed";
  return {
    id, note: reviews.find((r) => r.note)?.note ?? null, status, proposal: mine?.review?.proposal ?? null, extractions: mine?.review?.extractions ?? null,
    decisions: mine?.review?.decisions ?? null, record_id: animal, file_as: toFile?.file_as ?? null, retake_tip: toFile?.retake_tip ?? null, tries_over: st.includes("failed"),
    created_at: rows.map((r) => r.created_at).sort()[0] ?? "",
    files: rows.map((r) => ({ name: r.file_name ?? "File", kind: kindOf(r.mime_type, r.file_name ?? ""), size: 0, path: null, type: r.mime_type, sha256: "" })),
  };
}
