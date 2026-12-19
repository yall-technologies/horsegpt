import "server-only";
import { call } from "./call";

// Every kind of conversation (horsegpt.dm_send_v2: dm_send_ex's rules plus an optional reply). clientId is the
// phone-made id: a repeat send returns the first message instead of adding a second one.
export const sendMessage = (threadId: string, body: string, clientId: string | null = null, replyTo: string | null = null) =>
  call<string>("dm_send_v2", { p_thread: threadId, p_body: body, p_client_id: clientId, p_reply_to: replyTo });
