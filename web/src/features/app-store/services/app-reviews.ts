import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { Rating, Review } from "../domain/types";

/** An app's stars, and what members said, theirs first. Empty while reviews are switched off. */
export async function readReviews(app: string) {
  const sb = await supabaseServer();
  const [ratings, reviews] = await Promise.all([loadRows<Rating>(sb.rpc("app_ratings")), loadRows<Review>(sb.rpc("app_reviews_for", { p_app: app }))]);
  return { rating: ratings.rows.find((r) => r.app_key === app) ?? null, reviews };
}
