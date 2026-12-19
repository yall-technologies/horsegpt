import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";

// SO-26: review-to-post requests (Marketplace owns the reviews; Corral owns the ask and the post).
export type ReviewRequest = { review_id: string; seller_id: string; seller_name: string | null; rating: number; body: string | null; asked_at: string };
type Answer = { ok: true; value: string | null } | { ok: false; error: string };

const WHY: [RegExp, string][] = [
  [/HG_OFF/, "Sharing reviews as posts is switched off right now."],
  [/HG_LOW_RATING/, "Only good reviews can be shared as posts."],
  [/HG_NOT_YOURS/, "Only the reviewed member can ask, and only the reviewer can answer."],
];
const why = (m: string) => WHY.find(([re]) => re.test(m))?.[1] ?? "That didn't go through. Check your signal and try again.";

export async function myReviewRequests(): Promise<Loaded<ReviewRequest>> {
  const sb = await supabaseServer();
  return loadRows<ReviewRequest>(sb.rpc("my_review_requests"));
}

export async function askToShareReview(reviewId: string): Promise<Answer> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("review_share_request", { p_review: reviewId });
  return error ? { ok: false, error: why(error.message) } : { ok: true, value: (data as string | null) ?? null };
}

export async function answerReviewShare(reviewId: string, yes: boolean): Promise<Answer> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("review_share_answer", { p_review: reviewId, p_yes: yes });
  return error ? { ok: false, error: why(error.message) } : { ok: true, value: (data as string | null) ?? null };
}
