import "server-only";
import { notFound } from "next/navigation";
import { getMe, supabaseServer, type Me } from "@/lib/supabase/server";
import { isMissing, loadRows, type Loaded } from "./safe";

// Admin: the signed-in admin check, overview counts, members, invites and the audit log.
// Every read returns { rows, state }: "missing" when the table or function isn't built yet (screens show
// "not switched on yet"), "error" when it exists but failed. Counts are real counts or nothing: never made up.
//
// Uses what exists today (migrations 2026-12-15/16):
//   accounts, admins, is_admin(), invite_links, invite_list(p_search), invite_chain(p_user), revoke_invite(p_id),
//   admin_correct_inviter(p_user, p_new_inviter, p_reason), inviter_corrections, reports, admin_report_log(p_limit),
//   answer_test_runs, knowledge_sources
//
// Assumed backend (NEW, not built yet; the database thread owns it):
//   admin_members(p_search text, p_status text) -> table (user_id uuid, member_no bigint, first_name text, last_name text,
//       email text, status text, created_at timestamptz, invited_by_name text, invites_made int, reports_against int)
//       Admins only. Email comes from auth.users. Until it exists the list reads accounts directly (no email).
//   admin_set_member_status(p_user uuid, p_status text 'active'|'frozen'|'banned', p_reason text 5..500) -> void
//       Admins only; security definer; writes audit_log in the same step; a frozen or banned member is signed out
//       and any paid plan is cancelled (ADM-07).
//   audit_log (actor uuid, action text, target_kind text, target_id text, target_label text, reason text,
//       before jsonb, after jsonb, at timestamptz) append-only, admins read; and
//   admin_audit_log(p_limit int, p_action text default null) -> table (at, actor_name, action, target_kind,
//       target_label, reason, before jsonb, after jsonb). Until it exists the log is built from
//       report_actions (admin_report_log) and inviter_corrections.
//   support_tickets, data_requests (see lib/data/support.ts) and admin_ai_usage (see lib/data/admin-quality.ts)
//       feed the overview tiles.

export async function requireAdmin(): Promise<Me> {
  const me = await getMe();
  if (!me?.isAdmin) notFound();
  return me;
}

// For server actions: never throws a 404 page, just says no.
export async function isAdminNow(): Promise<boolean> {
  const me = await getMe();
  return Boolean(me?.isAdmin);
}

export type Count = { n: number | null; state: Loaded<unknown>["state"] };

type CountQuery = PromiseLike<{ count: number | null; error: { code?: string; message?: string } | null }>;
async function count(q: CountQuery): Promise<Count> {
  try {
    const { count: n, error } = await q;
    if (error) return { n: null, state: isMissing(error) ? "missing" : "error" };
    return { n: n ?? 0, state: "ok" };
  } catch {
    return { n: null, state: "error" };
  }
}

export type Overview = {
  members: Count; newThisWeek: Count; onHold: Count;
  invitesMade: Count; invitesUsed: Count; invitesOpen: Count;
  openReports: Count; openTickets: Count; openDataRequests: Count;
  knowledge: Count;
  lastRun: { state: Loaded<unknown>["state"]; run: { id: string; started_at: string; passed: number | null; total: number | null; model: string | null } | null };
};

export async function adminOverview(): Promise<Overview> {
  const sb = await supabaseServer();
  const week = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const head = { count: "exact" as const, head: true };
  const [members, newThisWeek, onHold, invitesMade, invitesUsed, invitesOpen, openReports, openTickets, openDataRequests, knowledge, runs] =
    await Promise.all([
      count(sb.from("accounts").select("user_id", head)),
      count(sb.from("accounts").select("user_id", head).gte("created_at", week)),
      count(sb.from("accounts").select("user_id", head).neq("status", "active")),
      count(sb.from("invite_links").select("id", head)),
      count(sb.from("invite_links").select("id", head).not("used_at", "is", null)),
      count(sb.from("invite_links").select("id", head).is("used_at", null).is("revoked_at", null).gt("expires_at", new Date().toISOString())),
      count(sb.from("reports").select("id", head).eq("status", "open")),
      count(sb.from("support_tickets").select("id", head).in("status", ["open", "waiting"])),
      count(sb.from("data_requests").select("id", head).in("status", ["open", "in_progress"])),
      count(sb.from("knowledge_sources").select("id", head)),
      loadRows<{ id: string; started_at: string; passed: number | null; total: number | null; model: string | null }>(
        sb.from("answer_test_runs").select("id,started_at,passed,total,model").not("finished_at", "is", null).order("started_at", { ascending: false }).limit(1)),
    ]);
  return { members, newThisWeek, onHold, invitesMade, invitesUsed, invitesOpen, openReports, openTickets, openDataRequests, knowledge,
    lastRun: { state: runs.state, run: runs.rows[0] ?? null } };
}

