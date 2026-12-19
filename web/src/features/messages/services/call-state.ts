import "server-only";
import type { CallKind, CallPerson } from "../domain/call";
import { call } from "./call";

// One call as its screen needs it (horsegpt.call_state): null when I may not see it.
export type CallState = {
  id: string; threadId: string; threadKind: string; kind: CallKind; startedByMe: boolean; answered: boolean; ended: boolean;
  endReason: string | null; me: string; people: CallPerson[];
};

export async function callState(id: string): Promise<CallState | null> {
  const r = await call<{ id: string; thread_id: string; thread_kind: string; kind: CallKind; started_by_me: boolean; answered_at: string | null;
    ended_at: string | null; end_reason: string | null; me: string; people: CallPerson[] }[]>("call_state", { p_call: id });
  const s = r.ok ? r.data[0] : undefined;
  if (!s) return null;
  return { id: s.id, threadId: s.thread_id, threadKind: s.thread_kind, kind: s.kind, startedByMe: s.started_by_me, answered: Boolean(s.answered_at),
    ended: Boolean(s.ended_at), endReason: s.end_reason, me: s.me, people: Array.isArray(s.people) ? s.people : [] };
}
