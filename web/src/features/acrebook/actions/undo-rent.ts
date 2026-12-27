"use server";
import { after, saveRow } from "@core/data/rows";
import { id, LOST, say, type FormResult } from "@core/forms/read";

/** A payment marked by mistake goes back to unpaid. What went to Money stays there for the member to look at. */
export async function undoRent(_: FormResult, f: FormData): Promise<FormResult> {
  const rent = id(f, "id");
  if (!rent) return say(false, LOST);
  return after(await saveRow("acrebook_rents", rent, { paid_on: null, paid_cents: null, paid_how: "" }), "It's unpaid again. If you added it to Money, take it out there too.", "/acres", "/acres/[id]");
}
