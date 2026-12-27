"use server";
import { runSave } from "../services/run-save";
import { centsIn, idIn, oneOf, text, type Result } from "../domain/form";
import { CREW_LIMITS, PAY_BY_KEYS, WORKER_KEYS } from "../domain/crew";
import { WORDS } from "../config/money-limits";

/** Adds a person the books pay, or changes one. */
export async function crewSaveAction(f: FormData): Promise<Result> {
  const name = text(f, "name");
  const type = oneOf(f, "worker_type", WORKER_KEYS);
  const payBy = oneOf(f, "pay_by", PAY_BY_KEYS);
  const rate = text(f, "rate") ? centsIn(f, "rate") : 0;
  if (!name) return { ok: false, message: "Type their name." };
  if (!type || !payBy) return { ok: false, message: "Pick what they are and how they are paid." };
  if (rate === null || rate > CREW_LIMITS.rateCents) return { ok: false, message: "Type the pay as dollars, like 18 or 18.50." };
  const row = {
    name, worker_type: type, pay_by: payBy, rate_cents: rate, phone: text(f, "phone", CREW_LIMITS.phone) || null,
    notes: text(f, "notes", WORDS.notes) || null, form_on_file: f.get("form_on_file") === "yes",
  };
  const id = idIn(f, "id");
  return runSave("crew save", async (sb, userId) => {
    if (id) {
      const { data, error } = await sb.from("money_crew").update(row).eq("id", id).select("id");
      return { error: error ?? (data?.length ? null : { message: "HG_NOT_FOUND: that person is gone" }), message: "Saved." };
    }
    const { error } = await sb.from("money_crew").insert({ ...row, created_by: userId, barn_id: idIn(f, "barn"), user_id: idIn(f, "team") });
    return { error, message: "Added." };
  });
}
