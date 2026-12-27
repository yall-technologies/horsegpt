"use server";
import { runSave } from "@features/money/server";
import { id as idIn, type FormResult } from "@core/forms/read";

/** Stops a clock for something that isn't a claim. Nothing is written down as one. */
export async function clockCloseAction(f: FormData): Promise<FormResult> {
  const id = idIn(f, "id");
  if (!id) return { ok: false, message: "That clock is gone. Reload the page." };
  return runSave("cover clock close", async (sb) => {
    const { error } = await sb.rpc("cover_clock_close", { p_id: id });
    return { error, message: "Stopped." };
  });
}
