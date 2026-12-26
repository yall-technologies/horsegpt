"use server";
import { change } from "../data/call";
import { LOST, TEXT, id, said, text, type OfficeResult } from "../domain/form";
import { after } from "../services/after";

/** Mark a handed over check as cashed, or void it with a reason. */
export async function payCheckSetAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const event = id(f, "event"), check = id(f, "check"), status = f.get("status");
  if (!event || !check || (status !== "claimed" && status !== "void")) return said(false, LOST);
  const reason = text(f, "reason", TEXT.long);
  if (status === "void" && !reason) return said(false, "Say why you're voiding it.");
  const result = await change("payout_check_set", { p_check: check, p_status: status, p_reason: reason || null });
  return after(result, status === "void" ? "Voided. The money shows as left to hand over." : "Marked as cashed.", event);
}
