import "server-only";
import type { CallKind } from "../domain/call";
import { call } from "./call";

// The call live in a conversation right now, if any (horsegpt.call_active), for the Join bar.
export async function callActive(thread: string): Promise<{ id: string; kind: CallKind; people: number } | null> {
  const r = await call<{ id: string; kind: CallKind; people: number }[]>("call_active", { p_thread: thread });
  const row = r.ok ? r.data[0] : undefined;
  return row ? { id: row.id, kind: row.kind, people: row.people } : null;
}
