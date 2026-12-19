import "server-only";
import type { RecapTodo } from "../domain/call-recap";
import { call } from "./call";

// The saved recap of a call, for the people who were on it (horsegpt.call_recap_get).
export type SavedRecap = { summary: string; todos: RecapTodo[]; transcript: string; at: string };

export async function callRecap(callId: string): Promise<SavedRecap | null> {
  const r = await call<{ summary: string | null; todos: RecapTodo[]; transcript: string | null; created_at: string }[]>("call_recap_get", { p_call: callId });
  const row = r.ok ? r.data[0] : undefined;
  return row ? { summary: row.summary ?? "", todos: Array.isArray(row.todos) ? row.todos : [], transcript: row.transcript ?? "", at: row.created_at } : null;
}
