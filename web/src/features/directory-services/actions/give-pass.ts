"use server";
import { isId, no, told, type BizAction } from "../data/form";
import { send } from "../data/call";
import { text, whole } from "../domain/form-parts";

export const givePass: BizAction = async (_, f) => {
  if (!isId(text(f, "offer")) || !isId(text(f, "client"))) return no("Pick the client first.");
  if (!whole(f, "total")) return no("How many visits are in the pack?");
  return told(await send("biz_pass_give", { p_offer: text(f, "offer"), p_client: text(f, "client"), p_total: whole(f, "total"), p_note: text(f, "note") || null, p_until: text(f, "good_until") || null }), "They have it now. Each booking uses one.");
};
