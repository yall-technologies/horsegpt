import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Horse health: records, medicine, shots, papers, share links, asks and watches. Checked by scripts/manifest_check.py in the gate.
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "horse-health",
  name: "Horse health",
  status: "rebuilt",
  owns: ["health_lists", "care_record_history", "health_shares", "health_share_views", "health_share_notes", "health_asks", "health_watches"],
  reads: ["animals", "calendar_events", "can_edit_horse", "can_see_horse", "care_records", "display_name", "health_papers_badge", "health_share_note", "health_share_open", "horse_owner_or_parent", "is_adult_account", "medication_plans", "outbreak_alerts", "records", "uploads"],
  routes: ["/health", "/health/alerts", "/health/asks", "/health/coggins", "/health/diseases", "/health/diseases/[slug]", "/health/first-aid", "/health/first-aid/[slug]", "/health/first-aid/card", "/health/first-aid/kit", "/health/laminitis", "/health/medicine", "/health/papers", "/health/papers/[horseId]", "/health/shots", "/admin/health-lists", "/care", "/care/monthly", "/care/[horseId]", "/care/[horseId]/changes", "/care/[horseId]/injuries", "/care/[horseId]/report", "/api/care-share/[token]"],
  aiTools: [],
  switches: ["app_horse_health", "health_share_links", "health_ask_access", "health_open_groups", "health_watch"],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["health_compliance_cert"],
  consumedNodeTypes: ["animal"],
  emittedEvents: [],
  graphPathways: ["health_cert"],
  store: STORE["horse-health"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
