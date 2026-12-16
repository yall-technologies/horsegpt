import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { loadRows } from "@/lib/data/safe";

// Parent screens. Every read of a teen's messages or activity is logged by the database
// (horsegpt_lockbox.guardian_views), and only a linked, approved parent gets rows (HG_NOT_PARENT otherwise).
export type Teen = { user_id: string; member_no: number; display_name: string; joined_at: string };
export type TeenThread = { thread_id: string; other_user: string | null; other_name: string | null; last_message_at: string | null; messages: number };
export type TeenMessage = { id: string; from_teen: boolean; body: string | null; attachments: unknown; created_at: string; hidden: boolean };
export type TeenActivity = { kind: "follows" | "followed_by" | "post" | "group_message" | "direct_message"; at: string; ref: string | null; detail: string | null };
export type Child = { child_id: string; first_name: string; last_name: string; slug: string | null; thirteen_on: string; adult_on: string; can_move: boolean; moved_at: string | null };

export async function myTeens() {
  return loadRows<Teen>((await supabaseServer()).rpc("guardian_my_teens"));
}
export async function teenThreads(teen: string) {
  return loadRows<TeenThread>((await supabaseServer()).rpc("guardian_teen_dm_threads", { p_teen: teen }));
}
export async function teenMessages(teen: string, thread: string) {
  return loadRows<TeenMessage>((await supabaseServer()).rpc("guardian_teen_dm_messages", { p_teen: teen, p_thread: thread, p_limit: 200 }));
}
export async function teenActivity(teen: string) {
  return loadRows<TeenActivity>((await supabaseServer()).rpc("guardian_teen_activity", { p_teen: teen, p_limit: 200 }));
}
export async function myChildren() {
  return loadRows<Child>((await supabaseServer()).rpc("my_children"));
}
// Which child riders have the parent's AI-training yes (migration 20261217210000).
export async function childTrainingYes(): Promise<Set<string>> {
  const r = await loadRows<{ child_id: string }>((await supabaseServer()).rpc("my_children_ai_training"));
  return new Set(r.rows.map((x) => x.child_id));
}

type Err = { code?: string; message?: string } | null;
const said = (e: Err, fallback: string) => {
  const m = e?.message ?? "";
  if (m.includes("HG_ADULT_ONLY")) return "A parent or guardian 18 or older adds a child.";
  if (m.includes("HG_CHILD_AGE")) return "Child riders are under 18. Riders 18 and older get their own account.";
  if (m.includes("HG_CONSENT")) return "Tick the box to agree first.";
  if (m.includes("HG_CHILD_LIMIT")) return "You can add up to 10 child riders.";
  if (m.includes("HG_NOT_FOUND")) return "This account is already closed.";
  if (m.includes("HG_CANNOT_REACTIVATE")) return "The 90-day window to reactivate has ended.";
  return fallback;
};

export async function addChild(first: string, last: string, birth: string, aiTraining: boolean) {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("guardian_add_child", { p_first: first, p_last: last, p_birth_date: birth, p_consent_version: "child-account-2026-12", p_ai_training: aiTraining });
  return error ? { ok: false as const, error: said(error, "That didn't save. Try again.") } : { ok: true as const };
}
export async function setChildTraining(child: string, yes: boolean) {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("guardian_set_child_ai_training", { p_child: child, p_yes: yes });
  return error ? { ok: false as const, error: said(error, "That didn't save. Try again.") } : { ok: true as const };
}

// Close and reactivate (AFF-1: closed accounts keep their spot for the window, then a daily job removes them).
export async function closeMyAccount(reason: string | null) {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("close_account", { p_reason: reason });
  return error ? { ok: false as const, error: said(error, "Your account didn't close. Try again.") } : { ok: true as const, until: String(data) };
}
export async function reactivateMyAccount() {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("reactivate_my_account");
  return error ? { ok: false as const, error: said(error, "That didn't work. Try again.") } : { ok: true as const };
}
// The signed-in person's own account row when it is closed (getMe() returns null for closed accounts).
export async function myClosedAccount(): Promise<{ firstName: string; reactivateUntil: string | null } | null> {
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return null;
  const { data } = await sb.from("accounts").select("first_name,status,reactivate_until").eq("user_id", auth.user.id).maybeSingle();
  if (!data || data.status !== "closed") return null;
  return { firstName: data.first_name, reactivateUntil: data.reactivate_until };
}
