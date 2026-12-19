"use server";
import { revalidatePath } from "next/cache";
import { callName, getHorse } from "@/lib/data/care";
import { addComment, addLookToCare, careRecordForReview, deleteComment, findByNumber, getReview, getVideoLog, saveChip, type ChipHit, type Drawing, type Stroke } from "@/lib/data/vision";
import { todayIn, ymdIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { KINDS } from "@/lib/vision/kinds";

export type FormResult = { ok: boolean; message: string } | null;
const str = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const asText = (v: unknown) => (typeof v === "string" ? v : "");
const asList = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

/** Saves a hoof, saddle, body condition or gait look on the horse's care records (once). */
export async function saveToCareAction(_: FormResult, f: FormData): Promise<FormResult> {
  const review = await getReview(str(f, "review", 40));
  if (!review || !review.mine) return { ok: false, message: "That look isn't yours to save." };
  const care = KINDS[review.kind].careKind;
  if (!care) return { ok: false, message: "This kind of look isn't kept on care records." };
  if (!review.animalId) return { ok: false, message: "Pick a horse for this look first: start a new one with the horse picked." };
  const horse = await getHorse(review.animalId);
  if (!horse) return { ok: false, message: "That horse isn't on your list." };
  if (await careRecordForReview(review.id, care.kind)) return { ok: true, message: `Already on ${callName(horse)}'s care records.` };
  const a = review.result.answer;
  let findings = asText(a.summary);
  let result: string | undefined;
  if (review.kind === "body_condition") {
    const score = typeof a.score === "number" ? a.score : null;
    result = score !== null ? `${score} out of 9 (AI estimate from a photo, ${asText(a.sure) || "not sure"})` : undefined;
    findings = asText(a.reasoning);
  } else if (review.kind === "gait") {
    findings = `${asText(a.tell_your_vet)}\nAI observations from video frames. Not a diagnosis.`.trim();
  } else if (review.kind === "hoof") {
    findings = [findings, ...asList(a.ask_your_farrier).map((q) => `Ask your farrier: ${q}`)].filter(Boolean).join("\n");
  } else if (review.kind === "saddle") {
    findings = [findings, ...asList(a.ask_your_fitter).map((q) => `Ask your saddle fitter: ${q}`)].filter(Boolean).join("\n");
  }
  const tz = await getTz();
  const saved = await addLookToCare({
    animalId: horse.id, area: care.area, kind: care.kind, title: `${care.label} (AI look)`,
    date: ymdIn(review.createdAt, tz) > todayIn(tz) ? todayIn(tz) : ymdIn(review.createdAt, tz),
    details: { findings: findings.slice(0, 2000), ...(result ? { result } : {}), reviewId: review.id, source: "ai_review" },
  });
  if (!saved.ok) return { ok: false, message: saved.error };
  revalidatePath(`/video/review/${review.id}`);
  revalidatePath("/care/[horseId]", "page");
  return { ok: true, message: `On ${callName(horse)}'s care records under ${care.area === "farrier" ? "Farrier and hoof care" : "Health"}.` };
}

// ---- identify a horse by microchip -------------------------------------------------------------

export type ChipState = { ok: boolean; message: string; number: string; hits: ChipHit[] } | null;
const cleanChip = (s: string) => s.replace(/[^0-9A-Za-z]/g, "").toUpperCase();

export async function chipSearchAction(_: ChipState, f: FormData): Promise<ChipState> {
  const number = cleanChip(str(f, "chip", 40));
  if (number.length < 4) return { ok: false, message: "Type the number from the chip reader or the sticker. Horse chips are usually 15 digits.", number, hits: [] };
  if (number.length > 23) return { ok: false, message: "That number is too long for a microchip. Check it and try again.", number, hits: [] };
  const r = await findByNumber(number);
  if (!r.ok) return { ok: false, message: r.error, number, hits: [] };
  const shape = /^\d{15}$/.test(number) ? "" : " Most horse chips are 15 digits, so check the number too.";
  if (!r.hits.length) return { ok: true, message: `No horse you can see on HorseGPT has chip ${number}.${shape}`, number, hits: [] };
  return { ok: true, message: `Found ${r.hits.length === 1 ? "1 horse" : `${r.hits.length} horses`} with chip ${number}.`, number, hits: r.hits };
}

export async function saveChipAction(_: FormResult, f: FormData): Promise<FormResult> {
  const number = cleanChip(str(f, "chip", 40));
  const horse = await getHorse(str(f, "horse", 40));
  if (!horse) return { ok: false, message: "Pick one of your horses." };
  if (number.length < 4 || number.length > 23) return { ok: false, message: "That doesn't look like a microchip number." };
  const r = await saveChip(horse.id, number);
  if (!r.ok) return { ok: false, message: r.error };
  return { ok: true, message: `Chip ${number} is now on ${callName(horse)}'s record. Only you and people who can edit the horse can see it.` };
}

// ---- coaching comments ----------------------------------------------------------------------

function parseDrawing(raw: string): Drawing | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as { strokes?: unknown };
    if (!Array.isArray(d.strokes)) return null;
    const strokes: Stroke[] = [];
    for (const s of d.strokes.slice(0, 40) as { t?: unknown; pts?: unknown }[]) {
      if ((s.t !== "pen" && s.t !== "arrow") || !Array.isArray(s.pts)) continue;
      const pts = (s.pts as unknown[]).slice(0, 300)
        .filter((p): p is [number, number] => Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === "number" && n >= 0 && n <= 1))
        .map(([x, y]) => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000] as [number, number]);
      const first = pts[0], last = pts[pts.length - 1];
      if (pts.length >= 2 && first && last) strokes.push({ t: s.t, pts: s.t === "arrow" ? [first, last] : pts });
    }
    return strokes.length ? { strokes } : null;
  } catch {
    return null;
  }
}

export async function addCommentAction(_: FormResult, f: FormData): Promise<FormResult> {
  const logId = str(f, "log", 40);
  if (!UUID.test(logId) || !(await getVideoLog(logId))) return { ok: false, message: "That video isn't available to you." };
  const atMs = Math.round(Number(str(f, "at", 12)));
  const body = str(f, "body", 2000);
  const drawing = parseDrawing(String(f.get("drawing") ?? "").slice(0, 60000));
  if (!Number.isFinite(atMs) || atMs < 0 || atMs > 4 * 3600_000) return { ok: false, message: "Pause the video where the comment goes, then try again." };
  if (!body) return { ok: false, message: drawing ? "Add a few words to go with your drawing." : "Type your comment first." };
  const r = await addComment({ logId, atMs, body, drawing });
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath(`/video/${logId}`);
  return { ok: true, message: "Comment added." };
}

export async function deleteCommentAction(f: FormData): Promise<void> {
  const id = str(f, "id", 40);
  const logId = str(f, "log", 40);
  if (!UUID.test(id)) return;
  await deleteComment(id);
  if (UUID.test(logId)) revalidatePath(`/video/${logId}`);
}
