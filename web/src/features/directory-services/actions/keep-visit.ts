"use server";
import { isId, no, told, type BizAction } from "../data/form";
import { send } from "../data/call";
import { text } from "../domain/form-parts";

export const keepVisit: BizAction = async (_, f) => (isId(text(f, "visit")) && isId(text(f, "animal")) ? told(await send("biz_visit_keep", { p_visit: text(f, "visit"), p_animal: text(f, "animal") }), "It's in your horse's records now.") : no("Pick which horse it was."));
