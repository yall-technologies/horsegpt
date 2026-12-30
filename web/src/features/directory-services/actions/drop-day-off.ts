"use server";
import { isId, STALE, told, type BizAction } from "../data/form";
import { send } from "../data/call";
import { text } from "../domain/form-parts";

export const dropDayOff: BizAction = async (_, f) => (isId(text(f, "id")) ? told(await send("biz_day_off_drop", { p_id: text(f, "id") }), "Those days are open again.") : STALE);
