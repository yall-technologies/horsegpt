import "server-only";
import { ask } from "./call";
import { photoLinks } from "./photos";
import type { Fave, Found, Review, ReviewPoints, StaffList, Want } from "../domain/types";

export async function reviewsOf(page: string, skip = 0) {
  const r = await ask<Review>("biz_reviews_of", { p_page: page, p_skip: skip });
  return { ...r, links: await photoLinks(r.rows.flatMap((x) => x.photos)) };
}
export const reviewPoints = async (page: string): Promise<ReviewPoints | null> => (await ask<ReviewPoints>("biz_review_points", { p_page: page })).rows[0] ?? null;
export const wants = (id: string | null, state: string | null = null) => ask<Want>("biz_wants_list", { p_want: id, p_state: state });
export const faves = (year: number, state: string | null) => ask<Fave>("biz_faves_list", { p_year: year, p_state: state });
export const votedFor = async (page: string): Promise<boolean> => (await ask<boolean>("biz_my_vote", { p_page: page })).rows[0] === true;
export const sponsored = (kind: string | null, state: string | null) => ask<Pick<Found, "id" | "name" | "slug" | "city" | "state" | "service_kind">>("biz_sponsored", { p_kind: kind, p_state: state });
export const staffList = () => ask<StaffList>("admin_biz_waiting");
