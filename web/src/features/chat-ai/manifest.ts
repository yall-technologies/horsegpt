import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// AI chat: what this app owns and touches. Checked by scripts/manifest_check.py in the gate (code must match it).
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "chat-ai",
  name: "AI chat",
  status: "rebuilt",
  owns: ["admin_fact_resolve", "admin_wiki_queue", "agent_actions", "agent_context", "chat_add_message", "chat_delete", "chat_list", "chat_messages", "chat_new", "chat_quota", "chat_rename", "chat_stop_check", "chat_stop_clear", "chat_stop_request", "event_draw_list", "event_search", "knowledge_search", "saved_facts_for", "svc_ai_accounts_checked", "svc_ai_accounts_due", "svc_fact_record", "svc_fact_record_db", "svc_search_record", "svc_search_seen", "svc_source_upsert", "wiki_challenge", "wiki_stats", "wiki_subject", "wiki_subjects", "wiki_vote", "ai_specialists", "ai_tool_registry", "ai_runtime_settings", "agent_action_undo", "ai_tool_enabled"],
  reads: ["animals", "calendar_complete", "calendar_events", "classes", "entries", "events", "expenses", "known_facts", "my_horses", "my_plan", "profiles", "settings_get", "volunteer_shifts", "web_sources"],
  routes: ["/ai/activity", "/ai/do/[id]", "/api/chat", "/api/chat/stop", "/api/chat/undo", "/api/cron/ai-accounts", "/chat", "/chat/[id]", "/search", "/wiki", "/wiki/[kind]/[ref]"],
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
