"use server";
import { told, type BizAction } from "../data/form";
import { send } from "../data/call";
import { text } from "../domain/form-parts";

export const saveSearch: BizAction = async (_, f) => {
  const query = text(f, "query");
  const q = new URLSearchParams(query);
  return told(await send("biz_search_save", { p_name: text(f, "name"), p_query: query, p_fits: text(f, "fits") || null, p_state: q.get("state") }), "Saved. You get an alert when a new match starts taking clients.");
};
