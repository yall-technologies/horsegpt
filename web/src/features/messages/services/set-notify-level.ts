import "server-only";
import type { NotifyLevel } from "../domain/notify-level";
import { call } from "./call";

export const setNotifyLevel = (threadId: string, level: NotifyLevel) =>
  call<null>("dm_notify_level_set", { p_thread: threadId, p_level: level });
