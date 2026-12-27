"use server";
import { runSave } from "../services/run-save";
import { centsIn, dayIn, idIn, text, type Result } from "../domain/form";
import { CREW_LIMITS } from "../domain/crew";

/** Writes down hours, days or jobs a person worked. */
export async function workAddAction(f: FormData): Promise<Result> {
  const crew = idIn(f, "crew");
  const day = dayIn(f, "day");
  const typed = text(f, "qty");
  const qty = /^\d+(\.\d{1,2})?$/.test(typed) ? Number(typed) : 0;
  const rate = centsIn(f, "rate");
  if (!crew) return { ok: false, message: "That person is gone. Reload the page." };
  if (!day) return { ok: false, message: "Pick the day." };
  if (qty <= 0 || qty > CREW_LIMITS.qty) return { ok: false, message: "Type how many, like 4 or 2.5." };
  if (rate === null || rate > CREW_LIMITS.rateCents) return { ok: false, message: "Type the pay as dollars, like 18 or 18.50." };
  return runSave("work add", async (sb, userId) => {
    const { error } = await sb.from("money_work").insert({ created_by: userId, crew_id: crew, worked_on: day, qty, rate_cents: rate, what: text(f, "what", CREW_LIMITS.what) || null });
    return { error, message: "Added." };
  });
}
