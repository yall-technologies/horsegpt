"use server";
import { isId, STALE, told, type BizAction } from "../data/form";
import { send } from "../data/call";
import { dropPhotos } from "../data/photos";
import { text } from "../domain/form-parts";

export const takeOff: BizAction = async (_, f) => {
  const page = text(f, "page"), id = text(f, "id");
  if (!isId(page) || !isId(id)) return STALE;
  const r = await send<string | null>("biz_drop", { p_page: page, p_kind: text(f, "kind"), p_id: id });
  if (r.ok && r.data) await dropPhotos([r.data]);
  return told(r, "Taken off your page.");
};
