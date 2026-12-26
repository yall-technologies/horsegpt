"use server";
import { isId, no, STALE, told, type BizAction } from "../data/form";
import { send } from "../data/call";
import { text } from "../domain/form-parts";

const OUTCOME: Record<string, string> = { done: "Marked as done. They can leave a review.", client_no_show: "Marked as a no-show.", pro_no_show: "Marked. They were told you waited." };
export const sayOutcome: BizAction = async (_, f) => {
  const what = text(f, "outcome");
  return isId(text(f, "id")) && OUTCOME[what] ? told(await send("booking_outcome", { p_id: text(f, "id"), p_outcome: what }), OUTCOME[what]) : STALE;
};
