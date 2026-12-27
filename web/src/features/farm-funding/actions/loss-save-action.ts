"use server";
import { runSave } from "@features/money/server";
import { cents, day, id as idIn, say, text, typedButBad, whole, words, type FormResult } from "@core/forms/read";
import { BOXES } from "../config/limits";

const NUMBERS = ["how_many", "weight"] as const;
/** Logs a loss or changes one. */
export async function lossSaveAction(f: FormData): Promise<FormResult> {
  const happened = day(f, "day"), until = day(f, "until"), told = day(f, "told"), what = words(f, "what", BOXES.what), worth = cents(f, "worth");
  if (!happened) return say(false, "Pick the day it happened.");
  if (!what) return say(false, "Say what was lost.");
  if (typedButBad(f, "until", until) || typedButBad(f, "told", told)) return say(false, "Pick real days.");
  if (until && until < happened) return say(false, "The last day can't be before the first one.");
  if (typedButBad(f, "worth", worth)) return say(false, "Type what it was worth as dollars, like 500 or 500.50.");
  if (NUMBERS.some((k) => typedButBad(f, k, whole(f, k)))) return say(false, "Type how many and the weight as numbers.");
  const row = {
    barn_id: idIn(f, "barn"), program_id: idIn(f, "program"), kind: text(f, "kind"), cause: text(f, "cause"), happened_on: happened, until_on: until, what, animal_id: idIn(f, "horse"), how_many: whole(f, "how_many"), weight_lb: whole(f, "weight"),
    worth_cents: worth, place: words(f, "place", BOXES.paper), witness: words(f, "witness", BOXES.paper), told_on: told, notes: words(f, "notes", BOXES.notes),
  };
  const id = idIn(f, "id");
  return runSave("loss save", async (sb) => {
    const { error } = await sb.rpc("fund_loss_save", { p_id: id, p: row });
    return { error, message: id ? "Saved." : "Logged. Open it to add photos." };
  });
}
