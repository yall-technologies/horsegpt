"use server";
import { change } from "../data/call";
import { after } from "../services/after";
import { id, say, type FormResult } from "../domain/form";

export async function dropOutsideAction(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id");
  return row ? after(await change("outside_entry_drop", { p_id: row }), "Taken off your list.", "/events/mine") : say(false, "That entry wasn't found.");
}
