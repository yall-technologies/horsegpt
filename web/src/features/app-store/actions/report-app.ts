"use server";
import type { ReportReason } from "../domain/made-words";
import { appCall } from "../services/app-call";

/** Tells staff about a member-made app or a review. */
export async function reportApp(kind: "review" | "mini_app", id: string, reason: ReportReason, note: string) {
  return appCall("app_report", { p_kind: kind, p_id: id, p_reason: reason, p_note: note.trim() || null });
}
