"use server";
import { TEXT } from "../config/limits";
import { id, text, refuse, type Result } from "../domain/form";
import { act } from "../services/act";

const MISSING = "That watch wasn't found.";
export async function raiseAlarm(_: Result, f: FormData): Promise<Result> {
  const breeding = id(f, "breeding");
  return breeding ? act("foal_alarm_raise", { p_breeding: breeding, p_note: text(f, "note", TEXT.alarm) }, "Everyone on her watch was told.") : refuse(MISSING);
}
