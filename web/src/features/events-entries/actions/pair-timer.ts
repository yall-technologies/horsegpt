"use server";
import { revalidatePath } from "next/cache";
import { change } from "../data/call";
import { id, LOST, say, text, TEXT, type FormResult } from "../domain/form";
import { OFFICE_PAGE } from "../domain/timer-reads";

export type PairResult = (NonNullable<FormResult> & { key?: string }) | null;

/** The key comes back to this one screen and is not kept anywhere in readable form. */
export async function pairTimerAction(_: PairResult, f: FormData): Promise<PairResult> {
  const event = id(f, "event"), name = text(f, "name", TEXT.short);
  if (!event) return say(false, LOST);
  if (!name) return say(false, "Give the timer a name.");
  const r = await change<string>("timer_pair", { p_event: event, p_name: name, p_arena: text(f, "arena", TEXT.short) || null, p_class: id(f, "class") });
  if (!r.ok) return say(false, r.error);
  revalidatePath(OFFICE_PAGE, "page");
  return { ok: true, message: "Timer paired.", key: r.id };
}
