"use server";
import { send } from "../data/call";
import { isAskReason } from "../domain/asks";
import type { ActionResult } from "../domain/result";
import { showAgain } from "../services/show-again";

/** Asks a horse's owner to show its health records. */
export async function sendAskAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  const horse = String(f.get("horse") ?? ""), why = f.get("why");
  if (!isAskReason(why)) return { ok: false, message: "Pick why you want to see them." };
  const sent = await send("health_ask", { p_animal: horse, p_why: why }, "That's all the asks for today. Try again tomorrow.");
  if (!sent.ok) return { ok: false, message: sent.error };
  await showAgain(horse);
  return { ok: true, message: "Sent. We'll tell you when the owner answers." };
}
