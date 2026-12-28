"use server";
import { revalidatePath } from "next/cache";
import { adminGate } from "../services/admin-gate";
import { runWrite, type Written } from "../services/run-write";
import { UUID, str } from "../domain/form";

/** Puts back a run that staff took down. */
export async function unhideRunAction(f: FormData): Promise<Written<null>> {
  const gate = await adminGate(f);
  if (!gate.ok) return gate;
  const log = str(f, "run");
  if (!UUID.test(log)) return { ok: false, error: "That run is gone. Reload the page." };
  const r = await runWrite<null>("admin_video_run_unhide", { p_log: log, p_reason: gate.reason });
  if (r.ok) revalidatePath("/admin/video");
  return r;
}
