import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "messages",
  name: "Messages",
  status: "rebuilt",
  owns: ["barnline_threads", "barnline_messages", "barnline_open_thread", "barnline_send"],
  reads: ["accounts", "dm_threads", "member_search_handles", "member_search"],
  routes: ["/messages", "/messages/[id]", "/messages/new"],
  aiTools: ["graph_read"],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["person"],
  consumedNodeTypes: ["person"],
  emittedEvents: ["messaged"],
  graphPathways: ["messages_thread"],
  store: STORE["messages"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
