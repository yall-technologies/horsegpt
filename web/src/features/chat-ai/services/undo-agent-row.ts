import "server-only";
import type { Sb } from "../domain/tool-ctx";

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

async function revertTarget(sb: Sb, row: UndoRow) {
  const before = row.before_json ?? {};
  const after = row.after_json ?? {};
  const table = typeof after.table === "string" && UNDO_ALLOWED_TABLES.has(after.table) ? after.table : null;
  const recordId = typeof after.record_id === "string" ? after.record_id : null;
  if (table && recordId && before.created === true) {
    await sb.from(table).delete().eq("id", recordId);
    return;
  }
  if (table && recordId && before.created !== true) {
    const restore = { ...before };
    delete restore.created;
    delete restore.table;
    delete restore.record_id;
    if (Object.keys(restore).length) await sb.from(table).update(restore).eq("id", recordId);
  }
}

export async function undoAgentRow(sb: Sb, id: string, userId: string) {
  const { data } = await sb.from("agent_action_undo").select("id, tool_key, before_json, after_json, status").eq("id", id).eq("user_id", userId).maybeSingle();
  const row = data as UndoRow | null;
  if (!row || row.status !== "done") return { ok: false as const };
  await revertTarget(sb, row);
  await sb.from("agent_action_undo").update({ status: "undone" }).eq("id", id);
  return { ok: true as const, before: row.before_json };
}
