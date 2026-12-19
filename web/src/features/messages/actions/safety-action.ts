"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { REPORT_REASONS } from "@features/trust-safety";
import { isUuid } from "../domain/is-uuid";
import { safetyTool } from "../services/safety-tool";

const NOTE_MAX = 1000; // matches Trust and Safety's report note

// Safety forms: Block and report (one tap; back to the inbox) and my location notice choice in settings.
export async function safetyAction(form: FormData) {
  const tool = String(form.get("tool") ?? "");
  if (tool === "notice") {
    await safetyTool("notice", { on: form.get("on") === "1" });
    revalidatePath("/messages/settings");
    return;
  }
  const user = String(form.get("user") ?? "");
  const reason = String(form.get("reason") ?? "");
  if (tool !== "block_report" || !isUuid(user) || !REPORT_REASONS.some(([v]) => v === reason)) return;
  const r = await safetyTool("block_report", { user, reason, note: String(form.get("note") ?? "").trim().slice(0, NOTE_MAX) || null });
  revalidatePath("/messages", "layout");
  if (r.ok) redirect("/messages?blocked=1");
}
