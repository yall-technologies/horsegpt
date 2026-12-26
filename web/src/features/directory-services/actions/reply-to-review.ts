"use server";
import { isId, STALE, told, type BizAction } from "../data/form";
import { send } from "../data/call";
import { text } from "../domain/form-parts";

export const replyToReview: BizAction = async (_, f) => (isId(text(f, "id")) ? told(await send("biz_review_reply", { p_review: text(f, "id"), p_reply: text(f, "reply") }), "Your answer is under the review.") : STALE);
