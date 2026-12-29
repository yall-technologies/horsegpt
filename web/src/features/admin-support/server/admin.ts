import "server-only";
import { notFound } from "next/navigation";
import { liveNumbers } from "@core/policy/live";
import { getMe, supabaseServer, type Me } from "@core/supabase/server";
import { isMissing, loadRows, type Loaded } from "@core/data/safe";

// Admin: the signed-in admin check, overview counts, members, invites and the audit log.
// Every read returns { rows, state }: "missing" when the table or function isn't built yet (screens show
// "not switched on yet"), "error" when it exists but failed. Counts are real counts or nothing: never made up.
//
// Real backend (migrations 20261215* to 20261216150000_horsegpt_billing_admin.sql):
//   accounts, admins, is_admin(), invite_links, invite_list(p_search), invite_chain(p_user), revoke_invite(p_id),
//   admin_correct_inviter(p_user, p_new_inviter, p_reason), inviter_corrections, reports, report_actions,
//   admin_report_log(p_limit), answer_test_runs, knowledge_sources, support_tickets, data_requests,
//   admin_find_members(p_q, p_status, p_limit, p_offset) -> (user_id, member_no, first_name, last_name, email, status, plan_slug, created_at,
//       invited_by, invited_by_name, invites_made, reports_against, total_count) (migration 20261216230000_horsegpt_screen_gaps.sql),
//   admin_set_member_status(p_user, p_status 'active'|'frozen'|'banned', p_reason >= 5 chars) -> int (queued cancels;
//       writes audit_log 'member.freeze' | 'member.unfreeze' | 'member.ban'),
//   admin_audit_log(p_action prefix, p_actor, p_limit) -> (id, at, actor, actor_name, action, target_kind, target_id,
//       before, after, reason). Triggers also log 'report.<action>', 'inviter.correct' and 'admin.<op>'.

const BARE_7 = 7;
const BARE_80 = 80;
const BARE_86_400_000 = 86_400_000;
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
  openReports: Count; openTickets: Count; openDataRequests: Count; reportedAnswers: Count;
  knowledge: Count;
  lastRun: { state: Loaded<unknown>["state"]; run: { id: string; started_at: string; passed: number | null; total: number | null; model: string | null } | null };
};

export async function adminOverview(): Promise<Overview> {
  const sb = await supabaseServer();
  const week = new Date(Date.now() - BARE_7 * BARE_86_400_000).toISOString();
  const head = { count: "exact" as const, head: true };
  const [members, newThisWeek, onHold, invitesMade, invitesUsed, invitesOpen, openReports, openTickets, openDataRequests, reportedAnswers, knowledge, runs] =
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
      count(sb.from("answer_reports").select("id", head).eq("status", "open")),
      count(sb.from("knowledge_sources").select("id", head)),
      loadRows<{ id: string; started_at: string; passed: number | null; total: number | null; model: string | null }>(
        sb.from("answer_test_runs").select("id,started_at,passed,total,model").eq("kind", "chat").eq("real_ai", true).not("finished_at", "is", null).order("started_at", { ascending: false }).limit(1)),
    ]);
  return { members, newThisWeek, onHold, invitesMade, invitesUsed, invitesOpen, openReports, openTickets, openDataRequests, reportedAnswers, knowledge,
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
  const q = search.trim().slice(0, BARE_80);
  const st = ["active", "frozen", "banned"].includes(status) ? status : null;
  // admin_find_members: name, email or member number, an optional status, newest first (200 at most).
  const res = await loadRows<MemberRow & { plan_slug: string | null; total_count: number | null }>(
    sb.rpc("admin_find_members", { p_q: q || null, p_status: st, p_limit: 200, p_offset: 0 }));
  const rows = res.rows.map(({ plan_slug: _plan, total_count: _total, ...r }) => ({ ...r, invites_made: r.invites_made == null ? null : Number(r.invites_made),
    reports_against: r.reports_against == null ? null : Number(r.reports_against), invited_by_name: r.invited_by_name?.trim() || null }));
  return { state: res.state, withEmail: true, rows };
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

type ReportRow = ReportAbout & { exact_kind: string | null };
const ABOUT = "id,target_kind,exact_kind,reason,note,status,created_at";
// An ad is saved as a post with the exact word beside it.
const exact = (r: Loaded<ReportRow>): Loaded<ReportAbout> => ({ ...r, rows: r.rows.map((x) => ({ ...x, target_kind: x.exact_kind ?? x.target_kind })) });
export type ReportAbout = { id: string; target_kind: string; reason: string; note: string | null; status: string; created_at: string };
export async function reportsAbout(userId: string) {
  const [sb, { member_reports_rows: most }] = await Promise.all([supabaseServer(), liveNumbers(["member_reports_rows"])]);
  return exact(await loadRows<ReportRow>(sb.from("reports").select(ABOUT)
    .eq("target_owner", userId).order("created_at", { ascending: false }).limit(most)));
}
export async function reportsBy(userId: string) {
  const [sb, { member_reports_rows: most }] = await Promise.all([supabaseServer(), liveNumbers(["member_reports_rows"])]);
  return exact(await loadRows<ReportRow>(sb.from("reports").select(ABOUT)
    .eq("reporter", userId).order("created_at", { ascending: false }).limit(most)));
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
  return loadRows<InviteRow>(sb.rpc("invite_list", { p_search: search.trim().slice(0, BARE_80) || null }));
}

// ---------------------------------------------------------------- audit log
export type AuditRow = { at: string; actor_name: string; action: string; target_kind: string | null; target_label: string | null; reason: string | null;
  before: unknown; after: unknown };

export async function auditLog(action: string | null): Promise<Loaded<AuditRow> & { partial: boolean }> {
  const sb = await supabaseServer();
  // p_action is a prefix: "report" matches report.hide and report.no_action, "member" matches member.freeze ...
  const full = await loadRows<{ at: string; actor_name: string; action: string; target_kind: string | null; target_id: string | null;
    reason: string | null; before: unknown; after: unknown }>(sb.rpc("admin_audit_log", { p_action: action, p_actor: null, p_limit: 300 }));
  const names = await memberNames(full.rows.filter((r) => r.target_kind === "member").map((r) => r.target_id));
  const rows: AuditRow[] = full.rows.map((r) => ({
    at: r.at, actor_name: r.actor_name, action: r.action, target_kind: r.target_kind,
    target_label: r.target_kind === "member" && r.target_id ? names.get(r.target_id)?.name ?? "Removed member" : r.target_id,
    reason: r.reason, before: r.before, after: r.after,
  }));
  return { rows, state: full.state, partial: false };
}
