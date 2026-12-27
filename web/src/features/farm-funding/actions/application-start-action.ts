"use server";
import { runSave } from "@features/money/server";
import { day, id as idIn, say, typedButBad, words, type FormResult } from "@core/forms/read";
import { BOXES } from "../config/limits";

/** Starts an application: from a program, with its papers, or by name for one that isn't on the list. */
export async function applicationStartAction(f: FormData): Promise<FormResult> {
  const program = idIn(f, "program"), name = words(f, "name", BOXES.name), due = day(f, "due");
  if (!program && !name) return say(false, "Give it a name.");
  if (typedButBad(f, "due", due)) return say(false, "Pick a real last day.");
  return runSave("application start", async (sb) => {
    const { error } = await sb.rpc("fund_application_save", { p_id: null, p: { program_id: program, name, due_on: due, barn_id: idIn(f, "barn") } });
    return { error, message: "Started. Open it to work on the papers." };
  });
}
