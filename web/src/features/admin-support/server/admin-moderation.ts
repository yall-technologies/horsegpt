import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { isMissing, loadRows } from "@core/data/safe";

// Admin moderation queue: content reports, decisions and the decision log.
//
// Uses what exists today (migration 20261216010000_horsegpt_day_one_tracks.sql):
//   admin_reports(p_status text) -> id, target_kind, target_id, target_label, target_href, target_hidden, reason, note,
//       reporter_name, owner_name, status, created_at, resolved_at, same_target_open
//   admin_resolve_report(p_report uuid, p_action 'hide'|'no_action', p_note text) -> int (closes every open report on
//       the same item, one report_actions row each)
//   admin_report_log(p_limit int) -> acted_at, action, note, admin_name, target_kind, target_label, reason
// Assumed backend (NEW): admin_resolve_report also writes one audit_log row (see lib/data/admin.ts).

export type ReportStatus = "open" | "hidden" | "no_action";
export type QueueRow = {
  id: string; target_kind: "profile" | "animal" | "member" | string; target_id: string; target_label: string; target_href: string | null;
  target_hidden: boolean; reason: string; note: string | null; reporter_name: string; owner_name: string; status: ReportStatus;
  created_at: string; resolved_at: string | null; same_target_open: number;
};
export type LogRow = { acted_at: string; action: string; note: string | null; admin_name: string; target_kind: string; target_label: string; reason: string };

export async function reportQueue(status: ReportStatus) {
  const sb = await supabaseServer();
  const r = await loadRows<QueueRow>(sb.rpc("admin_reports", { p_status: status }));
  // A barn team's message has no name in the queue; its words show under it like any private message.
  return { ...r, rows: r.rows.map((q) => (q.target_kind === "group_message" && q.target_label === "Removed" ? { ...q, target_label: "Barn chat message" } : q)) };
}

export async function reportLog(limit = 100) {
  const sb = await supabaseServer();
  return loadRows<LogRow>(sb.rpc("admin_report_log", { p_limit: limit }));
}

export async function resolveReport(id: string, action: "hide" | "no_action", note: string): Promise<{ ok: true; closed: number } | { ok: false; error: string }> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("admin_resolve_report", { p_report: id, p_action: action, p_note: note });
  if (!error) return { ok: true, closed: Number(data ?? 1) };
  if (/HG_NOT_OPEN/.test(error.message ?? "")) return { ok: false, error: "Another admin already decided this report." };
  if (isMissing(error)) return { ok: false, error: "Deciding reports isn't switched on yet." };
  return { ok: false, error: "That didn't save. Nothing changed. Try again." };
}

// The words of a reported private item (a direct message, group chat message, Meet card or barn announcement),
// which the queue can't show by link. Admins only (the database checks). Null when there is nothing to show.
const GROUP_KINDS = new Set(["group_message", "meet_profile", "barn_announcement", "group_post"]);
export async function reportedBody(r: { id: string; target_kind: string }): Promise<{ author: string; body: string; hidden: boolean } | null> {
  if (r.target_kind !== "message" && !GROUP_KINDS.has(r.target_kind)) return null;
  const sb = await supabaseServer();
  if (r.target_kind === "message") {
    const got = await loadRows<{ sender_name: string; body: string; hidden: boolean }>(sb.rpc("admin_reported_message", { p_report: r.id }));
    const m = got.rows[0];
    return m ? { author: m.sender_name, body: m.body, hidden: m.hidden } : null;
  }
  const got = await loadRows<{ author_name: string; body: string; hidden: boolean }>(sb.rpc("admin_reported_group_item", { p_report: r.id }));
  const m = got.rows[0];
  return m ? { author: m.author_name, body: m.body, hidden: m.hidden } : null;
}
