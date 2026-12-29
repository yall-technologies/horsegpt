"use server";
import { isId, no, STALE, told, type BizAction } from "../data/form";
import { send } from "../data/call";
import { boxes, text, whole } from "../domain/form-parts";

export const saveClient: BizAction = async (_, f) => {
  const page = text(f, "page");
  if (!isId(page)) return STALE;
  if (!text(f, "name")) return no("Add the client's name.");
  return told(await send("biz_client_save", { p_page: page, p: { ...boxes(f, ["id", "name", "phone", "email", "place", "gate_note", "note"]), every_weeks: whole(f, "every_weeks"), gone: f.get("gone") === "on" } }), "Saved. Only your business can see it.");
};
