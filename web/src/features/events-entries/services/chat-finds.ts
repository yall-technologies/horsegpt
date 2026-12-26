import "server-only";
import type { UsageCtx, WebHit } from "@core/ai";
import { readLiveFlag } from "@core/policy/live-flag";
import { keepFinds } from "./keep-finds";

/** After a chat answer: keep the events its web search came across. Never throws, and never changes the answer. */
export async function chatFinds(hits: WebHit[], usage?: UsageCtx): Promise<void> {
  try {
    if (await readLiveFlag("event_finds_chat")) await keepFinds(hits, "chat", usage);
  } catch (e) {
    console.error("[events] chatFinds", e instanceof Error ? e.message : e);
  }
}
