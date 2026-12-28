"use server";
import { id, refuse, type Result } from "../domain/form";
import { act } from "../services/act";

const ENDS: Record<string, string> = { foaled: "Alarm over: she foaled. Record the foaling next.", false_alarm: "False alarm. Everyone was told.", still_watching: "Alarm over. The watch goes on." };
export async function endAlarm(_: Result, f: FormData): Promise<Result> {
  const alarm = id(f, "alarm"), as = String(f.get("as") ?? "");
  return alarm && ENDS[as] ? act("foal_alarm_end", { p_alarm: alarm, p_as: as }, ENDS[as]) : refuse("Pick how it ended.");
}
