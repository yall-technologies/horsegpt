"use server";
import { revalidatePath } from "next/cache";
import { AI_NOT_NOW, noAiNow, readStructured } from "@core/ai";
import { livePrompt } from "@core/ai/prompts";
import { aiReaderStop } from "@core/policy/ai-reader-gate";
import { giveBack } from "@core/policy/give-back";
import { addCareRecord, callName, listHorses } from "@/lib/data/care";
import { latestPapers } from "@/lib/data/travel";
import { positiveSaved } from "@/lib/coggins-saved";
import { db } from "@core/data/db";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { checkCoggins, COGGINS_TASK, CogginsReading, formFromReading, type CogginsForm } from "@features/uploads-documents";
import { addHorseFiles, type HorseFileIn } from "@/app/(app)/horses/actions";
import { hasWords } from "@features/uploads-documents/server";
import { pdfWords } from "@features/uploads-documents/server";

// Coggins scan: (1) the phone puts the photo or PDF in the member's own folder of the private "records" bucket,
// (2) readCogginsAction files it on the horse (Files, kind Coggins) and asks the AI to read the key fields,
// (3) the member checks them and saveCogginsAction saves one Coggins care record with the good-until date as its
// next due date, so it shows in Due soon, on the calendar and in Reminders before it runs out.

export type ReadResult = { ok: true; form: CogginsForm; read: boolean; message: string; filePath?: string } | { ok: false; message: string };
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const MAX_READ_BYTES = 12_000_000;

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
  return { ...res, ...(res.ok ? { filePath: path } : {}) } as ReadResult;
}

async function readFile(sb: Awaited<ReturnType<typeof db>>["sb"], userId: string, path: string, file: HorseFileIn): Promise<ReadResult> {
  const blank = formFromReading(null);
  const { data, error } = await sb.storage.from("records").download(path);
  if (error || !data) {
    console.error("[coggins] download failed:", path.split("/").slice(1).join("/"), (error as Error | null)?.message?.slice(0, 200) ?? "no data");
    return { ok: true, form: blank, read: false, message: "Saved to the horse's files. The AI couldn't open it: type the dates below." };
  }
  if (data.size > MAX_READ_BYTES) return { ok: true, form: blank, read: false, message: "Saved to the horse's files. It's too big for the AI to read: type the dates below." };
  const bytes = new Uint8Array(await data.arrayBuffer());
  // PDFs go to the AI as their printed text: our vision models take photos but refuse PDF files.
  const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
  let content: Parameters<typeof readStructured>[0]["messages"][number]["content"];
  if (isPdf) {
    const { text } = await pdfWords(bytes, { maxPages: 4, maxChars: 20_000, enough: 120 });
    if (!hasWords(text)) return { ok: true, form: blank, read: false, message: "Saved to the horse's files. This PDF is a scanned picture the AI can't read: type the dates below, or take a photo of the paper instead." };
    content = [{ type: "text", text: `Read this Coggins test. This is the printed text of the PDF:\n\n${text}` }];
  } else {
    content = [{ type: "text", text: "Read this Coggins test." }, { type: "file", data: bytes, mediaType: "image/jpeg" }];
  }
  const stop = await aiReaderStop("papers");
  if (stop) return { ok: true, form: blank, read: false, message: `Saved to the horse's files. ${stop} Type the dates below.` };
  try {
    const { output } = await readStructured({
      job: "papers", system: await livePrompt("uploads.coggins", { task: COGGINS_TASK }), schema: CogginsReading, usage: { userId },
      messages: [{ role: "user", content } as Parameters<typeof readStructured>[0]["messages"][number]],
    });
    if (output.is_coggins === false) return { ok: true, form: blank, read: false, message: "This doesn't look like a Coggins test. It's saved to the horse's files: type the dates if it is one." };
    const form = formFromReading(output);
    if (form.testDate && !form.result && output.result.trim()) return { ok: true, form, read: true, message: `The paper's result reads "${output.result.trim()}". That isn't a plain negative or positive, so look at the paper before you save.` };
    return { ok: true, form, read: true, message: form.testDate ? "Check what the AI read, fix anything wrong, then tap Save." : "The AI couldn't find the test date: type it below." };
  } catch (e) {
    console.error("[coggins] read failed:", (e as Error).message.slice(0, 300));
    if (noAiNow(e)) await giveBack(userId, "reader");
    return { ok: true, form: blank, read: false, message: noAiNow(e) ? `Saved to the horse's files. ${AI_NOT_NOW} Type the dates below.` : "Saved to the horse's files. The AI is busy right now: type the dates below." };
  }
}

/** warn: it is saved, but it doesn't make the horse ready, so it is never shown as good news. */
export type SaveResult = { ok: boolean; message: string; warn?: true; lines?: string[] } | null;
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
  const positive = c.result === "positive"; // it counts until no day and books no next test: the vet and the state take over
  const saved = await addCareRecord({ animalId, area: "travel", kind: "coggins", title: "Coggins test", date: c.testDate, details, nextDueOn: positive ? null : c.expiresOn });
  if (!saved.ok) return { ok: false, message: saved.error };
  // care_record_add sets next_due_on; keep expires_on in step so trips and the show gate read the same date.
  const { sb } = await db();
  if (!positive) await sb.from("care_records").update({ expires_on: c.expiresOn }).eq("id", saved.id);
  for (const p of ["/health/shots", "/health/coggins", "/reminders", "/calendar", "/today", `/horses/${animalId}`]) revalidatePath(p);
  // The paper that decides for this horse now. Another one for the same day that could be positive comes before this one (lib/coggins-plain.ts).
  const decides = c.result === "negative" ? (await latestPapers([animalId])).byHorse.get(animalId)?.coggins : undefined;
  if (decides?.date === c.testDate && decides.answer !== "negative") return { ok: true, warn: true, message: `Saved, but ${callName(h)} doesn't count as ready. Another paper for the same test day ${decides.answer === "positive" ? "reads POSITIVE" : "isn't a clear negative"}. Look at both papers. If one was saved wrong, take that record off. If the positive is right, call your vet now.` };
  if (positive) return positiveSaved(callName(h), c.testDate);
  return { ok: true, message: `Saved: ${callName(h)}'s Coggins, tested ${c.testDate}, good until ${c.expiresOn}. A reminder is on the calendar.` };
}
