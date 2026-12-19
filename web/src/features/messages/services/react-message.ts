import "server-only";
import { call } from "./call";

// Any emoji; on = add, off = take mine off (horsegpt.dm_react).
export const reactMessage = (id: string, emoji: string, on: boolean) =>
  call<null>("dm_react", { p_message: id, p_emoji: emoji, p_on: on });
