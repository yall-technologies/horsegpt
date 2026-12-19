"use server";
import { supabaseServer } from "@core/supabase/server";
import { REPORT_REASONS } from "@features/trust-safety";
import type { FormState } from "../domain/form-state";
import { isUuid } from "../domain/is-uuid";

const ERRORS: [string, string][] = [
  ["HG_REPORT_LIMIT", "You've sent 10 reports today. You can send more tomorrow, or email support@horsegpt.com."],
  ["HG_OWN_ITEM", "You can't report your own message."],
  ["HG_NOT_FOUND", "That's no longer here, so there's nothing to report."],
];

// Report a message or the member who sent it to Trust and Safety's admin queue (report_item; reasons from its door).
export async function reportMessageAction(_: FormState, form: FormData): Promise<FormState> {
  const kind = String(form.get("kind") ?? "");
  const id = String(form.get("id") ?? "");
  const reason = String(form.get("reason") ?? "");
  const note = String(form.get("note") ?? "").trim();
  if (!["message", "member"].includes(kind) || !isUuid(id)) return { error: "That couldn't be reported. Reload the page and try again." };
  if (!REPORT_REASONS.some(([v]) => v === reason)) return { error: "Pick a reason from the list." };
  try {
    const sb = await supabaseServer();
    const { error } = await sb.rpc("report_item", { p_kind: kind, p_id: id, p_reason: reason, p_note: note || null });
    if (error) return { error: ERRORS.find(([code]) => error.message.includes(code))?.[1] ?? "The report didn't send. Try again." };
  } catch {
    return { error: "The report didn't send. Check your signal and try again." };
  }
  return { done: true };
}
