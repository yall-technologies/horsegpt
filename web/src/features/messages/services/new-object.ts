import "server-only";
import { call } from "./call";

export type NewObject =
  | { kind: "poll"; question: string; options: string[]; multi: boolean }
  | { kind: "checklist"; title: string; items: string[] }
  | { kind: "event"; eventId: string; note: string };

// Sends a poll, checklist or event card into a conversation (horsegpt.dm_poll_create, dm_checklist_create,
// dm_event_share). clientId keeps a repeat tap from sending it twice.
export function newObject(threadId: string, o: NewObject, clientId: string | null) {
  if (o.kind === "poll") {
    return call<string>("dm_poll_create", { p_thread: threadId, p_question: o.question, p_options: o.options, p_multi: o.multi, p_client_id: clientId });
  }
  if (o.kind === "checklist") return call<string>("dm_checklist_create", { p_thread: threadId, p_title: o.title, p_items: o.items, p_client_id: clientId });
  return call<string>("dm_event_share", { p_thread: threadId, p_event: o.eventId, p_note: o.note, p_client_id: clientId });
}
