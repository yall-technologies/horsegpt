"use server";
import { runSave } from "@features/money/server";
import { id as idIn, words, type FormResult } from "@core/forms/read";
import { BOXES } from "../config/cover-limits";

/** Starts a clock by hand, from now. */
export async function clockStartAction(f: FormData): Promise<FormResult> {
  const id = idIn(f, "id");
  if (!id) return { ok: false, message: "That policy is gone. Reload the page." };
  const what = words(f, "what", BOXES.happened);
  if (!what) return { ok: false, message: "Say what happened." };
  return runSave("cover clock start", async (sb) => {
    const { error } = await sb.rpc("cover_clock_start", { p_policy: id, p_what: what });
    return { error, message: "The clock is running." };
  });
}
