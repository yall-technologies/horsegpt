"use server";
import { revalidatePath } from "next/cache";
import { AI_NOT_NOW } from "@core/ai";
import { aiReaderStop } from "@core/policy/ai-reader-gate";
import { giveBack } from "@core/policy/give-back";
import { addCareRecord, callName, listHorses } from "@/lib/data/care";
import { db } from "@core/data/db";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { checkCoggins, formFromReading, type CogginsForm } from "@features/uploads-documents";
import { addHorseFiles, type HorseFileIn } from "@/app/(app)/horses/actions";
import { keepCogginsToFile, readCoggins } from "@features/uploads-documents/server";

// Coggins scan: (1) the phone puts the photo or PDF in the member's own folder of the private "records" bucket,
// (2) readCogginsAction files it on the horse (Files, kind Coggins) and asks the AI to read the key fields,
// (3) the member checks them and saveCogginsAction saves one Coggins care record with the good-until date as its
// next due date, so it shows in Due soon, on the calendar and in Reminders before it runs out. When no AI can read it now, the paper waits in
// line instead and is filed once it is read; the member types nothing.

export type ReadResult = { ok: true; form: CogginsForm; read: boolean; message: string; filePath?: string } | { ok: true; waiting: true; message: string } | { ok: false; message: string };
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const MAX_READ_BYTES = 12_000_000;
const KEPT = "The paper is saved. We'll read it and file the Coggins for you, so there's nothing to type. You'll get a notice when it's done.";

export async function readCogginsAction(animalId: string, file: HorseFileIn): Promise<ReadResult> {
  if (!isUuid(animalId)) return { ok: false, message: "Pick a horse." };
  const { sb, userId } = await db();
  if (!userId) return { ok: false, message: "Sign in again." };
  if (!file.path.startsWith(`${userId}/horse-files/`)) return { ok: false, message: "That file didn't upload. Try again." };
  const kept = await addHorseFiles(animalId, "coggins", "Coggins", [file]);
  if (kept.error) return { ok: false, message: kept.error };
  // A file added before (same bytes) is kept once: read the kept copy, not the new one that was just removed.
  const path = kept.paths?.[0] ?? file.path;
  const res = await readFile(sb, userId, path, file);
  return "form" in res ? { ...res, filePath: path } : res;
}

/** Nobody can read it now: it keeps its place in line, and the reader files it later (services/file-waiting-paper.ts). */
async function readLater(userId: string, path: string, why: string): Promise<ReadResult> {
  return (await keepCogginsToFile(userId, path)) ? { ok: true, waiting: true, message: `${why} ${KEPT}` }
    : { ok: false, message: `${why} The paper is saved to the horse's files, but it isn't in line to be read. Scan it again in a minute.` };
}

async function readFile(sb: Awaited<ReturnType<typeof db>>["sb"], userId: string, path: string, file: HorseFileIn): Promise<ReadResult> {
  const blank = formFromReading(null);
  const { data, error } = await sb.storage.from("records").download(path);
  if (error || !data) {
    console.error("[coggins] download failed:", path.split("/").slice(1).join("/"), (error as Error | null)?.message?.slice(0, 200) ?? "no data");
    return { ok: true, form: blank, read: false, message: "Saved to the horse's files. The AI couldn't open it: type the dates below." };
  }
  if (data.size > MAX_READ_BYTES) return { ok: true, form: blank, read: false, message: "Saved to the horse's files. It's too big for the AI to read: type the dates below." };
  const stop = await aiReaderStop("papers");
  if (stop) return readLater(userId, path, stop);
  const r = await readCoggins(file, new Uint8Array(await data.arrayBuffer()), userId);
  if (!r.read) {
    if (r.why === "no_ai" || r.why === "no_words") await giveBack(userId, "reader");
    if (r.why === "no_words") return { ok: true, form: blank, read: false, message: "Saved to the horse's files. This PDF is a scanned picture the AI can't read: type the dates below, or take a photo of the paper instead." };
    console.error("[coggins] read failed:", r.error.slice(0, 300));
    return readLater(userId, path, r.why === "no_ai" ? AI_NOT_NOW : "The AI is busy right now.");
  }
  if (r.read.is_coggins === false) return { ok: true, form: blank, read: false, message: "This doesn't look like a Coggins test. It's saved to the horse's files: type the dates if it is one." };
  const form = formFromReading(r.read);
  if (form.testDate && !form.result && r.read.result.trim()) return { ok: true, form, read: true, message: `The paper's result reads "${r.read.result.trim()}". That isn't a plain negative or positive, so look at the paper before you save.` };
  return { ok: true, form, read: true, message: form.testDate ? "Check what the AI read, fix anything wrong, then tap Save." : "The AI couldn't find the test date: type it below." };
}

export type SaveResult = { ok: boolean; message: string } | null;
export async function saveCogginsAction(_: SaveResult, f: FormData): Promise<SaveResult> {
  const v = (k: string, max = 160) => String(f.get(k) ?? "").trim().slice(0, max);
  const animalId = v("horse", 40);
  if (!isUuid(animalId)) return { ok: false, message: "Pick a horse." };
  const today = todayIn(await getTz());
  const c = checkCoggins({ testDate: v("testDate", 20), expiresOn: v("expiresOn", 20), result: v("result", 20) }, today);
  if (!c.ok) return c;
  const horses = await listHorses();
  const h = horses.rows.find((x) => x.id === animalId);
  if (!h) return { ok: false, message: "That horse isn't on your list." };
  const details: Record<string, unknown> = { from: "coggins_scan", expires_on: c.expiresOn };
  if (c.result) details.result = c.result;
  for (const [k, key] of [["lab", "lab"], ["accessionNo", "accession_no"], ["vetName", "givenBy"]] as const) if (v(k)) details[key] = v(k);
  if (v("filePath", 300)) details.file_path = v("filePath", 300);
  const saved = await addCareRecord({ animalId, area: "travel", kind: "coggins", title: "Coggins test", date: c.testDate, details, nextDueOn: c.expiresOn });
  if (!saved.ok) return { ok: false, message: saved.error };
  // care_record_add sets next_due_on; keep expires_on in step so trips and the show gate read the same date.
  const { sb } = await db();
  await sb.from("care_records").update({ expires_on: c.expiresOn }).eq("id", saved.id);
  for (const p of ["/health/shots", "/health/coggins", "/reminders", "/calendar", "/today", `/horses/${animalId}`]) revalidatePath(p);
  const warn = c.result === "positive" ? " It reads POSITIVE: call your vet now; a positive horse can't travel or show." : "";
  return { ok: true, message: `Saved: ${callName(h)}'s Coggins, tested ${c.testDate}, good until ${c.expiresOn}. A reminder is on the calendar.${warn}` };
}
