"use server";
import { supabaseServer } from "@core/supabase/server";
import { REPORT_REASONS } from "../config/report-reasons";
import { isUuid } from "../domain/is-uuid";
import type { ReportState } from "../domain/report-state";

const BARE_1000 = 1000;
const ERRORS: [string, string][] = [
  ["HG_REPORT_LIMIT", "You've sent all the reports you can today. You can send more tomorrow, or email support@horsegpt.com."],
  ["HG_OWN_ITEM", "You can't report your own page, horse or profile."],
];

/** Report a page, horse or member to the admin queue. */
export async function reportItem(_: ReportState, form: FormData): Promise<ReportState> {
  const kind = String(form.get("kind") ?? "");
  const id = String(form.get("id") ?? "");
  const reason = String(form.get("reason") ?? "");
  const note = String(form.get("note") ?? "").trim().slice(0, BARE_1000);
  if (!["profile", "animal", "member"].includes(kind) || !isUuid(id)) return { error: "That couldn't be reported. Reload the page and try again." };
  if (!REPORT_REASONS.some(([v]) => v === reason)) return { error: "Pick a reason from the list." };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("report_item", { p_kind: kind, p_id: id, p_reason: reason, p_note: note || null });
  if (!error) return { sent: true };
  return { error: ERRORS.find(([code]) => error.message.includes(code))?.[1] ?? "The report didn't send. Try again." };
}
