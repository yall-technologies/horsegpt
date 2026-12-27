"use server";
import { STARS_MAX, REVIEW_MAX } from "../components/haul-limits";
import { saveStopReview } from "../data/reviews";
import { no, numberIn, textOrNull, uuidOrNull, type FormResult } from "../domain/form";
import { GONE, refresh } from "../server/stops-shared";

export async function stopReviewAction(_: FormResult, f: FormData): Promise<FormResult> {
  const stop = uuidOrNull(f, "stop"), stars = numberIn(f, "stars", 1, STARS_MAX);
  if (!stop) return no(GONE);
  if (stars === null || stars === "bad") return no("Pick how many stars.");
  const r = await saveStopReview(stop, stars, textOrNull(f, "body", REVIEW_MAX));
  if (!r.ok) return no(r.error);
  refresh(stop);
  return { ok: true, message: "Your review is posted." };
}
