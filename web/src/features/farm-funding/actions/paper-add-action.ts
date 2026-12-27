"use server";
import { runSave } from "@features/money/server";
import { id as idIn, say, words, type FormResult } from "@core/forms/read";
import { BOXES } from "../config/limits";

/** Adds a paper of the member's own to the list. */
export async function paperAddAction(f: FormData): Promise<FormResult> {
  const id = idIn(f, "id"), label = words(f, "label", BOXES.paper);
  if (!id) return say(false, "That application is gone. Reload the page.");
  if (!label) return say(false, "Type the name of the paper.");
  return runSave("paper add", async (sb) => {
    const { error } = await sb.rpc("fund_paper_add", { p_application: id, p_label: label });
    return { error, message: "Added." };
  });
}
