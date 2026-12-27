"use server";
import { REVIEW_MAX, STARS_MAX } from "../components/haul-limits";
import { saveHaulReview } from "../data/reviews";
import { no, numberIn, textOrNull, uuidOrNull, type FormResult } from "../domain/form";
import { refresh } from "../server/haul-shared";

export async function haulReviewAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuidOrNull(f, "request");
  const stars = numberIn(f, "stars", 1, STARS_MAX);
  if (!id) return no("That isn't there any more.");
  if (stars === null || stars === "bad") return no("Pick how many stars.");
  const r = await saveHaulReview(id, stars, textOrNull(f, "body", REVIEW_MAX));
  if (!r.ok) return no(r.error);
  refresh();
  return { ok: true, message: "Your review is posted." };
}