// ---------------------------------------------------------------- members
export type MemberStatus = "active" | "frozen" | "banned";
export type MemberRow = {
  user_id: string; member_no: number; first_name: string; last_name: string; email: string | null; status: MemberStatus;
  created_at: string; invited_by_name: string | null; invites_made: number | null; reports_against: number | null;
};

export async function listMembers(search: string, status: string): Promise<Loaded<MemberRow> & { withEmail: boolean }> {
  const sb = await supabaseServer();
  const q = search.trim().slice(0, 80);
  const st = ["active", "frozen", "banned"].includes(status) ? status : null;
  const viaRpc = await loadRows<MemberRow>(sb.rpc("admin_members", { p_search: q || null, p_status: st }));
  if (viaRpc.state !== "missing") return { ...viaRpc, withEmail: true };
  // Fallback: accounts only (admins can read them). Search by name or member number.
  let query = sb.from("accounts").select("user_id,member_no,first_name,last_name,status,created_at").order("created_at", { ascending: false }).limit(200);
  if (st) query = query.eq("status", st);
  const num = /^#?(\d{1,12})$/.exec(q);
  if (num) query = query.eq("member_no", Number(num[1]));
  else if (q) {
    const safe = q.replace(/[%,()*\\]/g, " ").trim();
    if (safe) query = query.or(`first_name.ilike.*${safe}*,last_name.ilike.*${safe}*`);
  }
  const res = await loadRows<Omit<MemberRow, "email" | "invited_by_name" | "invites_made" | "reports_against">>(query);
  return { state: res.state, withEmail: false, rows: res.rows.map((r) => ({ ...r, email: null, invited_by_name: null, invites_made: null, reports_against: null })) };
}

export type MemberDetail = {
  account: { user_id: string; member_no: number; first_name: string; last_name: string; status: MemberStatus; created_at: string;
    city: string | null; residence_state: string | null; roles: string[] | null; invited_by: string | null; setup_done_at: string | null } | null;
  state: Loaded<unknown>["state"];
};

export async function getMember(memberNo: number): Promise<MemberDetail> {
  const sb = await supabaseServer();
  const res = await loadRows<NonNullable<MemberDetail["account"]>>(
    sb.from("accounts").select("user_id,member_no,first_name,last_name,status,created_at,city,residence_state,roles,invited_by,setup_done_at")
      .eq("member_no", memberNo).limit(1));
  return { account: res.rows[0] ?? null, state: res.state };
}

export type ChainRow = { depth: number; user_id: string; member_no: number; display_name: string; joined_at: string };
export async function inviteChain(userId: string) {
  const sb = await supabaseServer();
  return loadRows<ChainRow>(sb.rpc("invite_chain", { p_user: userId }));
}

export type InviteMade = { id: string; created_at: string; used_at: string | null; revoked_at: string | null; expires_at: string; used_by: string | null; label: string | null };
export async function invitesMadeBy(userId: string) {
  const sb = await supabaseServer();
  return loadRows<InviteMade>(sb.from("invite_links").select("id,created_at,used_at,revoked_at,expires_at,used_by,label")
    .eq("created_by", userId).order("created_at", { ascending: false }).limit(100));
}

export type ReportAbout = { id: string; target_kind: string; reason: string; note: string | null; status: string; created_at: string };
export async function reportsAbout(userId: string) {
  const sb = await supabaseServer();
  return loadRows<ReportAbout>(sb.from("reports").select("id,target_kind,reason,note,status,created_at")
    .eq("target_owner", userId).order("created_at", { ascending: false }).limit(50));
}
export async function reportsBy(userId: string) {
  const sb = await supabaseServer();
  return loadRows<ReportAbout>(sb.from("reports").select("id,target_kind,reason,note,status,created_at")
    .eq("reporter", userId).order("created_at", { ascending: false }).limit(50));
}

