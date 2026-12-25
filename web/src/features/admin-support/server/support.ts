import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { isMissing, loadRows } from "@core/data/safe";
import { FEEDBACK_PREFIX, feedbackBody, feedbackSubject } from "../domain/feedback-core";

// Support and safety for members (and the admin side of tickets and data requests).
//
// Real backend (migrations 20261216010000_horsegpt_day_one_tracks.sql and 20261216100000_horsegpt_chat_support.sql):
//   reports (members read their own rows), blocks + my_blocks() -> (blocked, member_no, display_name, created_at),
//   support_replies (admins only: id, topic, title, body, sort),
//   support_tickets (id, ticket_no, user_id, topic, subject 2..160, status 'open'|'waiting'|'closed', via, error_id, page_url,
//       screenshot_path, conversation_id, about_child, due_at, emailed_at, first_reply_at, created_at, updated_at, closed_at)
//       topic in plan|invite|horses|uploads|account|data|problem|safety|child_account|other. Member reads own, admins all.
//   support_messages (id, ticket_id, author_id, from_support, internal, ai_drafted, body, created_at); members never see internal.
//   support_ticket_create(p_topic, p_subject, p_body, p_error_id, p_page_url, p_screenshot_path, p_conversation, p_about_child)
//       -> (id, ticket_no, due_at); 10 a day.
//   support_ticket_reply(p_ticket, p_body) -> uuid (member, reopens); support_ticket_close(p_ticket) (member or admin)
//   admin_support_tickets(p_status) -> (id, ticket_no, topic, subject, status, via, member_name, member_email, error_id, page_url,
//       about_child, due_at, overdue, emailed_at, created_at, updated_at, message_count)
//   admin_support_reply(p_ticket, p_body, p_internal, p_status 'open'|'waiting'|'closed', p_ai_drafted) -> uuid
//   data_requests (id, user_id, kind see|correct|hide_name|export|delete, details, hide_name_on_results,
//       status open|in_progress|done|refused, due_at, created_at, done_at, admin_note)
//   data_request_create(p_kind, p_details, p_hide_name) -> uuid; admin_data_requests(p_status) -> (id, member_name, email, kind,
//       details, hide_name_on_results, status, due_at, overdue, created_at, done_at, admin_note);
//   admin_data_request_set(p_id, p_status, p_note); my_data_export() -> jsonb (everything about the member, chats included).
// Migration 20261216230000_horsegpt_screen_gaps.sql adds: support topic 'chat', my_reports() -> (id, target_kind, target_id, reason, note,
//   status, created_at, resolved_at) and admin_set_ticket_status(p_ticket, p_status 'open'|'waiting'|'closed', p_note) (an admin changes
//   the status without a reply; a note is kept as an internal message).

const BARE_50 = 50;
const BARE_117 = 117;
const BARE_120 = 120;
const BARE_600 = 600;
export const TOPICS = [
  ["account", "My account or sign-in"],
  ["invite", "An invite"],
  ["horses", "Horses or pedigree"],
  ["chat", "A chat answer"],
  ["uploads", "Uploads or results"],
  ["plans", "Plans and billing"],
  ["safety", "Safety or someone's behavior"],
  ["problem", "Something isn't working"],
  ["other", "Something else"],
] as const;
export const TOPIC_LABEL: Record<string, string> = {
  ...Object.fromEntries(TOPICS), plan: "Plans and billing", data: "My data", child_account: "A child's account",
};
// The form's choices -> support_tickets.topic.
const TOPIC_CODE: Record<string, string> = { plans: "plan" };
const topicCode = (t: string) => TOPIC_CODE[t] ?? t;

export type Ticket = { id: string; topic: string; subject: string | null; page: string | null; status: "open" | "waiting" | "closed"; created_at: string; updated_at: string | null };
export type TicketMessage = { id: string; ticket_id: string; author: "member" | "support"; body: string; created_at: string };
type TicketRow = Omit<Ticket, "page"> & { page_url: string | null };
const TICKET_COLS = "id,topic,subject,page_url,status,created_at,updated_at";
const toTicket = ({ page_url, ...t }: TicketRow): Ticket => ({ ...t, page: page_url });

