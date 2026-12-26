"use server";
import { getMe } from "@core/supabase/server";
import { bizPage } from "../data/pages";
import { bizChanged, isId, no, STALE, type BizAction } from "../data/form";
import { dropPhoto, storePhotos } from "../data/photos";
import { text } from "../domain/form-parts";
import { putOnPage } from "../data/save-page";

const PHOTOS_AT_ONCE = 5;
export const addPhotos: BizAction = async (_, f) => {
  const page = text(f, "page"), me = await getMe();
  if (!isId(page) || !me) return STALE;
  if (!(await bizPage(page))?.runs) return no("Only the business can add photos here.");
  const stored = await storePhotos(me.userId, f, "photos", PHOTOS_AT_ONCE);
  if (!stored.ok) return no(stored.error);
  if (!stored.data.length) return no("Pick a photo first.");
  for (const [i, path] of stored.data.entries()) {
    const r = await putOnPage(page, "photo", { path, caption: text(f, "caption") });
    if (!r.ok) {
      await Promise.all(stored.data.slice(i).map(dropPhoto));
      bizChanged();
      return no(i ? `${i} saved, then it stopped: ${r.error}` : r.error);
    }
  }
  bizChanged();
  return { ok: true, message: stored.data.length === 1 ? "Photo added." : `${stored.data.length} photos added.` };
};
