"use server";
import { runSave } from "@features/money/server";
import { id as idIn, say, text, type FormResult } from "@core/forms/read";

const ASK = "ask:";
/** Keeps the member's own yes or no answers to one program's questions. */
export async function checkSaveAction(f: FormData): Promise<FormResult> {
  const id = idIn(f, "id");
  if (!id) return say(false, "That program is gone. Reload the page.");
  const answers = Object.fromEntries([...f.keys()].filter((k) => k.startsWith(ASK)).map((k) => [k.slice(ASK.length), text(f, k)]));
  return runSave("check save", async (sb) => {
    const { error } = await sb.rpc("fund_check_save", { p_program: id, p_answers: answers });
    return { error, message: "Saved. Only you can see your answers." };
  });
}
