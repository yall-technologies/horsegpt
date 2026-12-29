import "server-only";
import { db } from "@core/data/db";
import { AGENT_ACTIONS, isAgentKey, type AnyAgentAction } from "../config/agent-actions";
import { decide, quotaLeft, QUOTA_MSG } from "../domain/agent-policy";
import { pinDay } from "../domain/guided/actions/details";
import { agentContext } from "./agent-context";
import { ctxNow } from "./ctx-now";

const BARE_300 = 300;
export type Proposed =
  | { state: "done"; id: string; summary: string; link?: string }
  | { state: "waiting"; id: string; summary: string; /** Every detail that will be saved, as checked. */ args: Record<string, unknown> }
  | { state: "refused" | "failed"; message: string };


/** The chat's AI asks to do something. Private undoable things run now; the rest wait for the member's tap. `always`: everything waits. */
export async function propose(key: string, raw: unknown, conversationId: string | null, { always = false } = {}): Promise<Proposed> {
  if (!isAgentKey(key)) return { state: "refused", message: "HorseGPT's AI can't do that one yet. Open the page for it instead." };
  const act = AGENT_ACTIONS[key] as AnyAgentAction;
  const parsed = act.input.safeParse(raw);
  if (!parsed.success) return { state: "failed", message: `Some details are missing or off: ${parsed.error.issues.map((i) => i.path.join(".") || i.message).join(", ")}.` };
  const me = await agentContext();
  if (!me) return { state: "failed", message: "Your account could not be read. Sign in again." };
  const d = decide(act, me.age);
  if (d.run === "no") return { state: "refused", message: d.why };
  if (quotaLeft(me.quota) < 1) return { state: "refused", message: QUOTA_MSG(me.quota) };
  const ctx = await ctxNow();
  const waits = always || d.run === "ask";
  const args = waits ? pinDay(key, parsed.data as Record<string, unknown>, ctx.today) : parsed.data;
  const preview = await act.preview(args, ctx);
  if (typeof preview !== "string") return { state: "failed", message: preview.error };
  const { sb } = await db();

  if (waits) {
    const { data, error } = await sb.from("agent_actions").insert({
      action: key, risk: "confirm", status: "pending", summary: preview.slice(0, BARE_300), args, conversation_id: conversationId,
    }).select("id").single();
    if (error || !data) return { state: "failed", message: "The confirm card could not be made. Try again." };
    return { state: "waiting", id: (data as { id: string }).id, summary: preview, args: args as Record<string, unknown> };
  }

  const out = await act.run(parsed.data, ctx);
  const { data, error } = await sb.from("agent_actions").insert({
    action: key, risk: "auto", status: out.ok ? "done" : "failed", summary: (out.ok ? out.summary : preview).slice(0, BARE_300),
    args: parsed.data, result: out.ok ? { ...out.result, link: out.link ?? null } : null, error: out.ok ? null : out.error.slice(0, BARE_300),
    conversation_id: conversationId, decided_at: new Date().toISOString(),
  }).select("id").single();
  if (!out.ok) return { state: "failed", message: out.error };
  if (error || !data) console.error("[agent] log insert:", error?.message);
  return { state: "done", id: (data as { id: string } | null)?.id ?? "", summary: out.summary, link: out.link };
}
