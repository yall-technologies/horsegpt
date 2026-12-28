"use server";
import { send, told } from "@core/desk/call";
import { id, text } from "@core/desk/form";
import { STALE, type DeskResult } from "@core/desk/result";

export async function answerConsent(_: DeskResult, f: FormData): Promise<DeskResult> {
  const consent = id(f, "consent"), answer = text(f, "answer");
  if (!consent || (answer !== "yes" && answer !== "no")) return STALE;
  const r = await send<number>("pro_consent_answer", { p_consent: consent, p_yes: answer === "yes" });
  const filed = r.ok ? Number(r.data) : 0;
  return told(r, answer === "no" ? (text(f, "was") === "yes" ? "Stopped. Nothing new is added. What is already on your horse stays." : "You said no. Nothing was added.") : filed === 1 ? "You said yes. 1 visit is on your horse now." : `You said yes. ${filed} visits are on your horse now.`, "/pro/records");
}
