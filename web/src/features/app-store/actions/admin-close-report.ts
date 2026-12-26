"use server";
import type { StudioFormState } from "@features/admin-studio";
import { adminCall } from "../services/admin-call";

export async function adminCloseReport(_: StudioFormState, f: FormData): Promise<StudioFormState> {
  const hide = f.get("hide") === "true";
  const r = await adminCall("admin_app_report_close", {
    p_report: String(f.get("report") ?? ""), p_hide: hide, p_reason: String(f.get("reason") ?? "").trim(),
  }, "made");
  if (!r.ok) return { error: r.error };
  return { done: hide ? "Hidden. The report is closed." : "Left as it is. The report is closed." };
}
