"use server";
import { id, LOST, say, type FormResult } from "@core/forms/read";
import { after, change } from "../data/call";

export async function dropRepeat(_: FormResult, f: FormData): Promise<FormResult> {
  const repeat = id(f, "repeat");
  return repeat ? after(await change("store_repeat_drop", { p_repeat: repeat }), "Removed.") : say(false, LOST);
}
