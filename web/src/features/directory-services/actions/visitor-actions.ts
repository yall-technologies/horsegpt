"use server";
import { getMe } from "@core/supabase/server";
import { pageOf } from "../data/acting-on";
import { isId, no, STALE, told, type BizAction } from "../data/form";
import { countVisit } from "../data/pages";
import { send } from "../data/call";
import { storePhotos } from "../data/photos";
import { text } from "../domain/form-parts";

const REVIEW_PHOTOS = 6;

export const saveToMyPros: BizAction = async (_, f) => {
  const page = await pageOf(f);
  return page ? told(await send("directory_save", { p_profile: page }), "Saved to my pros.") : STALE;
};

export const suggestFix: BizAction = async (_, f) => {
  const page = await pageOf(f), field = text(f, "field"), said = text(f, "said");
  if (!page) return STALE;
  if (!field) return no("Pick what needs fixing.");
  if (!said && field !== "closed") return no("Write what it should say.");
  return told(await send("biz_edit_suggest", { p_page: page, p_field: field, p_said: said, p_note: text(f, "note") || null }), "Thank you. The business or our staff check it before it changes.");
};

export const saveReview: BizAction = async (_, f) => {
  const page = await pageOf(f), me = await getMe(), stars = Number(text(f, "stars"));
  if (!page || !me) return STALE;
  if (!stars) return no("Pick how many stars first.");
  const stored = await storePhotos(me.userId, f, "photos", REVIEW_PHOTOS);
  if (!stored.ok) return no(stored.error);
  const points = Object.fromEntries([...f.entries()].filter(([k, v]) => k.startsWith("point_") && v).map(([k, v]) => [k.slice("point_".length), Number(v)]));
  return told(await send("biz_review_save", { p_page: page, p: { stars, points, recommends: f.get("recommends") === "on", body: text(f, "body"), what: text(f, "what"), photos: stored.data } }), "Your review is on the page. You can change it any time.");
};
export const dropReview: BizAction = async (_, f) => (isId(text(f, "page")) ? told(await send("biz_review_drop", { p_page: text(f, "page") }), "Your review was taken down.") : STALE);
export const replyToReview: BizAction = async (_, f) => (isId(text(f, "id")) ? told(await send("biz_review_reply", { p_review: text(f, "id"), p_reply: text(f, "reply") }), "Your answer is under the review.") : STALE);
export const flagReview: BizAction = async (_, f) => (isId(text(f, "id")) ? told(await send("biz_review_flag", { p_review: text(f, "id"), p_reason: text(f, "reason"), p_note: text(f, "note") || null }), "Sent. Staff look at it. The review stays until they decide.") : STALE);

export const vote: BizAction = async (_, f) => {
  const page = text(f, "page");
  if (!isId(page)) return STALE;
  const r = await send<string>("biz_fave_vote", { p_page: page });
  return told(r, r.ok && r.data === "off" ? "Your vote was taken back." : "That's your vote for this year. You can change it until New Year.");
};

export const saveSearch: BizAction = async (_, f) => {
  const query = text(f, "query");
  const q = new URLSearchParams(query);
  return told(await send("biz_search_save", { p_name: text(f, "name"), p_query: query, p_fits: text(f, "fits") || null, p_state: q.get("state") }), "Saved. You get an alert when a new match starts taking clients.");
};
export const dropSearch: BizAction = async (_, f) => (isId(text(f, "id")) ? told(await send("biz_search_drop", { p_id: text(f, "id") }), "Removed.") : STALE);

/** Counts a call, text or website tap for the business's own numbers. Never says who. */
export async function countTap(page: string, what: string): Promise<void> {
  if (isId(page)) await countVisit(page, what);
}
export async function seenAsk(page: string, askId: string): Promise<void> {
  if (isId(page) && isId(askId)) await send("biz_ask_seen", { p_page: page, p_ask: askId });
}
