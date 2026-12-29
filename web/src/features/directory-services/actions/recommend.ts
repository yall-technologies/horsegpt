"use server";
import { pageOf } from "../data/acting-on";
import { isId, no, told, type BizAction } from "../data/form";
import { send } from "../data/call";
import { text } from "../domain/form-parts";

export const recommend: BizAction = async (_, f) => {
  const page = await pageOf(f);
  if (!isId(text(f, "want")) || !page) return no("Pick a business first.");
  return told(await send("biz_want_answer", { p_want: text(f, "want"), p_page: page, p_note: text(f, "note") || null }), "Thank you. They can see it now.");
};
