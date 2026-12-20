import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Admin and support: what this app owns and touches. Checked by scripts/manifest_check.py in the gate (code must match it).
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "admin-support",
  name: "Admin and support",
  status: "rebuilt",
  owns: ["admin_ai_usage",  "admin_audit_log",  "admin_correct_inviter",  "admin_data_request_set",  "admin_data_requests",  "admin_find_members",  "admin_registry_claims",  "admin_report_log",  "admin_reported_group_item",  "admin_reported_message",  "admin_reports",  "admin_resolve_report",  "admin_save_ai_account",  "admin_save_ai_model",  "admin_save_ai_preset",  "admin_set_ai_account_key",  "admin_set_flag",  "admin_set_member_status",  "admin_set_phone_country",  "admin_set_plan_limits",  "admin_set_preset_model",  "admin_set_setting",  "admin_set_ticket_status",  "admin_support_reply",  "admin_support_tickets",  "ai_account_secret",  "ai_accounts",  "ai_models",  "ai_preset_models",  "ai_presets",  "ai_usage",  "answer_test_questions",  "answer_test_results",  "answer_test_runs",  "change_requests",  "data_request_create",  "data_requests",  "feature_switches",  "flags",  "invite_links",  "invite_list",  "knowledge_sources",  "member_card",  "my_data_export",  "my_reports",  "phone_countries",  "playbook_steps",  "playbooks",  "proof_gaps",  "proof_runs",  "proof_steps",  "reports",  "support",  "support_messages",  "support_replies",  "support_ticket_create",  "support_ticket_reply",  "support_tickets",  "system_settings"],
  reads: ["accounts",  "animals",  "feature_flags",  "invite_chain",  "my_blocks",  "plans",  "profiles",  "revoke_invite"],
  routes: ["/admin",  "/admin/ai",  "/admin/ai-accounts",  "/admin/answer-test",  "/admin/answer-test/[id]",  "/admin/audit",  "/admin/business",  "/admin/claims",  "/admin/data-requests",  "/admin/directory",  "/admin/directory/[id]",  "/admin/invites",  "/admin/invites/export",  "/admin/knowledge",  "/admin/members",  "/admin/members/[no]",  "/admin/phone-countries",  "/admin/plans",  "/admin/process-proof",  "/admin/reports",  "/admin/same-names",  "/admin/settings",  "/admin/sport-results",  "/admin/support",  "/admin/support-replies",  "/admin/support/[id]",  "/admin/switches",  "/admin/visibility",  "/admin/wiki",  "/audit",  "/support",  "/support/[id]",  "/support/data",  "/support/data/export",  "/support/new"],
  aiTools: [],
  switches: [],
  emits: [],
  consumes: [],
  store: STORE["admin-support"],
  capabilities: [],
  panels: [
    { layer: "platform", label: "Settings", route: "/admin/settings" },
    { layer: "platform", label: "Process proof", route: "/admin/process-proof" },
    { layer: "platform", label: "Switches", route: "/admin/switches" },
    { layer: "platform", label: "Plans and AI limits", route: "/admin/plans" },
    { layer: "platform", label: "AI accounts", route: "/admin/ai-accounts" },
  ],
} as const satisfies AppManifest;
