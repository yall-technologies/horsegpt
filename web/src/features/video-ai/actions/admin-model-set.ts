"use server";
import { revalidatePath } from "next/cache";
import { adminGate } from "../services/admin-gate";
import { runWrite, type Written } from "../services/run-write";
import { UUID, str } from "../domain/form";

const LICENCE_MAX = 80;
const PROOF_MAX = 2000;

/** Saves a video model's licence, proof, cleared and on. */
export async function setModelAction(f: FormData): Promise<Written<null>> {
  const gate = await adminGate(f);
  if (!gate.ok) return gate;
  const id = str(f, "id"), licence = str(f, "licence", LICENCE_MAX);
  if (!UUID.test(id) || !licence) return { ok: false, error: "Write the licence's name." };
  const r = await runWrite<null>("admin_video_model_set", {
    p_id: id, p_licence: licence, p_proof: str(f, "proof", PROOF_MAX), p_cleared: f.get("cleared") === "on", p_enabled: f.get("enabled") === "on", p_reason: gate.reason,
  });
  if (r.ok) revalidatePath("/admin/video");
  return r;
}
