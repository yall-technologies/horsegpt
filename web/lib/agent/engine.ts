import "server-only";
import { db } from "@core/data/db";
import { getTz } from "@core/config/tz";
import { todayIn } from "@/lib/care-dates";
import { AGENT_ACTIONS, ALREADY_GONE, isAgentKey, type AnyAgentAction, type Ctx } from "./actions";
import { canMove, decide, expired, quotaLeft, QUOTA_MSG, type AgeGroup, type Quota } from "./policy";

// Runs "do it for me" actions and keeps the activity log (table horsegpt.agent_actions, migration
// 20261217120000_horsegpt_agent_actions.sql). The log is the member's own: row security lets them see and
// change only their rows, and the database only allows pending -> done/cancelled/failed and done -> undone.

export type LogRow = {
  id: string; action: string; risk: "auto" | "confirm"; status: "pending" | "done" | "undone" | "cancelled" | "failed";
  summary: string; args: Record<string, unknown>; result: Record<string, unknown> | null; error: string | null;
  created_at: string; decided_at: string | null; undone_at: string | null; conversation_id: string | null;
};
export const CARD_PREFIX = "/ai/do/";
export const cardHref = (id: string) => `${CARD_PREFIX}${id}`;
const COLS = "id,action,risk,status,summary,args,result,error,created_at,decided_at,undone_at,conversation_id";

export async function agentContext(): Promise<{ age: AgeGroup; quota: Quota } | null> {
  const { sb, userId } = await db();
  if (!userId) return null;
  const { data, error } = await sb.rpc("agent_context");
  const row = (Array.isArray(data) ? data[0] : data) as { age_group: AgeGroup; daily_limit: number; used_today: number } | null;
  if (error || !row) {
    console.error("[agent] agent_context:", error?.message);
    return null;
  }
  return { age: row.age_group, quota: { dailyLimit: row.daily_limit, usedToday: row.used_today } };
}

async function ctxNow(): Promise<Ctx> {
  const tz = await getTz();
  return { tz, today: todayIn(tz) };
}

export type Proposed =
  | { state: "done"; id: string; summary: string; link?: string }
  | { state: "waiting"; id: string; summary: string }
  | { state: "refused" | "failed"; message: string };

/** The chat's AI asks to do something. Private undoable things run now; the rest wait for the member's tap. */
export async function propose(key: string, raw: unknown, conversationId: string | null): Promise<Proposed> {
  if (!isAgentKey(key)) return { state: "refused", message: "HorseGPT's AI can't do that one yet. Open the page for it instead." };
  const act = AGENT_ACTIONS[key] as AnyAgentAction;
  const parsed = act.input.safeParse(raw);
  if (!parsed.success) return { state: "failed", message: `Some details are missing or off: ${parsed.error.issues.map((i) => i.path.join(".") || i.message).join(", ")}. Ask the member for them.` };
  const me = await agentContext();
  if (!me) return { state: "failed", message: "The member's account could not be read. Ask them to sign in again." };
  const d = decide(act, me.age);
  if (d.run === "no") return { state: "refused", message: d.why };
  if (quotaLeft(me.quota) < 1) return { state: "refused", message: QUOTA_MSG(me.quota) };
  const ctx = await ctxNow();
  const preview = await act.preview(parsed.data, ctx);
  if (typeof preview !== "string") return { state: "failed", message: preview.error };
  const { sb } = await db();

  if (d.run === "ask") {
    const { data, error } = await sb.from("agent_actions").insert({
      action: key, risk: "confirm", status: "pending", summary: preview.slice(0, 300), args: parsed.data, conversation_id: conversationId,
    }).select("id").single();
    if (error || !data) return { state: "failed", message: "The confirm card could not be made. Try again." };
    return { state: "waiting", id: (data as { id: string }).id, summary: preview };
  }

  const out = await act.run(parsed.data, ctx);
  const { data, error } = await sb.from("agent_actions").insert({
    action: key, risk: "auto", status: out.ok ? "done" : "failed", summary: (out.ok ? out.summary : preview).slice(0, 300),
    args: parsed.data, result: out.ok ? { ...out.result, link: out.link ?? null } : null, error: out.ok ? null : out.error.slice(0, 300),
    conversation_id: conversationId, decided_at: new Date().toISOString(),
  }).select("id").single();
  if (!out.ok) return { state: "failed", message: out.error };
  if (error || !data) console.error("[agent] log insert:", error?.message);
  return { state: "done", id: (data as { id: string } | null)?.id ?? "", summary: out.summary, link: out.link };
}