// Own rows only, even for an admin (row security lets admins read everyone's).
async function me() {
  const sb = await supabaseServer();
  const { data } = await sb.auth.getUser();
  return { sb, uid: data.user?.id ?? "00000000-0000-0000-0000-000000000000" };
}

export async function myTickets() {
  const { sb, uid } = await me();
  const r = await loadRows<TicketRow>(sb.from("support_tickets").select(TICKET_COLS).eq("user_id", uid).order("created_at", { ascending: false }).limit(100));
  return { ...r, rows: r.rows.map(toTicket) };
}

export async function getTicket(id: string) {
  const sb = await supabaseServer();
  const [t, m] = await Promise.all([
    loadRows<TicketRow>(sb.from("support_tickets").select(TICKET_COLS).eq("id", id).limit(1)),
    loadRows<{ id: string; ticket_id: string; from_support: boolean; internal: boolean; body: string; created_at: string }>(
      sb.from("support_messages").select("id,ticket_id,from_support,internal,body,created_at").eq("ticket_id", id).order("created_at").limit(500)),
  ]);
  const messages: TicketMessage[] = m.rows.map((x) => ({ id: x.id, ticket_id: x.ticket_id, author: x.from_support ? "support" : "member",
    body: x.internal ? `(Internal note) ${x.body}` : x.body, created_at: x.created_at }));
  return { ticket: t.rows[0] ? toTicket(t.rows[0]) : null, messages, state: t.state === "ok" ? m.state : t.state };
}

export type Saved = { ok: true; id: string } | { ok: false; error: string; missing?: boolean };
function saveFailed(e: { code?: string; message?: string }, what: string): Saved {
  if (isMissing(e)) return { ok: false, missing: true, error: `${what} isn't switched on yet. Nothing was lost: email support@horsegpt.com and we'll answer there.` };
  if (/HG_(TICKET_)?LIMIT/.test(e.message ?? "")) return { ok: false, error: "You've sent a lot of messages today. Email support@horsegpt.com instead." };
  return { ok: false, error: "That didn't send. Your words are still here. Check your signal and try again." };
}

export async function createTicket(topic: string, message: string, page: string | null): Promise<Saved> {
  const sb = await supabaseServer();
  // The form has one message box: its first line (up to 120 letters) is the subject.
  const first = message.split(/\r?\n/).find((l) => l.trim().length >= 2)?.trim() ?? message.trim();
  const subject = first.length > BARE_120 ? `${first.slice(0, BARE_117).trimEnd()}...` : first;
  const { data, error } = await sb.rpc("support_ticket_create", {
    p_topic: topicCode(topic), p_subject: subject, p_body: message, p_error_id: null, p_page_url: page,
    p_screenshot_path: null, p_conversation: null, p_about_child: topic === "safety" && /\b(child|kid|minor|son|daughter)\b/i.test(message) ? true : false,
  });
  const row = (Array.isArray(data) ? data[0] : data) as { id?: string } | null;
  return error ? saveFailed(error, "The contact form") : { ok: true, id: String(row?.id ?? "") };
}

// Tester feedback from the "Send feedback" sheet: a "problem" ticket whose subject starts with "[tester feedback]".
// The screenshot (if any) was already uploaded by the member's browser to the private "support" bucket.
export async function createFeedback(f: { text: string; page: string | null; device: string; version: string; screenshot: string | null }): Promise<Saved> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("support_ticket_create", {
    p_topic: "problem", p_subject: feedbackSubject(f.text), p_body: feedbackBody(f), p_error_id: null, p_page_url: f.page,
    p_screenshot_path: f.screenshot, p_conversation: null, p_about_child: false,
  });
  const row = (Array.isArray(data) ? data[0] : data) as { id?: string } | null;
  return error ? saveFailed(error, "Feedback") : { ok: true, id: String(row?.id ?? "") };
}

// Admin: a signed link to a ticket's screenshot (10 minutes), or null.
export async function ticketScreenshot(id: string): Promise<string | null> {
  const sb = await supabaseServer();
  const { data } = await sb.from("support_tickets").select("screenshot_path").eq("id", id).maybeSingle();
  const path = (data as { screenshot_path?: string | null } | null)?.screenshot_path;
  if (!path) return null;
  const { data: signed } = await sb.storage.from("support").createSignedUrl(path, BARE_600);
  return signed?.signedUrl ?? null;
}

