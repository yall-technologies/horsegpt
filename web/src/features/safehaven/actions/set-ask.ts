"use server";
import { after, saveRow } from "@core/data/rows";
import { id, LOST, pick, say, type FormResult } from "@core/forms/read";
import { ASK, keysOf } from "../config/limits";

export async function setAsk(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id"), status = pick(f, "status", keysOf(ASK));
  return row && status ? after(await saveRow("safehaven_help", row, { status }), "Saved.", "/rescue/help") : say(false, LOST);
}
