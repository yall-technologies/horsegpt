"use server";
import { runSave } from "@features/money/server";
import { cents, day, id as idIn, pick, say, typedButBad, words, type FormResult } from "@core/forms/read";
import { BOXES } from "../config/limits";
import { STATUS_KEYS } from "../domain/application";

/** Changes where an application stands, its dates and its amounts. */
export async function applicationSaveAction(f: FormData): Promise<FormResult> {
  const id = idIn(f, "id"), name = words(f, "name", BOXES.name), status = pick(f, "status", STATUS_KEYS);
  const due = day(f, "due"), sent = day(f, "sent"), asked = cents(f, "asked"), given = cents(f, "given");
  if (!id) return say(false, "That application is gone. Reload the page.");
  if (!name || !status) return say(false, "Give it a name and pick where it stands.");
  if (typedButBad(f, "due", due) || typedButBad(f, "sent", sent)) return say(false, "Pick real days.");
  if (typedButBad(f, "asked", asked) || typedButBad(f, "given", given)) return say(false, "Type each amount as dollars, like 500 or 500.50.");
  return runSave("application save", async (sb) => {
    const { error } = await sb.rpc("fund_application_save", { p_id: id, p: { name, status, due_on: due, sent_on: sent, asked_cents: asked, given_cents: given, notes: words(f, "notes", BOXES.notes) } });
    return { error, message: "Saved." };
  });
}