export async function replyTicket(id: string, body: string): Promise<Saved> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("support_ticket_reply", { p_ticket: id, p_body: body });
  return error ? saveFailed(error, "Replying") : { ok: true, id };
}

// ----- admin side of tickets
export type AdminTicket = Ticket & { member_no: number | null; display_name: string | null; messages: number | null };
type AdminTicketRow = { id: string; ticket_no: number; topic: string; subject: string; status: Ticket["status"]; member_name: string | null;
  page_url: string | null; created_at: string; updated_at: string | null; message_count: number | null };
// status "feedback" = every ticket from the tester "Send feedback" sheet, any status.
export async function adminTickets(status: string) {
  const sb = await supabaseServer();
  const r = await loadRows<AdminTicketRow>(sb.rpc("admin_support_tickets", { p_status: status === "all" || status === "feedback" ? null : status }));
  const rows = status === "feedback" ? r.rows.filter((t) => (t.subject ?? "").startsWith(FEEDBACK_PREFIX)) : r.rows;
  return { ...r, rows: rows.map((t): AdminTicket => ({ id: t.id, topic: t.topic, subject: t.subject, page: t.page_url, status: t.status,
    created_at: t.created_at, updated_at: t.updated_at, member_no: null, display_name: t.member_name, messages: t.message_count })) };
}
// Support's reply: the member sees it and the ticket waits on them.
export async function adminReplyTicket(id: string, body: string): Promise<Saved> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("admin_support_reply", { p_ticket: id, p_body: body, p_internal: false, p_status: "waiting", p_ai_drafted: false });
  return error ? saveFailed(error, "Replying") : { ok: true, id };
}
// An admin sets Open, Waiting or Closed without replying (admin_set_ticket_status).
export async function setTicketStatus(id: string, status: string): Promise<Saved> {
  if (status !== "open" && status !== "waiting" && status !== "closed") return { ok: false, error: "Pick Open, Waiting or Closed." };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("admin_set_ticket_status", { p_ticket: id, p_status: status, p_note: null });
  return error ? saveFailed(error, "Changing a ticket") : { ok: true, id };
}

export type ReadyReply = { id: string; topic: string; title: string; body: string };
export async function readyReplies() {
  const sb = await supabaseServer();
  return loadRows<ReadyReply>(sb.from("support_replies").select("id,topic,title,body").order("sort").order("title"));
}

// ----- my reports and blocks
export type MyReport = { id: string; target_kind: string; target_label: string | null; reason: string; status: "open" | "hidden" | "no_action"; created_at: string; resolved_at: string | null };
export async function myReports() {
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return { rows: [] as MyReport[], state: "ok" as const };
  const raw = await loadRows<{ id: string; target_kind: string; target_id: string; reason: string; status: MyReport["status"]; created_at: string; resolved_at: string | null }>(sb.rpc("my_reports"));
  // The name of what was reported: a horse, a page or a member (hidden items show no name).
  const ids = (k: string) => [...new Set(raw.rows.filter((r) => r.target_kind === k).map((r) => r.target_id))].slice(0, 100);
  const [animals, profiles, members] = await Promise.all([
    ids("animal").length ? loadRows<{ id: string; name: string }>(sb.from("animals").select("id,name").in("id", ids("animal"))) : null,
    ids("profile").length ? loadRows<{ id: string; name: string }>(sb.from("profiles").select("id,name").in("id", ids("profile"))) : null,
    Promise.all(ids("member").map(async (id) => [id, (await loadRows<{ display_name: string }>(sb.rpc("member_card", { p_user: id }))).rows[0]?.display_name ?? null] as const)),
  ]);
  const names = new Map<string, string | null>([...[...(animals?.rows ?? []), ...(profiles?.rows ?? [])].map((x) => [x.id, x.name] as const), ...members]);
  return { ...raw, rows: raw.rows.map((r): MyReport => ({ id: r.id, target_kind: r.target_kind, target_label: names.get(r.target_id) ?? null, reason: r.reason, status: r.status,
    created_at: r.created_at, resolved_at: r.resolved_at })) };
}

export type Blocked = { blocked: string; member_no: number; display_name: string; created_at: string };
export async function myBlocks() {
  const sb = await supabaseServer();
  return loadRows<Blocked>(sb.rpc("my_blocks"));
}

