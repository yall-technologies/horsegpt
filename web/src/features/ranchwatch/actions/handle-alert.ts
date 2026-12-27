"use server";
import { after, runDoor } from "@core/data/rows";
import { id, LOST, say, text, type FormResult } from "@core/forms/read";
import { FIELD } from "../config/limits";

export async function handleAlert(_: FormResult, f: FormData): Promise<FormResult> {
  const alert = id(f, "id");
  if (!alert) return say(false, LOST);
  return after(await runDoor("ranch_alert_handle", { p_alert: alert, p_note: text(f, "note", FIELD.handled) }), "Marked handled.", "/ranch/watch", "/ranch/watch/[id]");
}
