"use server";
import { id, refuse, type Result } from "../domain/form";
import { act } from "../services/act";

const MISSING = "That watch wasn't found.";
export async function takeAlarm(_: Result, f: FormData): Promise<Result> {
  const alarm = id(f, "alarm");
  return alarm ? act("foal_alarm_take", { p_alarm: alarm }, "You're on it. Everyone was told.") : refuse(MISSING);
}
