"use server";
import { day, id, LOST, say, text, type FormResult } from "@core/forms/read";
import { FIELD } from "../config/limits";
import { after, change } from "../data/call";

export async function missStop(_: FormResult, f: FormData): Promise<FormResult> {
  const stop = id(f, "stop");
  return stop ? after(await change("store_stop_missed", { p_stop: stop, p_why: text(f, "why", FIELD.address) }), "The buyer was told. It's back in the pile for another day.") : say(false, LOST);
}
