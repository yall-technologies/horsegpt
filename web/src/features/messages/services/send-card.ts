import "server-only";
import { call } from "./call";

// Sends a message with a card (a horse, listing, trip or other record) into a conversation the caller is in.
// Other apps call this through server.ts instead of calling dm_send themselves.
export const sendCard = (threadId: string, body: string, card: Record<string, unknown>) =>
  call<string>("dm_send", { p_thread: threadId, p_body: body, p_attachments: [], p_card: card });
