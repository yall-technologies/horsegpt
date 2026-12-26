"use server";
import type { ReportReason } from "../domain/made-words";
import { appCall } from "../services/app-call";

export async function reportMadeApp(id: string, reason: ReportReason, note: string) {
  return appCall("app_report", { p_kind: "mini_app", p_id: id, p_reason: reason, p_note: note.trim() || null });
}
