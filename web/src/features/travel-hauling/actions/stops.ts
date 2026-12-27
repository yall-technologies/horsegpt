"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@core/supabase/server";
import { STARS_MAX, REVIEW_MAX } from "../components/haul-limits";
import { dropStopReview, saveStopReview } from "../data/reviews";
import { decideStopFix, keepStop, sendStopFix, unkeepStop } from "../data/stop-extras";
import { numberIn, text, textOrNull, uuidOrNull, type FormResult } from "../domain/form";
import { FIX_FIELDS, isKey } from "../domain/words";

const no = (message: string): FormResult => ({ ok: false, message });
const GONE = "That stop isn't there any more.";
const FIX_MAX = 1000;
function refresh(stop: string | null) {
  revalidatePath("/travel/stops");
  if (stop) revalidatePath(`/travel/stops/${stop}`);
}

export async function keepStopAction(_: FormResult, f: FormData): Promise<FormResult> {
  const stop = uuidOrNull(f, "stop"), keep = f.get("keep") === "1";
  if (!stop) return no(GONE);
  const r = await (keep ? keepStop(stop) : unkeepStop(stop));
  if (!r.ok) return no(r.error);
  refresh(stop);
  return { ok: true, message: keep ? "Saved to your stops." : "Taken off your stops." };
}

export async function stopReviewAction(_: FormResult, f: FormData): Promise<FormResult> {
  const stop = uuidOrNull(f, "stop"), stars = numberIn(f, "stars", 1, STARS_MAX);
  if (!stop) return no(GONE);
  if (stars === null || stars === "bad") return no("Pick how many stars.");
  const r = await saveStopReview(stop, stars, textOrNull(f, "body", REVIEW_MAX));
  if (!r.ok) return no(r.error);
  refresh(stop);
  return { ok: true, message: "Your review is posted." };
}

/** A member takes their own away; staff hide somebody else's. The database decides which. */
export async function dropStopReviewAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuidOrNull(f, "review");
  if (!id) return no("That review isn't there any more.");
  const r = await dropStopReview(id);
  if (!r.ok) return no(r.error);
  refresh(uuidOrNull(f, "stop"));
  return { ok: true, message: "Review removed." };
}

export async function stopFixAction(_: FormResult, f: FormData): Promise<FormResult> {
  const stop = uuidOrNull(f, "stop"), field = text(f, "field"), value = field === "closed" ? "yes" : text(f, "value", FIX_MAX);
  if (!stop) return no(GONE);
  if (!isKey(FIX_FIELDS, field)) return no("Pick what needs fixing.");
  if (!value) return no("Type what it should say.");
  const r = await sendStopFix(stop, field, value);
  return r.ok ? { ok: true, message: "Thanks. A reviewer will check it." } : no(r.error);
}

export async function decideStopFixAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuidOrNull(f, "fix"), take = f.get("take") === "1";
  if (!id || !(await getMe())?.isAdmin) return no("Only reviewers can do that.");
  const r = await decideStopFix(id, take);
  if (!r.ok) return no(r.error);
  refresh(uuidOrNull(f, "stop"));
  return { ok: true, message: take ? "Changed." : "Left as it was." };
}
