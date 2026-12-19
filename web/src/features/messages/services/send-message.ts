import "server-only";
import { call } from "./call";

export const sendMessage = (threadId: string, body: string) => call<string>("dm_send", { p_thread: threadId, p_body: body });
