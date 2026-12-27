"use server";
import { runSave } from "../services/run-save";
import { centsIn, dayIn, idIn, oneOf, text, type Result } from "../domain/form";
import { POLICY_KEYS, POLICY_LIMITS } from "../domain/policy";
import { WORDS } from "../config/money-limits";

const AMOUNTS = [["covers", "covers_cents"], ["deductible", "deductible_cents"], ["premium", "premium_cents"]] as const;

/** Adds an insurance policy or changes one. The database also sets the reminder before it ends. */
export async function policySaveAction(f: FormData): Promise<Result> {
  const kind = oneOf(f, "kind", POLICY_KEYS);
  if (!kind) return { ok: false, message: "Pick the kind of insurance." };
  const money: Record<string, number | null> = {};
  for (const [box, column] of AMOUNTS) {
    money[column] = text(f, box) ? centsIn(f, box) : null;
    if (text(f, box) && money[column] === null) return { ok: false, message: "Type each amount as dollars, like 500 or 500.50." };
  }
  for (const box of ["starts", "ends"]) if (text(f, box) && !dayIn(f, box)) return { ok: false, message: "Check the start and end days." };
  const words = (key: string, max: number) => text(f, key, max) || null;
  const p = {
    ...money, kind, barn_id: idIn(f, "barn"), animal_id: idIn(f, "horse"), company: words("company", POLICY_LIMITS.company), policy_no: words("number", POLICY_LIMITS.number),
    agent: words("agent", POLICY_LIMITS.agent), claim_phone: words("claim_phone", POLICY_LIMITS.phone), notes: words("notes", WORDS.notes),
    starts_on: dayIn(f, "starts"), ends_on: dayIn(f, "ends"), status: words("status", WORDS.short),
  };
  const id = idIn(f, "id");
  return runSave("policy save", async (sb) => {
    const { error } = await sb.rpc("money_policy_save", { p_id: id, p });
    return { error, message: id ? "Saved." : "Added." };
  });
}
