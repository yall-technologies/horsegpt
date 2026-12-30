"use server";
import { getMe } from "@core/supabase/server";
import { pageOf } from "../data/acting-on";
import { no, STALE, told, type BizAction } from "../data/form";
import { send } from "../data/call";
import { storePhotos } from "../data/photos";
import { text } from "../domain/form-parts";

const REVIEW_PHOTOS = 6;
export const saveReview: BizAction = async (_, f) => {
  const page = await pageOf(f), me = await getMe(), stars = Number(text(f, "stars"));
  if (!page || !me) return STALE;
  if (!stars) return no("Pick how many stars first.");
  const stored = await storePhotos(me.userId, f, "photos", REVIEW_PHOTOS);
  if (!stored.ok) return no(stored.error);
  const points = Object.fromEntries([...f.entries()].filter(([k, v]) => k.startsWith("point_") && v).map(([k, v]) => [k.slice("point_".length), Number(v)]));
  return told(await send("biz_review_save", { p_page: page, p: { stars, points, recommends: f.get("recommends") === "on", body: text(f, "body"), what: text(f, "what"), photos: stored.data } }), "Your review is on the page. You can change it any time.");
};
