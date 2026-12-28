"use server";
import { isId, STALE, told, type BizAction } from "../data/form";
import { send } from "../data/call";
import { text } from "../domain/form-parts";

export const dropReview: BizAction = async (_, f) => (isId(text(f, "page")) ? told(await send("biz_review_drop", { p_page: text(f, "page") }), "Your review was taken down.") : STALE);
