"use server";
import { runSave } from "@features/money/server";
import { id as idIn, say, words, type FormResult } from "@core/forms/read";
import { BOXES } from "../config/limits";
import { isPart } from "../domain/application";

/** What the packet says and which records it shows. */
export async function packetSetAction(f: FormData): Promise<FormResult> {
  const id = idIn(f, "id");
  if (!id) return say(false, "That application is gone. Reload the page.");
  return runSave("packet set", async (sb) => {
    const { error } = await sb.rpc("fund_packet_set", { p_id: id, p_applicant: words(f, "applicant"), p_statement: words(f, "statement", BOXES.statement), p_parts: f.getAll("part").map(String).filter(isPart) });
    return { error, message: "Saved. Read it over before you print it." };
  });
}
