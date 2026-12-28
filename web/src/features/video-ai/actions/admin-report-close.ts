"use server";
import { revalidatePath } from "next/cache";
import { adminGate } from "../services/admin-gate";
import { runWrite, type Written } from "../services/run-write";
import { UUID, str } from "../domain/form";

/** Answers a report: leave the run up, or take it down. */
export async function closeReportAction(f: FormData): Promise<Written<null>> {
  const gate = await adminGate(f);
  if (!gate.ok) return gate;
  const report = str(f, "report"), answer = str(f, "answer");
  if (!UUID.test(report) || (answer !== "up" && answer !== "down")) return { ok: false, error: "Pick Leave up or Take down." };
  const r = await runWrite<null>("admin_video_report_close", { p_report: report, p_hide: answer === "down", p_reason: gate.reason });
  if (r.ok) revalidatePath("/admin/video");
  return r;
}
