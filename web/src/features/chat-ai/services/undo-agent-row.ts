import "server-only";
import type { Sb } from "../domain/tool-ctx";

export async function undoAgentRow(sb: Sb, id: string, userId: string) {
  const { data } = await sb.from("agent_action_undo").select("id, before_json, status").eq("id", id).eq("user_id", userId).maybeSingle();
  if (!data || data.status !== "done") return { ok: false as const };
  await sb.from("agent_action_undo").update({ status: "undone" }).eq("id", id);
  return { ok: true as const, before: data.before_json };
}
