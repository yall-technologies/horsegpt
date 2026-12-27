import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// AI chat: what this app owns and touches. Checked by scripts/manifest_check.py in the gate (code must match it).
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "chat-ai",
  name: "AI chat",
  status: "rebuilt",
  owns: ["admin_fact_resolve", "admin_wiki_queue", "agent_actions", "agent_context", "answer_feedback", "answer_feedback_set", "answer_report_create", "chat_add_message", "chat_delete", "chat_list", "chat_messages", "chat_new", "chat_quota", "chat_rename", "chat_stop_check", "chat_stop_clear", "chat_stop_request", "event_draw_list", "event_search", "knowledge_search", "svc_fact_record", "svc_fact_record_db", "svc_search_record", "svc_search_seen", "svc_source_upsert", "wiki_challenge", "wiki_stats", "wiki_subject", "wiki_subjects", "wiki_vote", "ai_specialists", "ai_tool_registry", "ai_runtime_settings", "agent_action_undo", "ai_tool_enabled", "memory_add", "memory_context", "memory_delete", "memory_list", "memory_update", "chat_search", "saved_facts_for"],
  reads: ["animals", "calendar_complete", "calendar_events", "classes", "entries", "events", "expenses", "known_facts", "my_horses", "profiles", "settings_get", "volunteer_shifts", "web_sources", "settings_set", "my_plan", "stablecover_policies", "stablecover_covers", "stablecover_clocks", "money_claims", "money_horse_names", "money_my_books", "cover_clock_start", "cover_clock_close"],
  routes: ["/ai/activity", "/ai/do/[id]", "/api/chat", "/api/chat/stop", "/api/chat/undo", "/chat", "/chat/[id]", "/search", "/wiki", "/wiki/[kind]/[ref]"],
  aiTools: [{ name: "open_screen", risk: "navigate" }, { name: "check_horse_status", risk: "read" }, { name: "log_care_or_feed", risk: "safe_write" }, { name: "add_reminder", risk: "safe_write" }, { name: "add_expense_or_split", risk: "high_risk_write" }, { name: "draft_show_entry", risk: "high_risk_write" }, { name: "share_record_or_invite", risk: "high_risk_write" }, { name: "search_graph", risk: "read" }],
  switches: ["stop_ai"],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["person"],
  consumedNodeTypes: ["animal"],
  emittedEvents: [],
  graphPathways: ["chat_ai_tool"],
  store: STORE["chat-ai"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
