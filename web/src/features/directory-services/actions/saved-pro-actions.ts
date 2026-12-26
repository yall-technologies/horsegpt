"use server";
import { isId, no, STALE, told, type BizAction } from "../data/form";
import { dropSavedPro, putSavedPro } from "../data/saved-pros";
import { boxes, text } from "../domain/form-parts";

const BOXES = ["name", "kind", "business_name", "phone", "after_hours_phone", "email", "city", "state", "notes"] as const;
export const savePro: BizAction = async (_, f) => {
  const id = text(f, "id");
  if (!text(f, "name")) return no("Add their name.");
  if (id && !isId(id)) return STALE;
  const row = Object.fromEntries(Object.entries(boxes(f, BOXES)).map(([k, v]) => [k, v || null]));
  return told(await putSavedPro(id || null, row), "Saved. Only you can see it.");
};
export const removePro: BizAction = async (_, f) => (isId(text(f, "id")) ? told(await dropSavedPro(text(f, "id")), "Taken off your list.") : STALE);
