"use server";
import { REPORT_REASONS } from "@features/trust-safety";
import { REPORT_NOTE_MAX } from "../components/haul-limits";
import { reportReview } from "../data/reviews";
import { no, text, textOrNull, uuidOrNull, type FormResult } from "../domain/form";

/** A member reports a review of a haul or a stop. Staff decide on the Review stops page. */
export async function reportReviewAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuidOrNull(f, "review"), kind = text(f, "kind"), reason = text(f, "reason");
  if (!id || (kind !== "haul" && kind !== "stop")) return no("That review isn't there any more.");
  if (!REPORT_REASONS.some(([v]) => v === reason)) return no("Pick a reason from the list.");
  const r = await reportReview(kind, id, reason, textOrNull(f, "note", REPORT_NOTE_MAX));
  return r.ok ? { ok: true, message: "Report sent. A person will look at this review." } : no(r.error);
}
