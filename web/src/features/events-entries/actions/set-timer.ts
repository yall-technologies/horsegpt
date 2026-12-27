"use server";
import { revalidatePath } from "next/cache";
import { change } from "../data/call";
import { after } from "../services/after";
import { id, LOST, say, type FormResult } from "../domain/form";
import { OFFICE_PAGE } from "../domain/timer-reads";

export async function setTimerAction(_: FormResult, f: FormData): Promise<FormResult> {
  const timer = id(f, "timer"), stop = f.get("stop") === "1";
  if (!timer) return say(false, LOST);
  const r = await change("timer_set", { p_timer: timer, p_class: stop ? null : id(f, "class"), p_stop: stop });
  if (r.ok) revalidatePath(OFFICE_PAGE, "page");
  return after(r, stop ? "That timer is off." : "Saved the class for this timer.");
}
