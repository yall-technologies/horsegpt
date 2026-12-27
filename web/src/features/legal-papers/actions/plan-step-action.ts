"use server";
import { redirect } from "next/navigation";
import { change } from "../data/call";
import { id as idIn, LOST, say, seenAt, type FormResult } from "../domain/form";
import { after } from "../services/after";

/** One-tap steps on a care plan: stop sharing, answer yes or no, delete. */
export async function planStepAction(_: FormResult, f: FormData): Promise<FormResult> {
  const plan = idIn(f, "plan"), step = String(f.get("step"));
  if (!plan) return say(false, LOST);
  if (step === "unshare") return after(await change("care_plan_unshare", { p_plan: plan }), "No longer shared.");
  if (step === "yes") return after(await change("care_plan_answer", { p_plan: plan, p_yes: true, p_seen: seenAt(f) }), "You said yes. They were told.");
  if (step !== "no" && step !== "drop") return say(false, LOST);
  const r = step === "no" ? await change("care_plan_answer", { p_plan: plan, p_yes: false }) : await change("care_plan_drop", { p_plan: plan });
  const said = after(r, "");
  if (r.ok) redirect("/deal-papers/care-plans");
  return said;
}
