"use server";
import { no, told, type BizAction } from "../data/form";
import { send } from "../data/call";
import { text } from "../domain/form-parts";

export const addDayOff: BizAction = async (_, f) => {
  const from = text(f, "from");
  return from ? told(await send("biz_day_off_set", { p_from: from, p_to: text(f, "to") || from, p_why: text(f, "why") || null }), "Saved. Nobody can book those days.") : no("Pick the first day.");
};
