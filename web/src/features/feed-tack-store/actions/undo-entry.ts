"use server";
import { id, LOST, say, type FormResult } from "@core/forms/read";
import { after, change } from "../data/call";

export async function undoEntry(_: FormResult, f: FormData): Promise<FormResult> {
  const entry = id(f, "entry");
  return entry ? after(await change("store_entry_undo", { p_entry: entry }), "Taken back.") : say(false, LOST);
}
