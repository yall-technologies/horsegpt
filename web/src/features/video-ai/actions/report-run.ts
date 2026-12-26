"use server";
import { runWrite } from "../services/run-write";
import { UUID, str, type FormResult } from "../domain/form";

const NOTE_MAX = 1000;
export async function reportRunAction(_: FormResult, f: FormData): Promise<FormResult> {
  const logId = str(f, "log");
  if (!UUID.test(logId)) return { ok: false, message: "That run isn't available to you." };
  const r = await runWrite<string>("video_run_report", { p_log: logId, p_reason: str(f, "reason"), p_note: str(f, "note", NOTE_MAX) || null });
  return r.ok ? { ok: true, message: "Thank you. Staff will look at it. The rider isn't told who reported it." } : { ok: false, message: r.error };
}
