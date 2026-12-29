import "server-only";
import { AGENT_ACTIONS, ALREADY_GONE, isAgentKey, type AnyAgentAction } from "../config/agent-actions";
import { canMove } from "../domain/agent-policy";
import type { Outcome } from "../domain/agent-engine-shared";
import { getLogRow } from "./get-log-row";
import { move } from "./move";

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
