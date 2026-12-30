"use server";
import { pageOf } from "../data/acting-on";
import { no, STALE, told, type BizAction } from "../data/form";
import { send } from "../data/call";
import { text } from "../domain/form-parts";

export const suggestFix: BizAction = async (_, f) => {
  const page = await pageOf(f), field = text(f, "field"), said = text(f, "said");
  if (!page) return STALE;
  if (!field) return no("Pick what needs fixing.");
  if (!said && field !== "closed") return no("Write what it should say.");
  return told(await send("biz_edit_suggest", { p_page: page, p_field: field, p_said: said, p_note: text(f, "note") || null }), "Thank you. The business or our staff check it before it changes.");
};
