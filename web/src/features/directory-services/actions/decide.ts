"use server";
import { isId, no, STALE, told, type BizAction } from "../data/form";
import { send } from "../data/call";
import { text } from "../domain/form-parts";

/** One yes or no by staff. The database checks that they are staff and logs it with the reason. */
export const decide: BizAction = async (_, f) => {
  const yes = f.getAll("yes").at(-1) === "yes";
  if (!isId(text(f, "id"))) return STALE;
  return told(await send("admin_biz_decide", { p_kind: text(f, "kind"), p_id: text(f, "id"), p_yes: yes, p_reason: text(f, "reason") }), yes ? "Done: yes." : "Done: no.");
};
