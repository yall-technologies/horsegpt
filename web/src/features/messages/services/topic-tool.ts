import "server-only";
import { call } from "./call";

// Start, close or reopen a topic, or post in one (horsegpt.dm_topic_create, dm_topic_close, dm_topic_post). The
// database checks who may; a closed topic refuses posts.
type In = { thread?: string; topic?: string; title?: string; tags?: string[]; closed?: boolean; body?: string; clientId?: string | null; rich?: boolean };

export function topicTool(tool: "create" | "close" | "post", i: In) {
  if (tool === "create") return call<string>("dm_topic_create", { p_thread: i.thread, p_title: i.title, p_tags: i.tags ?? [] });
  if (tool === "close") return call<string>("dm_topic_close", { p_topic: i.topic, p_closed: Boolean(i.closed) });
  return call<string>("dm_topic_post", { p_topic: i.topic, p_body: i.body, p_client_id: i.clientId ?? null, p_format: i.rich ? "rich" : "plain" });
}
