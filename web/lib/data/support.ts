import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { isMissing, loadRows } from "./safe";

// Support and safety for members (and the admin side of tickets and data requests).
//
// Uses what exists today (migration 20261216010000_horsegpt_day_one_tracks.sql):
//   reports (members read their own rows: id, target_kind, target_id, reason, note, status, created_at, resolved_at)
//   blocks + my_blocks() -> blocked, member_no, display_name, created_at
//   support_replies (admins only: id, topic, title, body, sort)
//
// Assumed backend (NEW, not built yet; row security: the member sees their own, admins see all):
//   support_tickets (id uuid, account_id uuid default auth.uid(), topic text, subject text, page text, status text
//       'open'|'waiting'|'closed', created_at, updated_at)
//   support_messages (id uuid, ticket_id uuid, author text 'member'|'support', body text, created_at)
//   support_ticket_create(p_topic text, p_message text, p_page text) -> uuid
//       Saves the ticket and its first message, and sends a copy to support@horsegpt.com (outbox row or
//       edge function; the app itself never holds mail keys).
//   support_ticket_reply(p_ticket uuid, p_body text) -> void   member: author 'member', reopens; admin: author 'support', status 'waiting'
//   admin_support_tickets(p_status text) -> table (id, topic, subject, status, created_at, updated_at, member_no, display_name, messages int)
//   admin_set_ticket_status(p_ticket uuid, p_status text) -> void
//   my_reports() -> table (id, target_kind, target_label, reason, status, created_at, resolved_at)
//       Until it exists, the member's own rows in reports are read directly (no item name).
//   data_requests (id uuid, account_id uuid default auth.uid(), kind 'export'|'delete'|'correct'|'hide', note text,
//       hide_name_on_results boolean, status 'open'|'in_progress'|'done'|'declined', due_at (created_at + 30 days),
//       created_at, done_at)
//   data_request_create(p_kind text, p_note text, p_hide_name boolean) -> uuid
//   admin_data_requests(p_status text) -> table (id, kind, note, hide_name_on_results, status, due_at, created_at, member_no, display_name)
//   admin_set_data_request_status(p_id uuid, p_status text, p_note text) -> void (writes audit_log)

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
export const TOPIC_LABEL: Record<string, string> = Object.fromEntries(TOPICS);

export type Ticket = { id: string; topic: string; subject: string | null; page: string | null; status: "open" | "waiting" | "closed"; created_at: string; updated_at: string | null };
export type TicketMessage = { id: string; ticket_id: string; author: "member" | "support"; body: string; created_at: string };

// Own rows only, even for an admin (row security lets admins read everyone's).
async function me() {
  const sb = await supabaseServer();
  const { data } = await sb.auth.getUser();
  return { sb, uid: data.user?.id ?? "00000000-0000-0000-0000-000000000000" };
}

export async function myTickets() {
  const { sb, uid } = await me();
  return loadRows<Ticket>(sb.from("support_tickets").select("id,topic,subject,page,status,created_at,updated_at").eq("account_id", uid).order("created_at", { ascending: false }).limit(100));
}

export async function getTicket(id: string) {
  const sb = await supabaseServer();
  const [t, m] = await Promise.all([
    loadRows<Ticket>(sb.from("support_tickets").select("id,topic,subject,page,status,created_at,updated_at").eq("id", id).limit(1)),
    loadRows<TicketMessage>(sb.from("support_messages").select("id,ticket_id,author,body,created_at").eq("ticket_id", id).order("created_at").limit(500)),
  ]);
  return { ticket: t.rows[0] ?? null, messages: m.rows, state: t.state === "ok" ? m.state : t.state };
}

export type Saved = { ok: true; id: string } | { ok: false; error: string; missing?: boolean };
function saveFailed(e: { code?: string; message?: string }, what: string): Saved {
  if (isMissing(e)) return { ok: false, missing: true, error: `${what} isn't switched on yet. Nothing was lost: email support@horsegpt.com and we'll answer there.` };
  if (/HG_LIMIT/.test(e.message ?? "")) return { ok: false, error: "You've sent a lot of messages today. Email support@horsegpt.com instead." };
  return { ok: false, error: "That didn't send. Your words are still here. Check your signal and try again." };
}

export async function createTicket(topic: string, message: string, page: string | null): Promise<Saved> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("support_ticket_create", { p_topic: topic, p_message: message, p_page: page });
  return error ? saveFailed(error, "The contact form") : { ok: true, id: String(data ?? "") };
}

export async function replyTicket(id: string, body: string): Promise<Saved> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("support_ticket_reply", { p_ticket: id, p_body: body });
  return error ? saveFailed(error, "Replying") : { ok: true, id };
}

