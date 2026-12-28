import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "crm",
  name: "Contact list",
  status: "rebuilt",
  owns: ["crm_follows", "crm_export_tokens", "crm_who_has_me", "lane1_follow_entity", "lane1_log_contact_consent", "lane1_crm_contact_allowed", "lane1_broadcast_open", "crm_people", "crm_notes", "crm_list", "crm_save", "crm_note_add", "crm_drop", "crm_merge", "crm_keep_words", "crm_import", "crm_broadcast", "crm_board", "crm_digits", "crm_knows"],
  reads: ["crm_subscriptions", "crm_broadcasts", "crm_audience_view", "horsepages_listings"],
  routes: ["/crm", "/crm/follow", "/crm/export", "/crm/person/[id]", "/crm/new", "/crm/import", "/crm/message", "/crm/file"],
  aiTools: ["graph_read"],
  switches: ["crm_broadcasts", "crm_import"],
  emits: [],
  consumes: ["joined"],
  ownedNodeTypes: ["crm_subscription_consent"],
  consumedNodeTypes: ["person", "organization", "animal"],
  emittedEvents: ["followed"],
  graphPathways: ["crm_consent"],
  store: STORE["crm"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
