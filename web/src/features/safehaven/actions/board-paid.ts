"use server";
import { after, runDoor } from "@core/data/rows";
import { id, LOST, say, type FormResult } from "@core/forms/read";

export async function boardPaid(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id");
  return row ? after(await runDoor("safe_board_paid", { p_retiree: row }), "Paid. It's due again next month.", "/rescue/retired") : say(false, LOST);
}
