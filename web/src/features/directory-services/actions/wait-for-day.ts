"use server";
import { isId, no, STALE, told, type BizAction } from "../data/form";
import { send } from "../data/call";
import { text } from "../domain/form-parts";

export const waitForDay: BizAction = async (_, f) => {
  const on = f.get("on") !== "no", day = text(f, "day");
  if (!isId(text(f, "offer"))) return STALE;
  if (!day) return no("Pick a day first.");
  return told(await send("biz_wait", { p_offer: text(f, "offer"), p_day: day, p_on: on }), on ? "You're on the list. We tell you if a time opens up that day." : "You're off the list.");
};
