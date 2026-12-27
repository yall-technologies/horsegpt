"use server";
import { runSave } from "@features/money/server";
import { id as idIn, say, ticked, type FormResult } from "@core/forms/read";

/** Ticks a paper off, or puts it back. */
export async function paperTickAction(f: FormData): Promise<FormResult> {
  const id = idIn(f, "id"), done = ticked(f, "done");
  if (!id) return say(false, "That paper is gone. Reload the page.");
  return runSave("paper tick", async (sb) => {
    const { error } = await sb.rpc("fund_paper_tick", { p_id: id, p_done: done });
    return { error, message: done ? "Done." : "Put back." };
  });
}
