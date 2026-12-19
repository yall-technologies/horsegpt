import "server-only";
import type { Repeat } from "../domain/repeat";
import { call } from "./call";

// Send later, once or repeating (horsegpt.dm_schedule; the furthest date is an Admin setting).
export const scheduleMessage = (threadId: string, body: string, sendAt: string, repeat: Repeat) =>
  call<string>("dm_schedule", { p_thread: threadId, p_body: body, p_send_at: sendAt, p_repeat: repeat });
