"use server";
import { getMe } from "@core/supabase/server";
import { isId, no, STALE, told, type BizAction } from "../data/form";
import { send } from "../data/call";
import { dropPhotos, storePhotos } from "../data/photos";
import { boxes, list, text } from "../domain/form-parts";

const VISIT_PHOTOS = 6;
export const saveVisit: BizAction = async (_, f) => {
  const page = text(f, "page"), me = await getMe();
  if (!isId(page) || !me) return STALE;
  const [animal, name] = [text(f, "animal"), text(f, "horse_name")];
  if (!animal && !name) return no("Which horse was it? Pick one or write the name.");
  const stored = await storePhotos(me.userId, f, "photos", VISIT_PHOTOS, "records");
  if (!stored.ok) return no(stored.error);
  const answers = Object.fromEntries([...f.entries()].filter(([k, v]) => k.startsWith("q_") && String(v).trim()).map(([k, v]) => [k.slice(2), String(v).trim()]));
  const share = f.get("share") === "on";
  const r = await send("biz_workbook_save", { p_page: page, p: { ...boxes(f, ["id", "client", "kind", "visit_on", "next_on"]), animal, horse_name: name, answers, share, photos: [...list(f, "kept_photos"), ...stored.data] } });
  if (!r.ok) await dropPhotos(stored.data, "records");
  return told(r, share ? "Saved and shared with your client." : "Saved. Only your business can see it.");
};
