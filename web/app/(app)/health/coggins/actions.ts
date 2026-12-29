"use server";
import { revalidatePath } from "next/cache";
import { AI_NOT_NOW, noAiNow, readStructured } from "@core/ai";
import { aiReaderStop } from "@core/policy/ai-reader-gate";
import { giveBack } from "@core/policy/give-back";
import { addCareRecord, callName, listHorses } from "@/lib/data/care";
import { db } from "@core/data/db";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { CALL_VET, checkCoggins, formFromReading, NO_DATE, WONT_OPEN, type CogginsForm } from "@features/uploads-documents";
import { addHorseFiles, type HorseFileIn } from "@/app/(app)/horses/actions";
import { cogginsContent, cogginsRequest, keepAsOther, keepCogginsToFile } from "@features/uploads-documents/server";

// Coggins scan: (1) the phone puts the photo or PDF in the member's own folder of the private "records" bucket,
// (2) readCogginsAction files it on the horse (Files, kind Coggins) and asks the AI to read the key fields,
// (3) the member checks them and saveCogginsAction saves one Coggins care record with the good-until date as its
// next due date, so it shows in Due soon, on the calendar and in Reminders before it runs out. When no AI can read it now, the paper waits in
// line instead and is filed once it is read. One that won't open, or shows no date, asks for a new photo. The member never has to type.

/** form: read, for the member to check. waiting: kept and in line, nothing to do now. ok false: a new photo is needed, or it didn't work. */
export type ReadResult = { ok: true; form: CogginsForm; message: string; filePath: string } | { ok: true; waiting: true; message: string } | { ok: false; message: string; newPhoto?: true };
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const MAX_READ_BYTES = 12_000_000;
const KEPT = "The paper is saved. We'll read it and file the Coggins for you, so there's nothing to type. You'll get a notice when it's done.";
const NOT_ONE = "This doesn't look like a Coggins test, so no Coggins was saved. The paper is in the horse's files.";
const newPhoto = (why: string): ReadResult => ({ ok: false, newPhoto: true, message: `The paper is saved to the horse's files. ${why}` });

export async function readCogginsAction(animalId: string, file: HorseFileIn): Promise<ReadResult> {
  if (!isUuid(animalId)) return { ok: false, message: "Pick a horse." };
  const { sb, userId } = await db();
  if (!userId) return { ok: false, message: "Sign in again." };
  if (!file.path.startsWith(`${userId}/horse-files/`)) return { ok: false, message: "That file didn't upload. Try again." };
  const kept = await addHorseFiles(animalId, "coggins", "Coggins", [file]);
  if (kept.error) return { ok: false, message: kept.error };
  // A file added before (same bytes) is kept once: read the kept copy, not the new one that was just removed.
  const path = kept.paths?.[0] ?? file.path;
  return readFile(sb, userId, path, file);
}

/** Nobody can read it now: it keeps its place in line, and the reader files it later (services/file-waiting-paper.ts). */
async function readLater(userId: string, path: string, why: string): Promise<ReadResult> {
  return (await keepCogginsToFile(userId, path)) ? { ok: true, waiting: true, message: `${why} ${KEPT}` }
    : { ok: false, message: `${why} The paper is saved to the horse's files, but it isn't in line to be read. Scan it again in a minute.` };
}

async function readFile(sb: Awaited<ReturnType<typeof db>>["sb"], userId: string, path: string, file: HorseFileIn): Promise<ReadResult> {
  const { data, error } = await sb.storage.from("records").download(path);
  if (error || !data) {
    console.error("[coggins] download failed:", path.split("/").slice(1).join("/"), (error as Error | null)?.message?.slice(0, 200) ?? "no data");
    return newPhoto(WONT_OPEN);
  }
  if (data.size > MAX_READ_BYTES) return newPhoto("The file is too big to read. Take a photo of the paper and add that instead.");
  // Opened before a use is counted, so a file that won't open costs the member nothing.
  const opened = await cogginsContent(file, new Uint8Array(await data.arrayBuffer()));
  if (!opened) return newPhoto(WONT_OPEN);
  const stop = await aiReaderStop("papers");
  if (stop) return readLater(userId, path, stop);
  let read;
  try {
    read = (await readStructured(await cogginsRequest(opened, userId))).output;
  } catch (e) {
    console.error("[coggins] read failed:", (e as Error).message.slice(0, 300));
    if (noAiNow(e)) await giveBack(userId, "reader");
    return readLater(userId, path, noAiNow(e) ? AI_NOT_NOW : "The AI is busy right now.");
  }
  if (!read.is_coggins) return { ok: true, waiting: true, message: (await keepAsOther(userId, path)) ? `${NOT_ONE} We'll read it as what it is, and you can check that in Uploads.` : NOT_ONE };
  const form = formFromReading(read);
  if (!form.testDate) return newPhoto(form.result === "positive" ? `It reads POSITIVE. ${CALL_VET} ${NO_DATE}` : NO_DATE);
  const said = read.result.trim();
  return { ok: true, form, filePath: path, message: !form.result && said ? `The paper's result reads "${said}". That isn't a plain negative or positive, so look at the paper before you save.`
    : "Check what the AI read, fix anything wrong, then tap Save." };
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
