"use server";
import { redirect } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { bizChanged, isId, no, STALE, type BizAction } from "../data/form";
import { send } from "../data/call";
import { dropPhotos, storePhotos } from "../data/photos";
import { boxes, list, text } from "../domain/form-parts";

const ASK_PHOTOS = 8;
export const sendAsk: BizAction = async (_, f) => {
  const me = await getMe();
  if (!me) return STALE;
  if (!text(f, "what_for")) return no("Say what you need first, like \"Reset two horses\".");
  const stored = await storePhotos(me.userId, f, "photos", ASK_PHOTOS, "records");
  if (!stored.ok) return no(stored.error);
  const r = await send<string>("biz_ask_send", {
    p: {
      ...boxes(f, ["details", "fits", "readiness", "when_text", "city", "state", "horse_names", "travel_day"]), what: text(f, "what_for"), pages: list(f, "pages").filter(isId), horses: list(f, "horses").filter(isId),
      open_to_all: f.get("open_to_all") === "on", lat: text(f, "lat") || null, lng: text(f, "lng") || null, photos: stored.data,
    },
  });
  if (!r.ok) {
    await dropPhotos(stored.data, "records");
    return no(r.error);
  }
  bizChanged();
  redirect(`/directory/asks/${r.data}`);
};
