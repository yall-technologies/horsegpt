"use server";
import { isId, STALE, told, type BizAction } from "../data/form";
import { send } from "../data/call";
import { text } from "../domain/form-parts";

export const closeWant: BizAction = async (_, f) => (isId(text(f, "id")) ? told(await send("biz_want_save", { p: { close: text(f, "id") } }), "Closed.") : STALE);
