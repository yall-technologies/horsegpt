"use server";
import { revalidatePath } from "next/cache";
import { adminGate } from "../services/admin-gate";
import { runWrite, type Written } from "../services/run-write";
import { UUID, str } from "../domain/form";

/** Says yes or no to a claim on a clip. The member is told. */
export async function answerClaimAction(f: FormData): Promise<Written<null>> {
  const gate = await adminGate(f);
  if (!gate.ok) return gate;
  const clip = str(f, "clip"), answer = str(f, "answer");
  if (!UUID.test(clip) || (answer !== "yes" && answer !== "no")) return { ok: false, error: "Pick Yes or No." };
  const r = await runWrite<null>("admin_video_claim_answer", { p_clip: clip, p_yes: answer === "yes", p_reason: gate.reason });
  if (r.ok) revalidatePath("/admin/video");
  return r;
}
