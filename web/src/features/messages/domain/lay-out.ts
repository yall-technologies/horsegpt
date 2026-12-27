import type { ChatMessage } from "./types";
import { sameDay } from "./when.ts";

const RUN_MS = 300_000;
export type Laid = { m: ChatMessage; day: boolean; first: boolean; last: boolean };

/** Where a new day starts, and which messages from one person sit together as one block. */
export function layOut(list: readonly ChatMessage[]): Laid[] {
  const joins = (a?: ChatMessage, b?: ChatMessage) => Boolean(a && b && a.sender === b.sender && a.automatic === b.automatic && sameDay(a.created_at, b.created_at)
    && Math.abs(Date.parse(b.created_at) - Date.parse(a.created_at)) < RUN_MS);
  return list.map((m, i) => ({ m, day: !sameDay(list[i - 1]?.created_at ?? "", m.created_at), first: !joins(list[i - 1], m), last: !joins(m, list[i + 1]) }));
}

/** Older messages already on the screen stay when the newest ones load again; one that was deleted goes. whole: these are all the chat has. */
export function mergeNewest(shown: readonly ChatMessage[], newest: readonly ChatMessage[], whole: boolean): ChatMessage[] {
  const start = whole ? undefined : newest[0]?.created_at;
  return start ? [...shown.filter((m) => m.created_at < start), ...newest] : [...newest];
}
