"use server";
import { after, runDoor } from "@core/data/rows";
import { id, LOST, say, type FormResult } from "@core/forms/read";

export async function takeBack(_: FormResult, f: FormData): Promise<FormResult> {
  const a = id(f, "id");
  return a ? after(await runDoor("safe_agreement_back", { p_agreement: a }), "Taken back.", "/rescue/office", "/rescue/office/[id]") : say(false, LOST);
}
