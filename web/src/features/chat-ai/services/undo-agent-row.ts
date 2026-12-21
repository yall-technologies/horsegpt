import "server-only";
import type { Sb } from "../domain/tool-ctx";
import { applySafeWrite, undoSafeWrite } from "../domain/tool-tiers";

type UndoRow = {
  id: string;
  tool_key: string;
  before_json: Record<string, unknown> | null;
  after_json: Record<string, unknown> | null;
  status: string;
};

const UNDO_ALLOWED_TABLES = new Set([
  "care_records",
  "calendar_events",
  "expenses",
  "barnledger_entries",
  "proactive_nudges",
]);

async function revertTarget(sb: Sb, row: UndoRow): Promise<boolean> {
  const before = row.before_json ?? {};
  const after = row.after_json ?? {};
  const table = typeof after.table === "string" && UNDO_ALLOWED_TABLES.has(after.table) ? after.table : null;
  const recordId = typeof after.record_id === "string" ? after.record_id : null;
  if (!table || !recordId) return false;
  if (before.created === true) {
    const { data, error } = await sb.from(table).delete().eq("id", recordId).select("id");
    return !error && Array.isArray(data) && data.length > 0;
  }
  const restore = { ...before };
  delete restore.created;
  delete restore.table;
  delete restore.record_id;
  if (!Object.keys(restore).length) return false;
  const { data, error } = await sb.from(table).update(restore).eq("id", recordId).select("id");
  return !error && Array.isArray(data) && data.length > 0;
}

export async function undoAgentRow(sb: Sb, id: string, userId: string) {
  const { data } = await sb.from("agent_action_undo").select("id, tool_key, before_json, after_json, status").eq("id", id).eq("user_id", userId).maybeSingle();
  const row = data as UndoRow | null;
  if (!row || row.status !== "done") return { ok: false as const };
  const safeLog = applySafeWrite(row.tool_key, row.before_json ?? {}, row.after_json ?? {});
  const reverted = await revertTarget(sb, row);
  if (!reverted) return { ok: false as const };
  const undone = undoSafeWrite(safeLog);
  const { data: updated, error } = await sb
    .from("agent_action_undo")
    .update({ status: undone.log.status })
    .eq("id", id)
    .eq("user_id", userId)
    .eq("status", "done")
    .select("id")
    .maybeSingle();
  if (error || !updated) return { ok: false as const };
  return { ok: true as const, before: undone.state };
}
