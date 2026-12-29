import "server-only";
import { randomUUID } from "node:crypto";
import { todayIn } from "@/lib/care-dates";
import type { FileAs } from "../domain/uploads-data-shared";
import { plainModel } from "../domain/fields-from-read";
import { cogginsFiling, flyerFiling, NOT_READ, SENT_BACK_TITLE, type SentBack } from "../domain/paper-filing";
import { jobFile, NO_AI, type Job, type NotDone, type Service } from "./job-file";
import { readCoggins } from "./read-coggins";
import { readFlyer } from "./read-flyer";

type Marked = { file_as: FileAs | null; file_tz: string | null; owner_id: string; file_name: string | null; horse: { name: string; barn_name: string | null } | null };
type Filed = { filed: true } | NotDone;
type Read = { model: string | null; ms: number; fields: [] };

const SCANNED = "This PDF is a scanned picture that can't be read. Take a photo of the paper instead.";
/** What the database refuses for a reason trying again won't change, in the member's words. */
const REFUSED: readonly [RegExp, string][] = [
  [/HG_RATE_LIMIT/, "You've added all the events you can today. Add the flyer again tomorrow."],
  [/HG_NOT_ALLOWED/, "You can't add records to this horse anymore."],
];

/** Nothing is filed from this paper: the member is told why, and the job ends. After the last try it is already ended. */
export async function sendBack(sb: Service, job: Job, as: FileAs, why = NOT_READ, read: Read = { model: null, ms: 0, fields: [] }): Promise<Filed> {
  const { error } = await sb.rpc("paper_send_back", { p_job: job.job_id, p_why: why, p_read: read, p_title: SENT_BACK_TITLE[as] });
  return error ? { error: error.message, retry: true } : { filed: true };
}

async function afterFiling(sb: Service, job: Job, as: FileAs, error: { message: string } | null, read: Read): Promise<Filed> {
  if (!error) return { filed: true };
  const why = REFUSED.find(([re]) => re.test(error.message))?.[1];
  return why ? sendBack(sb, job, as, why, read) : { error: error.message, retry: true };
}

async function fileCoggins(sb: Service, job: Job, up: Marked, bytes: Uint8Array): Promise<Filed> {
  const t0 = Date.now();
  const r = await readCoggins({ name: up.file_name ?? "", type: job.mime_type }, bytes, up.owner_id);
  if (!r.read) return r.why === "no_words" ? sendBack(sb, job, "coggins", SCANNED) : { error: r.error, retry: true, noAi: r.why === "no_ai", aiDown: r.why === "ai_down" };
  const read: Read = { model: plainModel(r.model), ms: Date.now() - t0, fields: [] };
  const names = [up.horse?.barn_name, up.horse?.name].filter((n): n is string => Boolean(n?.trim()));
  const f: ReturnType<typeof cogginsFiling> = cogginsFiling(r.read, names, todayIn(up.file_tz ?? "UTC"));
  if (isBack(f)) return sendBack(sb, job, "coggins", f.back, read);
  const { error } = await sb.rpc("paper_file_coggins", { p_job: job.job_id, p_tested: f.testedOn, p_good_until: f.goodUntil, p_details: f.details, p_read: read, p_title: f.title, p_body: f.body });
  return afterFiling(sb, job, "coggins", error, read);
}

async function fileFlyer(sb: Service, job: Job, up: Marked, bytes: Uint8Array): Promise<Filed> {
  const t0 = Date.now();
  const r = await readFlyer({ name: up.file_name ?? "flyer", type: job.mime_type }, bytes, up.owner_id);
  if (!r.read) return { error: r.error ?? "not read", retry: true, noAi: r.noAi, aiDown: r.aiDown };
  const read: Read = { model: plainModel(r.model ?? null), ms: Date.now() - t0, fields: [] };
  const f = flyerFiling(r.read, randomUUID());
  if (isBack(f)) return sendBack(sb, job, "event_flyer", f.back, read);
  // Photos also go in the photos bucket, where members can see them once the event is published; PDFs stay private.
  if (job.mime_type.startsWith("image/")) {
    const { error } = await sb.storage.from("photos").upload(job.file_path, bytes, { contentType: job.mime_type, upsert: true });
    if (error) return { error: `flyer photo not kept: ${error.message}`, retry: true };
  }
  const { error } = await sb.rpc("paper_file_event", { p_job: job.job_id, p_event: f.event, p_classes: f.classes, p_extras: f.extras, p_read: read, p_title: f.title, p_body: f.body });
  return afterFiling(sb, job, "event_flyer", error, read);
}

const isBack = (f: object): f is SentBack => "back" in f;

/** A Coggins or a flyer handed over while no AI could read it: reads it and files it. Null for any other file, which the general reader takes. */
export async function fileWaitingPaper(sb: Service, job: Job, ready: () => Promise<boolean>): Promise<{ as: FileAs; out: Filed } | null> {
  const { data, error } = await sb.from("uploads").select("file_as, file_tz, owner_id, file_name, horse:animals!uploads_animal_id_fkey(name, barn_name)").eq("id", job.upload_id).single();
  if (error) throw new Error(error.message);
  const up = data as unknown as Marked;
  const as = up.file_as;
  if (!as) return null;
  if (!(await ready())) return { as, out: NO_AI };
  const bytes = await jobFile(sb, job);
  if (!(bytes instanceof Uint8Array)) return { as, out: bytes };
  return { as, out: await (as === "coggins" ? fileCoggins : fileFlyer)(sb, job, up, bytes).catch((e: Error) => ({ error: e.message, retry: true })) };
}
