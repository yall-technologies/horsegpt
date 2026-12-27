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

export const dropHaulReview = (id: string) => save("dropHaulReview", (sb) => sb.rpc("haul_review_drop", { p_id: id }));

export const saveStopReview = (stop: string, stars: number, body: string | null) => save("saveStopReview", (sb) => sb.rpc("stop_review_save", { p_stop: stop, p_stars: stars, p_body: body }));
export const dropStopReview = (id: string) => save("dropStopReview", (sb) => sb.rpc("stop_review_drop", { p_id: id }));
export const stopReviews = (stop: string) => readRows<Review>("stopReviews", (sb) => sb.rpc("stop_reviews_list", { p_stop: stop }));
export async function stopRatings(stops: string[]): Promise<Map<string, { stars: number; reviews: number }>> {
  if (!stops.length) return new Map();
  const r = await readRows<{ stop_id: string; stars: number; reviews: number }>("stopRatings", (sb) => sb.rpc("stop_review_stats", { p_stops: stops }));
  return new Map(r.rows.map((x) => [x.stop_id, { stars: Number(x.stars), reviews: x.reviews }]));
}

export type ReviewKind = "haul" | "stop";
export type ReportedReview = {
  kind: ReviewKind; review_id: string; stars: number; body: string | null; by_name: string | null; about_name: string | null; reasons: string[]; notes: string[]; reports: number; urgent: boolean; first_at: string;
};
export const reportReview = (kind: ReviewKind, id: string, reason: string, note: string | null) =>
  save("reportReview", (sb) => sb.rpc("review_report_send", { p_kind: kind, p_id: id, p_reason: reason, p_note: note }));
/** Staff only: every review with an open report, urgent ones first. */
export const reportedReviews = () => readRows<ReportedReview>("reportedReviews", (sb) => sb.rpc("review_reports_open"));
export const decideReviewReport = (kind: ReviewKind, id: string, hide: boolean) => save("decideReviewReport", (sb) => sb.rpc("review_report_decide", { p_kind: kind, p_id: id, p_hide: hide }));