// Names and numbers for a set of members (for "who used this invite", "who added this").
export async function memberNames(ids: (string | null | undefined)[]) {
  const list = [...new Set(ids.filter((x): x is string => Boolean(x)))].slice(0, 500);
  const map = new Map<string, { name: string; member_no: number }>();
  if (!list.length) return map;
  const sb = await supabaseServer();
  const res = await loadRows<{ user_id: string; first_name: string; last_name: string; member_no: number }>(
    sb.from("accounts").select("user_id,first_name,last_name,member_no").in("user_id", list));
  for (const r of res.rows) map.set(r.user_id, { name: `${r.first_name} ${r.last_name}`, member_no: r.member_no });
  return map;
}

export async function memberIdByNo(no: number): Promise<string | null> {
  const sb = await supabaseServer();
  const res = await loadRows<{ user_id: string }>(sb.from("accounts").select("user_id").eq("member_no", no).limit(1));
  return res.rows[0]?.user_id ?? null;
}

export type Write = { ok: true } | { ok: false; error: string };
const plainError = (e: { code?: string; message?: string }, notBuilt: string): Write =>
  ({ ok: false, error: isMissing(e) ? notBuilt : "That didn't save. Nothing changed. Try again." });

export async function setMemberStatus(userId: string, status: MemberStatus, reason: string): Promise<Write> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("admin_set_member_status", { p_user: userId, p_status: status, p_reason: reason });
  return error ? plainError(error, "Putting accounts on hold isn't switched on yet. Nothing changed.") : { ok: true };
}

export async function correctInviter(userId: string, newInviter: string | null, reason: string): Promise<Write> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("admin_correct_inviter", { p_user: userId, p_new_inviter: newInviter, p_reason: reason });
  if (!error) return { ok: true };
  if (/loop/i.test(error.message ?? "")) return { ok: false, error: "That would make a loop in the invite chain. Nothing changed." };
  return plainError(error, "Correcting an inviter isn't switched on yet.");
}

// ---------------------------------------------------------------- invites
export type InviteRow = {
  id: string; code: string; email: string | null; label: string | null; channel: string; inviter_id: string | null; inviter_name: string;
  created_at: string; sent_at: string | null; opened_at: string | null; used_at: string | null; used_by: string | null;
  revoked_at: string | null; expires_at: string; status: "ok" | "used" | "expired" | "revoked" | string;
};
export async function listInvites(search: string) {
  const sb = await supabaseServer();
  return loadRows<InviteRow>(sb.rpc("invite_list", { p_search: search.trim().slice(0, 80) || null }));
}

// ---------------------------------------------------------------- audit log
export type AuditRow = { at: string; actor_name: string; action: string; target_kind: string | null; target_label: string | null; reason: string | null;
  before: unknown; after: unknown };

export async function auditLog(action: string | null): Promise<Loaded<AuditRow> & { partial: boolean }> {
  const sb = await supabaseServer();
  const full = await loadRows<AuditRow>(sb.rpc("admin_audit_log", { p_limit: 300, p_action: action }));
  if (full.state !== "missing") return { ...full, partial: false };
  // Until audit_log exists: report decisions and inviter corrections, which are logged today.
  const [reports, corrections] = await Promise.all([
    loadRows<{ acted_at: string; action: string; note: string | null; admin_name: string; target_kind: string; target_label: string; reason: string }>(
      sb.rpc("admin_report_log", { p_limit: 300 })),
    loadRows<{ user_id: string; old_inviter: string | null; new_inviter: string | null; reason: string; corrected_by: string | null; corrected_at: string }>(
      sb.from("inviter_corrections").select("user_id,old_inviter,new_inviter,reason,corrected_by,corrected_at").order("corrected_at", { ascending: false }).limit(300)),
  ]);
  const names = await memberNames(corrections.rows.flatMap((c) => [c.user_id, c.old_inviter, c.new_inviter, c.corrected_by]));
  const nm = (id: string | null) => (id ? names.get(id)?.name ?? "Removed member" : "Nobody");
  const rows: AuditRow[] = [
    ...reports.rows.map((r) => ({ at: r.acted_at, actor_name: r.admin_name, action: r.action === "hide" ? "report_hide" : "report_no_action",
      target_kind: r.target_kind, target_label: r.target_label, reason: r.note, before: null, after: null })),
    ...corrections.rows.map((c) => ({ at: c.corrected_at, actor_name: nm(c.corrected_by), action: "inviter_corrected", target_kind: "member",
      target_label: nm(c.user_id), reason: c.reason, before: nm(c.old_inviter), after: nm(c.new_inviter) })),
  ].filter((r) => !action || r.action.startsWith(action)).sort((a, b) => b.at.localeCompare(a.at));
  const state = reports.state === "error" || corrections.state === "error" ? "error" : "ok";
  return { rows, state, partial: true };
}
