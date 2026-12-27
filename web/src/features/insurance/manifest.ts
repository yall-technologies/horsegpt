import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// StableCover: policies, the time left to tell an insurer, claim packets and quote requests. It keeps papers in order; it sells no cover.
// Whose books a policy sits in is Money's to say, so those checks come through Money's door.
export const manifest = {
  id: "insurance",
  name: "StableCover",
  status: "legacy",
  owns: ["stablecover_policies", "money_claims", "stablecover_covers", "stablecover_clocks", "stablecover_packet_items", "stablecover_packet_links", "stablecover_quotes", "money_policy_save", "money_policy_drop", "cover_policy_save", "cover_clock_start", "cover_clock_told", "cover_clock_close", "cover_agent_tell", "cover_packet_set", "cover_link_make", "cover_link_stop", "cover_by_link", "cover_quote_send", "cover_quote_answer", "cover_quote_close", "horse_insured", "cover_own_horses", "cover_sales_like"],
  reads: ["animals", "care_records", "expenses", "uploads", "profiles", "ai_usage", "records"],
  routes: ["/insurance", "/money/insurance", "/insurance/[id]", "/insurance/claims/[id]", "/insurance/quotes", "/claim-packet/[code]"],
  aiTools: [{ name: "my_insurance", risk: "read" }, { name: "start_claim_clock", risk: "safe_write" }],
  switches: ["app_insurance", "insurance_clock", "insurance_badge", "insurance_badge_default", "insurance_value_check", "insurance_packet_links", "insurance_quotes", "insurance_paper_read"],
  emits: [],
  consumes: [],
  ownedNodeTypes: [],
  consumedNodeTypes: ["person", "animal"],
  emittedEvents: [],
  graphPathways: [],
  store: STORE["insurance"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
