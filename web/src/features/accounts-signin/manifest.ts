import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Accounts and sign-in: what this app owns and touches. Checked by scripts/manifest_check.py in the gate (code must match it).
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "accounts-signin",
  name: "Accounts and sign-in",
  status: "rebuilt",
  owns: ["close_account", "guardian_add_child", "guardian_my_teens", "guardian_set_child_ai_training", "guardian_teen_activity", "guardian_teen_dm_messages", "guardian_teen_dm_threads", "invite_email_ok", "invite_open", "invite_phone_ok", "invite_phone_resume_ok", "invite_status", "invite_waitlist", "claim_match_after_otp", "lane1_matched_horses", "lane1_claim_horse", "lane1_claim_bridge", "my_blocks", "user_passkeys", "passkey_challenges", "passkey_proof_use", "guard_payout_face_id", "my_children", "my_children_ai_training", "oauth_invite_claim", "reactivate_my_account", "setup_answer", "setup_finish", "setup_start", "claim_link_page", "guardian_release_child", "guardian_update_child", "guardian_remove_child", "my_child_consents", "my_sign_ins", "my_sign_ins_end", "my_helpers", "delegates", "parent_ask", "my_parent_links", "parent_answer", "parent_link_end", "admin_parent_checks", "admin_parent_check", "guardian_follow_locks", "guardian_follow_lock"],
  reads: ["accounts", "animals", "photos", "profiles", "settings_get", "system_settings", "feature_flags", "resolve_smart_link", "smart_link_hint", "save_waitlist_lead", "field_definitions", "field_values", "graph_claim_invite", "lane1_resolve_profile", "ties_claim_by_email", "link_claims", "waitlist_try", "mark_invite_sent", "member_by_handle"],
  routes: ["/account", "/account/card", "/admin/parents", "/auth/callback", "/claim/[token]", "/forgot-password", "/invite-only", "/join/[code]", "/parent", "/parent/[teen]", "/parent/[teen]/messages/[thread]", "/parent/kids", "/reactivate", "/reset-password", "/settings", "/settings/helpers", "/settings/parent", "/settings/security", "/setup", "/setup/chat", "/setup/claim", "/setup/email", "/sign-in"],
  aiTools: ["graph_read", "graph_navigate"],
  switches: ["parent_links"],
  emits: ["joined", "account_status_changed"],
  consumes: [],
  ownedNodeTypes: ["person", "household_family"],
  consumedNodeTypes: ["organization"],
  emittedEvents: ["joined", "account_status_changed"],
  graphPathways: ["accounts_household", "invite_claim"],
  store: STORE["accounts-signin"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
