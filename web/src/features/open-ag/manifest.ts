import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "open-ag",
  name: "Open Ag",
  status: "rebuilt",
  owns: ["ag_circle_change", "ag_circle_in", "ag_circle_join", "ag_circle_leave", "ag_circle_names", "ag_circle_new", "ag_key_answer", "ag_key_make", "ag_key_stop", "open_ag_circle_items", "open_ag_circle_people", "open_ag_key_asks", "open_ag_tools", "open_ag_circles", "open_ag_web_finds", "answer_reward_credits", "public_api_keys", "admin_set_partner_key", "public_api_meter", "public_api_conversations", "public_api_messages", "api_chat_quota", "api_chat_new", "api_chat_messages", "api_chat_add_message", "api_chat_stop_clear", "api_chat_stop_check"],
  reads: ["ai_runtime_settings", "feature_flags"],
  routes: ["/knowledge/open-ag", "/knowledge/open-ag/circles/[id]", "/api/v1/chat"],
  aiTools: [{ name: "search_graph", risk: "read" }],
  switches: ["app_open_ag", "partner_api_on"],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["person"],
  consumedNodeTypes: ["organization", "listing_offer_order"],
  emittedEvents: [],
  graphPathways: ["open_ag_circle"],
  store: STORE["open-ag"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
