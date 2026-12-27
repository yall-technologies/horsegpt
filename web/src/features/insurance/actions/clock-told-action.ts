"use server";
import { runSave } from "@features/money/server";
import { id as idIn, pick, type FormResult } from "@core/forms/read";
import { TOLD_KEYS } from "../domain/clock";

/** "I told them": stops the clock and writes the claim down. */
export async function clockToldAction(f: FormData): Promise<FormResult> {
  const id = idIn(f, "id");
  if (!id) return { ok: false, message: "That clock is gone. Reload the page." };
  const how = pick(f, "how", TOLD_KEYS);
  if (!how) return { ok: false, message: "Pick how you told them." };
  return runSave("cover clock told", async (sb) => {
    const { error } = await sb.rpc("cover_clock_told", { p_id: id, p_how: how });
    return { error, message: "Written down as a claim." };
  });
}
