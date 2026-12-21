import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "crm",
  name: "Follow to CRM",
  status: "rebuilt",
  owns: ["crm_follows", "crm_export_tokens", "crm_who_has_me", "lane1_follow_entity", "lane1_log_contact_consent", "lane1_crm_contact_allowed", "lane1_broadcast_open"],
  reads: ["crm_subscriptions", "crm_broadcasts", "crm_audience_view", "horsepages_listings"],
  routes: ["/crm", "/crm/follow", "/crm/export"],
  aiTools: ["graph_read"],
  switches: [],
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