export async function getLogRow(id: string): Promise<LogRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { sb } = await db();
  const { data } = await sb.from("agent_actions").select(COLS).eq("id", id).maybeSingle();
  return (data as LogRow | null) ?? null;
}

export async function listLog(limit = 100): Promise<{ rows: LogRow[]; failed: boolean }> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("agent_actions").select(COLS).order("created_at", { ascending: false }).limit(limit);
  if (error) console.error("[agent] listLog:", error.message);
  return { rows: (data ?? []) as LogRow[], failed: !!error };
}

async function move(id: string, to: LogRow["status"], patch: Partial<LogRow> = {}) {
  const { sb } = await db();
  const stamp = to === "undone" ? { undone_at: new Date().toISOString() } : { decided_at: new Date().toISOString() };
  const { error } = await sb.from("agent_actions").update({ status: to, ...stamp, ...patch }).eq("id", id);
  if (error) console.error("[agent] move:", error.message);
  return !error;
}

export type Outcome = { ok: boolean; message: string; link?: string };

/** The member tapped Confirm on a card. */
export async function confirmAction(id: string): Promise<Outcome> {
  const row = await getLogRow(id);
  if (!row) return { ok: false, message: "That card wasn't found." };
  if (!canMove(row.status, "done")) return { ok: false, message: row.status === "done" ? "Already done." : "This card is closed." };
  if (expired(row.created_at)) { await move(id, "cancelled", { error: "Expired" }); return { ok: false, message: "This card expired after 24 hours. Ask again in chat." }; }
  if (!isAgentKey(row.action)) return { ok: false, message: "HorseGPT's AI can't do that one anymore." };
  const act = AGENT_ACTIONS[row.action] as AnyAgentAction;
  const me = await agentContext();
  if (!me) return { ok: false, message: "Sign in again." };
  const d = decide(act, me.age);
  if (d.run === "no") { await move(id, "cancelled", { error: d.why }); return { ok: false, message: d.why }; }
  if (quotaLeft(me.quota) < 1) return { ok: false, message: QUOTA_MSG(me.quota) };
  const parsed = act.input.safeParse(row.args);
  if (!parsed.success) { await move(id, "failed", { error: "Details no longer valid" }); return { ok: false, message: "Something in this card is no longer valid. Ask again in chat." }; }
  const out = await act.run(parsed.data, await ctxNow());
  if (!out.ok) { await move(id, "failed", { error: out.error.slice(0, 300) }); return { ok: false, message: out.error }; }
  await move(id, "done", { summary: out.summary.slice(0, 300), result: { ...out.result, link: out.link ?? null } });
  return { ok: true, message: out.summary, link: out.link };
}

export async function cancelAction(id: string): Promise<Outcome> {
  const row = await getLogRow(id);
  if (!row || !canMove(row.status, "cancelled")) return { ok: false, message: "This card is already closed." };
  await move(id, "cancelled");
  return { ok: true, message: "Cancelled. Nothing was done." };
}

export async function undoAction(id: string): Promise<Outcome> {
  const row = await getLogRow(id);
  if (!row || !canMove(row.status, "undone")) return { ok: false, message: "There's nothing to undo here." };
  const act = isAgentKey(row.action) ? (AGENT_ACTIONS[row.action] as AnyAgentAction) : null;
  if (!act?.undo || !row.result) return { ok: false, message: "This one can't be undone from here. Change it on its page." };
  const r = await act.undo(row.result);
  const gone = !r.ok && r.error === ALREADY_GONE;
  if (!r.ok && !gone) return { ok: false, message: r.error ?? "Undo didn't go through." };
  await move(id, "undone");
  if (gone) return { ok: true, message: "It was already removed, so this is marked undone." };
  return { ok: true, message: row.action === "enter_show" ? "Undone: the entry is scratched. Ask the office about any refund." : "Undone." };
}
