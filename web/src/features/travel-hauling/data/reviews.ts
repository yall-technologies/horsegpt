import "server-only";
import { readRows, save } from "./call";

export type Review = { id: string; stars: number; body: string | null; by_name: string | null; mine: boolean; created_at: string };
export type HaulRecord = { user_id: string; stars: number | null; reviews: number; hauls: number };
export const saveHaulReview = (request: string, stars: number, body: string | null) => save("saveHaulReview", (sb) => sb.rpc("haul_review_save", { p_request: request, p_stars: stars, p_body: body }));
export const haulReviewsOf = (user: string) => readRows<Review>("haulReviewsOf", (sb) => sb.rpc("haul_reviews_of", { p_user: user }));
export async function haulRecords(users: string[]): Promise<Map<string, HaulRecord>> {
  if (!users.length) return new Map();
  const r = await readRows<HaulRecord>("haulRecords", (sb) => sb.rpc("haul_review_stats", { p_users: users }));
  return new Map(r.rows.map((x) => [x.user_id, { ...x, stars: x.stars === null ? null : Number(x.stars) }]));
}

export const saveStopReview = (stop: string, stars: number, body: string | null) => save("saveStopReview", (sb) => sb.rpc("stop_review_save", { p_stop: stop, p_stars: stars, p_body: body }));
export const dropStopReview = (id: string) => save("dropStopReview", (sb) => sb.rpc("stop_review_drop", { p_id: id }));
export const stopReviews = (stop: string) => readRows<Review>("stopReviews", (sb) => sb.rpc("stop_reviews_list", { p_stop: stop }));
export async function stopRatings(stops: string[]): Promise<Map<string, { stars: number; reviews: number }>> {
  if (!stops.length) return new Map();
  const r = await readRows<{ stop_id: string; stars: number; reviews: number }>("stopRatings", (sb) => sb.rpc("stop_review_stats", { p_stops: stops }));
  return new Map(r.rows.map((x) => [x.stop_id, { stars: Number(x.stars), reviews: x.reviews }]));
}
