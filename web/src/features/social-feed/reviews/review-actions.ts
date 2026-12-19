"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@core/supabase/server";
import { isUuid } from "../domain/social-core";
import { answerReviewShare, askToShareReview } from "./review-data";

export type ReviewShareState = { status?: string; error?: string };

// The reviewed member asks to share a good review as a post (the reviewer is asked first).
export async function askShareAction(_: ReviewShareState, form: FormData): Promise<ReviewShareState> {
  if (!(await getMe())) return { error: "Sign in again." };
  const id = String(form.get("review") ?? "");
  if (!isUuid(id)) return { error: "Reload the page and try again." };
  const r = await askToShareReview(id);
  return r.ok ? { status: r.value ?? "pending" } : { error: r.error };
}

// The reviewer says yes or no.
export async function answerShareAction(_: ReviewShareState, form: FormData): Promise<ReviewShareState> {
  if (!(await getMe())) return { error: "Sign in again." };
  const id = String(form.get("review") ?? "");
  if (!isUuid(id)) return { error: "Reload the page and try again." };
  const yes = form.get("yes") === "1";
  const r = await answerReviewShare(id, yes);
  if (!r.ok) return { error: r.error };
  revalidatePath("/feed", "layout");
  return { status: yes ? "approved" : "declined" };
}
