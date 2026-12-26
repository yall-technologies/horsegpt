"use server";
import { send, told } from "@core/desk/call";
import { id, text, ticked } from "@core/desk/form";
import { STALE, wrong, type DeskResult } from "@core/desk/result";
import { isYmd } from "@/lib/care-dates";

export async function markPaid(_: DeskResult, f: FormData): Promise<DeskResult> {
  const visit = id(f, "visit"), undo = ticked(f, "undo"), on = text(f, "paid_on");
  if (!visit) return STALE;
  if (!undo && !isYmd(on)) return wrong("Pick the day they paid.");
  return told(await send("pro_visit_paid", { p_visit: visit, p_on: undo ? null : on }), undo ? "Marked not paid." : "Marked paid.", "/pro");
}
