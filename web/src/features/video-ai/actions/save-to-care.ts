"use server";
import { revalidatePath } from "next/cache";
import { callName, getHorse } from "@/lib/data/care";
import { todayIn, ymdIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { addLookToCare, careRecordForReview } from "@/lib/data/care-looks";
import { getReview } from "../data/reviews";
import { str, type FormResult } from "../domain/form";
import { KINDS } from "../domain/kinds";
import { ID_MAX } from "../domain/units";

const FINDINGS_MAX = 2000;

const asText = (v: unknown) => (typeof v === "string" ? v : "");
const asList = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

/** Saves a hoof, saddle, body condition or gait look on the horse's care records (once). */
export async function saveToCareAction(_: FormResult, f: FormData): Promise<FormResult> {
  const review = await getReview(str(f, "review", ID_MAX));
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
    details: { findings: findings.slice(0, FINDINGS_MAX), ...(result ? { result } : {}), reviewId: review.id, source: "ai_review" },
  });
  if (!saved.ok) return { ok: false, message: saved.error };
  revalidatePath(`/video/review/${review.id}`);
  revalidatePath("/care/[horseId]", "page");
  return { ok: true, message: `On ${callName(horse)}'s care records under ${care.area === "farrier" ? "Farrier and hoof care" : "Health"}.` };
}
