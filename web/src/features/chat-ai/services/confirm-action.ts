import "server-only";
import { AGENT_ACTIONS, isAgentKey, type AnyAgentAction } from "../config/agent-actions";
import { canMove, decide, expired, quotaLeft, QUOTA_MSG } from "../domain/agent-policy";
import { noClearAnswer, UNSURE, type Outcome } from "../domain/agent-engine-shared";
import { agentContext } from "./agent-context";
import { claim } from "./claim";
import { ctxNow } from "./ctx-now";
import { getLogRow } from "./get-log-row";
import { move } from "./move";
import { tappedBefore } from "./tapped-before";

/** The member tapped Confirm on a card. */
const BARE_300 = 300;
export async function confirmAction(id: string): Promise<Outcome> {
  const row = await getLogRow(id);
  if (!row) return { ok: false, message: "That card wasn't found." };
  if (!canMove(row.status, "done")) return { ok: false, message: row.status === "done" ? "Already done." : "This card is closed." };
  const before = await tappedBefore(row);
  if (before) return before;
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
  const ctx = await ctxNow();
  const taken = await claim(id);
  if (taken) return taken;
  const out = await act.run(parsed.data, ctx).catch((e: unknown) => {
    console.error("[agent] run:", e instanceof Error ? e.message : e);
    return { ok: false as const, error: UNSURE };
  });
  if (!out.ok) {
    const why = noClearAnswer(out.error) ? UNSURE : out.error;
    await move(id, "failed", { error: why.slice(0, BARE_300) });
    return { ok: false, message: why };
  }
  await move(id, "done", { summary: out.summary.slice(0, BARE_300), result: { ...out.result, link: out.link ?? null } });
  return { ok: true, message: out.summary, link: out.link };
}
