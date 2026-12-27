"use server";
import { isId, STALE, told, type BizAction } from "../data/form";
import { send } from "../data/call";
import { text } from "../domain/form-parts";

export const answerFix: BizAction = async (_, f) => {
  const use = f.get("use") === "yes";
  return isId(text(f, "id")) ? told(await send("biz_edit_decide", { p_edit: text(f, "id"), p_use: use }), use ? "Used. Your page is changed." : "Left as it was.") : STALE;
};
