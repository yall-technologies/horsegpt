"use server";
import { runSave } from "../services/run-save";
import { centsIn, dayIn, idIn, oneOf, text, type Result } from "../domain/form";
import { dollars } from "../domain/dollars";
import { PAID_HOW_KEYS } from "../domain/line";
import { CREW_LIMITS } from "../domain/crew";

/** Writes down that a person was paid for their work through a day. Nothing is sent. */
export async function crewPayAction(f: FormData): Promise<Result> {
  const crew = idIn(f, "crew");
  const through = dayIn(f, "through");
  const paidOn = dayIn(f, "paid_on");
  const how = oneOf(f, "how", PAID_HOW_KEYS);
  const flat = text(f, "flat") ? centsIn(f, "flat") : undefined;
  if (!crew) return { ok: false, message: "That person is gone. Reload the page." };
  if (!through || !paidOn) return { ok: false, message: "Pick both days." };
  if (!how) return { ok: false, message: "Pick how you paid." };
  if (flat === null || (flat !== undefined && (flat <= 0 || flat > CREW_LIMITS.payCents))) return { ok: false, message: "Type the amount as dollars, like 250 or 250.50." };
  return runSave("crew pay", async (sb) => {
    const { data, error } = await sb.rpc("money_crew_pay", { p_crew: crew, p_through: through, p_paid_on: paidOn, p_paid_how: how, p_flat_cents: flat ?? null });
    const cents = Number((data as { amount_cents?: number } | null)?.amount_cents ?? 0);
    return { error, message: `Written down: ${dollars(cents)}.` };
  });
}
