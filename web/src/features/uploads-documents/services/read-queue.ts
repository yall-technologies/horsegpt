import "server-only";
import { AiBlocked, aiReady, monthlyCap } from "@core/ai";
import { liveNumbers } from "@core/policy/live";
import { plainPath } from "@core/supabase/plain-path";
import { supabaseService } from "@core/supabase/service";
import type { Extraction, FileRead } from "../domain/extract-core";
import { readResult, recordKind } from "../domain/fields-from-read";
import { cogginsLinesFor } from "./coggins-lines-for";
import { BUCKET } from "../domain/uploads-data-shared";
import { kindOf } from "./kind-of";
import { readIfAi } from "./read-if-ai";

type Service = NonNullable<ReturnType<typeof supabaseService>>;
type Job = { job_id: string; upload_id: string; file_path: string; mime_type: string; size_bytes: number };
/** Files read moments ago, by their storage path, so the queue never pays the model twice for the same page. */
export type KnownReads = ReadonlyMap<string, FileRead>;
type Outcome = { read: FileRead; model: string | null; ms: number } | { error: string; retry: boolean; aiDown?: boolean; noAi?: boolean };
type Ask = () => Promise<boolean>;

const WORKER = "app";

async function readJob(sb: Service, job: Job, known: KnownReads, ready: Ask): Promise<Outcome> {
  const fresh = known.get(job.file_path);
  if (fresh) return { read: fresh, model: null, ms: 0 };
  const { data: row, error: rowError } = await sb.from("uploads").select("file_name, file_sha256, extractions:review->extractions").eq("id", job.upload_id).single();
  if (rowError) return { error: rowError.message, retry: true };
  const { file_name, file_sha256, extractions } = row as { file_name: string | null; file_sha256: string; extractions: Extraction[] | null };
  const kept = extractions?.find((e) => e.file.path === job.file_path && e.read.readable);
  if (kept) return { read: kept.read, model: null, ms: 0 };

  const name = file_name ?? "File";
  const kind = kindOf(job.mime_type, name);
  let bytes: Uint8Array | null = null;
  if (kind !== "video") {
    if (!(await ready())) return { error: "no AI is allowed or reachable", retry: true, noAi: true };
    if (!plainPath(job.file_path)) return { error: "file address not allowed", retry: false };
    const { data, error } = await sb.storage.from(BUCKET).download(job.file_path);
    if (error || !data) return { error: `file not downloaded: ${error?.message ?? "empty"}`, retry: !/not found/i.test(error?.message ?? "") };
    bytes = new Uint8Array(await data.arrayBuffer());
  }
  const r = await readIfAi({ name, kind, size: Number(job.size_bytes), path: job.file_path, type: job.mime_type, sha256: file_sha256 }, bytes);
  return r.read ? { read: r.read, model: r.model, ms: r.ms } : { error: r.error ?? "not read", retry: true, aiDown: r.aiDown, noAi: r.noAi };
}

type Finished = "read" | "failed" | "ai_down" | "waiting";

async function finishJob(sb: Service, job: Job, known: KnownReads, ready: Ask): Promise<Finished> {
  const out = await readJob(sb, job, known, ready).catch((e: Error): Outcome => ({ error: e.message, retry: true }));
  const noAi = "error" in out && out.noAi === true;
  const aiDown = "error" in out && out.aiDown === true;
  const own = "read" in out && out.read.readable && recordKind(out.read) === "coggins" ? await cogginsLinesFor(sb, job.file_path, job.mime_type) : [];
  const { error } = "read" in out
    ? await sb.rpc("extraction_complete", { p_job: job.job_id, p_result: readResult(out.read, out.model, out.ms, own ?? []) })
    : noAi ? await sb.rpc("extraction_wait", { p_job: job.job_id })
    : aiDown ? await sb.rpc("extraction_put_back", { p_job: job.job_id })
    : await sb.rpc("extraction_fail", { p_job: job.job_id, p_error: out.error, p_retry: out.retry });
  if (error) console.error("[uploads] reading queue:", error.message);
  if (noAi) return "waiting";
  if (aiDown) return "ai_down";
  return "read" in out && !error ? "read" : "failed";
}

/**
 * Works through the files waiting in horsegpt.extraction_jobs, one at a time, up to the Admin number per run.
 * When the AI itself is down the file goes back in line with all its tries left, and the run stops.
 * When Admin allows no AI, or none can be reached, files wait the same way for as long as it takes; a file that needs no AI is still filed.
 * The database hands each file to one reader only, retries failures, and frees a file whose reader died.
 */
export async function drainReadQueue(known: KnownReads = new Map(), stopAt = Infinity): Promise<{ read: number; failed: number; waiting: number; aiDown?: true }> {
  const done = { read: 0, failed: 0, waiting: 0 };
  const sb = supabaseService();
  if (!sb) return done;
  if ((await monthlyCap()).paused) throw new AiBlocked("AI is paused until the monthly cap resets.");
  const { upload_reader_batch: batch } = await liveNumbers(["upload_reader_batch"]);
  // Asked before a file is taken, so a setting that is missing stops the run and no file loses a try.
  let open = await aiReady("vision", "papers");
  const ready = async () => open;
  for (let i = 0; i < batch && Date.now() < stopAt; i++) {
    const { data, error } = await sb.rpc("extraction_claim_next", { p_worker: WORKER });
    if (error) { console.error("[uploads] reading queue claim:", error.message); break; }
    const job = (data as Job[] | null)?.[0];
    if (!job) break;
    const how = await finishJob(sb, job, known, ready);
    if (how === "waiting") open = false; // nobody answered: the rest of this run asks no more
    if (how === "ai_down") return { ...done, aiDown: true };
    done[how]++;
  }
  return done;
}
