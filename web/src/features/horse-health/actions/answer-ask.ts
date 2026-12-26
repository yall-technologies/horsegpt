"use server";
import { daysWords } from "@/lib/number-list";
import { send } from "../data/call";
import type { ActionResult } from "../domain/result";
import { showAgain } from "../services/show-again";

/** The owner's yes, for as long as they picked, or their no. */
export async function answerAskAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  const yes = f.get("answer") !== "no", days = Number(f.get("days")) || null;
  const sent = await send("health_ask_answer", { p_id: String(f.get("id") ?? ""), p_yes: yes, p_days: yes ? days : null });
  if (!sent.ok) return { ok: false, message: sent.error };
  await showAgain(String(f.get("horse") ?? ""));
  return { ok: true, message: yes ? `They can see the health records for ${daysWords(days ?? 0)}. You can stop it any time under Share with vet or farrier.` : "You said no. They were told." };
}
