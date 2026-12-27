"use server";
import { dropStopReview } from "../data/reviews";
import { no, uuidOrNull, type FormResult } from "../domain/form";
import { refresh } from "../server/stops-shared";

/** A member takes their own away; staff hide somebody else's. The database decides which. */
export async function dropStopReviewAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuidOrNull(f, "review");
  if (!id) return no("That review isn't there any more.");
  const r = await dropStopReview(id);
  if (!r.ok) return no(r.error);
  refresh(uuidOrNull(f, "stop"));
  return { ok: true, message: "Review removed." };
}
