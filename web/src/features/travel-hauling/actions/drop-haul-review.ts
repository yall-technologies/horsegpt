"use server";
import { dropHaulReview } from "../data/reviews";
import { no, uuidOrNull, type FormResult } from "../domain/form";
import { refresh } from "../server/haul-shared";

/** A member takes their own away; staff hide somebody else's. The database decides which. */
export async function dropHaulReviewAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuidOrNull(f, "review");
  if (!id) return no("That review isn't there any more.");
  const r = await dropHaulReview(id);
  if (!r.ok) return no(r.error);
  refresh(uuidOrNull(f, "hauler"));
  return { ok: true, message: "Review removed." };
}
