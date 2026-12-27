"use server";
import { after, dropRow } from "@core/data/rows";
import { id, LOST, say, type FormResult } from "@core/forms/read";

export async function removeShare(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id");
  return row ? after(await dropRow("open_ag_circle_items", row), "Removed.", "/knowledge/open-ag/circles/[id]") : say(false, LOST);
}
