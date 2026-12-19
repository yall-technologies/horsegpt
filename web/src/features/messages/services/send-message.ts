import "server-only";
import { call } from "./call";

// Every kind of conversation (horsegpt.dm_send_ex). clientId is the phone-made id: a repeat send returns the first
// message instead of adding a second one.
export const sendMessage = (threadId: string, body: string, clientId: string | null = null) =>
  call<string>("dm_send_ex", { p_thread: threadId, p_body: body, p_client_id: clientId });