// ----- data requests
export type DataKind = "export" | "delete" | "correct" | "hide";
export type DataRequest = { id: string; kind: DataKind; note: string | null; hide_name_on_results: boolean | null; status: "open" | "in_progress" | "done" | "declined"; due_at: string | null; created_at: string; done_at: string | null };
// The screen's words <-> data_requests.kind / status.
const KIND_CODE: Record<DataKind, string> = { export: "export", delete: "delete", correct: "correct", hide: "hide_name" };
const kindOf = (k: string) => (k === "hide_name" ? "hide" : k) as DataKind;
const statusOf = (s: string) => (s === "refused" ? "declined" : s) as DataRequest["status"];
type DataRow = { id: string; kind: string; details: string | null; hide_name_on_results: boolean | null; status: string; due_at: string | null; created_at: string; done_at: string | null };
const toRequest = (r: DataRow): DataRequest => ({ id: r.id, kind: kindOf(r.kind), note: r.details, hide_name_on_results: r.hide_name_on_results,
  status: statusOf(r.status), due_at: r.due_at, created_at: r.created_at, done_at: r.done_at });

export async function myDataRequests() {
  const { sb, uid } = await me();
  const r = await loadRows<DataRow>(sb.from("data_requests").select("id,kind,details,hide_name_on_results,status,due_at,created_at,done_at").eq("user_id", uid).order("created_at", { ascending: false }).limit(BARE_50));
  return { ...r, rows: r.rows.map(toRequest) };
}
export async function createDataRequest(kind: DataKind, note: string | null, hideName: boolean | null): Promise<Saved> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("data_request_create", { p_kind: KIND_CODE[kind], p_details: note, p_hide_name: hideName });
  return error ? saveFailed(error, "Data requests") : { ok: true, id: String(data ?? "") };
}
export type AdminDataRequest = DataRequest & { member_no: number | null; display_name: string | null };
export async function adminDataRequests(status: string) {
  const sb = await supabaseServer();
  const st = status === "all" ? null : status === "declined" ? "refused" : status;
  const r = await loadRows<DataRow & { member_name: string | null }>(sb.rpc("admin_data_requests", { p_status: st }));
  return { ...r, rows: r.rows.map((x): AdminDataRequest => ({ ...toRequest(x), member_no: null, display_name: x.member_name })) };
}
export async function setDataRequestStatus(id: string, status: string, note: string): Promise<Saved> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("admin_data_request_set", { p_id: id, p_status: status === "declined" ? "refused" : status, p_note: note });
  return error ? saveFailed(error, "Changing a data request") : { ok: true, id };
}

// ----- "Download my data now": my_data_export() (account, pages, horses, follows, posts, chats, messages, children...)
// and my_records_export() (every other table with rows of theirs: records, money, barn, settings),
// plus the member's reports, blocks, support tickets and data requests, in one JSON file.
export async function exportMyData() {
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  const uid = auth.user?.id;
  if (!uid) return null;
  const [all, records, blocks, reports, tickets, requests] = await Promise.all([
    loadRows<Record<string, unknown>>(sb.rpc("my_data_export")),
    loadRows<Record<string, unknown>>(sb.rpc("my_records_export")),
    loadRows(sb.rpc("my_blocks")),
    loadRows(sb.from("reports").select("target_kind,reason,note,status,created_at,resolved_at").eq("reporter", uid)),
    loadRows(sb.from("support_tickets").select("id,ticket_no,topic,subject,status,created_at").eq("user_id", uid)),
    loadRows(sb.from("data_requests").select("kind,details,status,created_at,done_at").eq("user_id", uid)),
  ]);
  return {
    made_by: "HorseGPT (Yall Technologies LLC), support@horsegpt.com",
    made_at: new Date().toISOString(),
    email: auth.user?.email ?? null,
    ...(all.rows[0] ?? {}),
    records: records.rows[0] ?? {},
    blocked_members: blocks.rows, reports_you_sent: reports.rows, support_tickets: tickets.rows, data_requests: requests.rows,
    note: [all, records, blocks, reports, tickets, requests].every((part) => part.state === "ok") ? "Uploads are listed here by name. Ask for a full copy to get the files themselves."
      : "Part of your data could not be read just now. Try again in a minute, or ask for a full copy below.",
  };
}