// ----- admin side of tickets
export type AdminTicket = Ticket & { member_no: number | null; display_name: string | null; messages: number | null };
export async function adminTickets(status: string) {
  const sb = await supabaseServer();
  return loadRows<AdminTicket>(sb.rpc("admin_support_tickets", { p_status: status === "all" ? null : status }));
}
export async function setTicketStatus(id: string, status: string): Promise<Saved> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("admin_set_ticket_status", { p_ticket: id, p_status: status });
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
  const viaRpc = await loadRows<MyReport>(sb.rpc("my_reports"));
  if (viaRpc.state !== "missing") return viaRpc;
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return { rows: [], state: "ok" as const };
  const raw = await loadRows<Omit<MyReport, "target_label">>(sb.from("reports").select("id,target_kind,reason,status,created_at,resolved_at")
    .eq("reporter", auth.user.id).order("created_at", { ascending: false }).limit(100));
  return { ...raw, rows: raw.rows.map((r) => ({ ...r, target_label: null })) };
}

export type Blocked = { blocked: string; member_no: number; display_name: string; created_at: string };
export async function myBlocks() {
  const sb = await supabaseServer();
  return loadRows<Blocked>(sb.rpc("my_blocks"));
}

// ----- data requests
export type DataKind = "export" | "delete" | "correct" | "hide";
export type DataRequest = { id: string; kind: DataKind; note: string | null; hide_name_on_results: boolean | null; status: "open" | "in_progress" | "done" | "declined"; due_at: string | null; created_at: string; done_at: string | null };
export async function myDataRequests() {
  const { sb, uid } = await me();
  return loadRows<DataRequest>(sb.from("data_requests").select("id,kind,note,hide_name_on_results,status,due_at,created_at,done_at").eq("account_id", uid).order("created_at", { ascending: false }).limit(50));
}
export async function createDataRequest(kind: DataKind, note: string | null, hideName: boolean | null): Promise<Saved> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("data_request_create", { p_kind: kind, p_note: note, p_hide_name: hideName });
  return error ? saveFailed(error, "Data requests") : { ok: true, id: String(data ?? "") };
}
export type AdminDataRequest = DataRequest & { member_no: number | null; display_name: string | null };
export async function adminDataRequests(status: string) {
  const sb = await supabaseServer();
  return loadRows<AdminDataRequest>(sb.rpc("admin_data_requests", { p_status: status === "all" ? null : status }));
}
export async function setDataRequestStatus(id: string, status: string, note: string): Promise<Saved> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("admin_set_data_request_status", { p_id: id, p_status: status, p_note: note });
  return error ? saveFailed(error, "Changing a data request") : { ok: true, id };
}

// ----- "Download my data now": everything this member can read about themselves today, in one JSON file.
export async function exportMyData() {
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  const uid = auth.user?.id;
  if (!uid) return null;
  const [account, profiles, animals, blocks, reports, invites, chats, tickets, requests] = await Promise.all([
    loadRows(sb.from("accounts").select("member_no,first_name,last_name,city,residence_state,roles,created_at,setup_done_at").eq("user_id", uid)),
    loadRows(sb.from("profiles").select("*").eq("owner_id", uid)),
    loadRows(sb.from("animals").select("*").eq("owner_id", uid)),
    loadRows(sb.rpc("my_blocks")),
    loadRows(sb.from("reports").select("target_kind,reason,note,status,created_at,resolved_at").eq("reporter", uid)),
    loadRows(sb.rpc("my_invites")),
    loadRows<{ id: string; title: string; updated_at: string }>(sb.rpc("chat_list")),
    loadRows(sb.from("support_tickets").select("id,topic,subject,status,created_at").eq("account_id", uid)),
    loadRows(sb.from("data_requests").select("kind,note,status,created_at,done_at").eq("account_id", uid)),
  ]);
  const conversations = await Promise.all(chats.rows.slice(0, 200).map(async (c) => ({
    title: c.title, updated_at: c.updated_at,
    messages: (await loadRows<{ role: string; content: string; created_at: string }>(sb.rpc("chat_messages", { p_conversation: c.id })))
      .rows.map((m) => ({ role: m.role, content: m.content, created_at: m.created_at })),
  })));
  return {
    made_by: "HorseGPT (Yall Technologies LLC), support@horsegpt.com",
    made_at: new Date().toISOString(),
    email: auth.user?.email ?? null,
    account: account.rows[0] ?? null,
    pages: profiles.rows, horses: animals.rows, blocked_members: blocks.rows, reports_you_sent: reports.rows,
    invites_you_made: invites.rows, chats: conversations, support_tickets: tickets.rows, data_requests: requests.rows,
    note: "Health records, uploads and results you added are listed on their own pages and will be added to this file as those parts open.",
  };
}
