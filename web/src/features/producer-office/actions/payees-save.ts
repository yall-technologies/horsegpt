"use server";
import { change } from "../data/call";
import { id, LOST, num, said, text, type OfficeResult } from "../domain/form";
import { PAYEE_ROLES } from "../domain/round-kinds";
import { after } from "../services/after";

/** Who besides the rider is paid from a class, as percents of each place. */
export async function savePayeesAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const cls = id(f, "class");
  if (!cls) return said(false, LOST);
  const p: Record<string, number> = {};
  for (const [role] of PAYEE_ROLES) {
    const pct = num(f, role);
    if (text(f, role) && (pct === null || pct < 0 || pct > 100)) return said(false, "Each share should be a percent from 0 to 100.");
    if (pct) p[role] = pct;
  }
  return after(await change("class_payees_save", { p_class: cls, p }), "Saved. It counts the next time you work out the money.", id(f, "event"));
}
