"use server";
import { isId, STALE, told, type BizAction } from "../data/form";
import { send } from "../data/call";
import { text } from "../domain/form-parts";

export const flagReview: BizAction = async (_, f) => (isId(text(f, "id")) ? told(await send("biz_review_flag", { p_review: text(f, "id"), p_reason: text(f, "reason"), p_note: text(f, "note") || null }), "Sent. Staff look at it. The review stays until they decide.") : STALE);
