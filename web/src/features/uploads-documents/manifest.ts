import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Uploads and documents: what this app owns and touches. Checked by scripts/manifest_check.py in the gate.
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "uploads-documents",
  name: "Uploads and documents",
  status: "rebuilt",
  owns: ["animal_ancestor_set", "fact_pick", "fact_sources", "upload_fields", "upload_lines_save", "barn_cameras", "care_record_kinds", "my_uploads", "record_files", "record_links", "upload_find_duplicate", "upload_set_review", "extraction_put_back", "extraction_wait", "upload_read_again", "paper_to_file", "paper_file_coggins", "paper_file_event", "paper_send_back", "paper_other_kind", "papers_untold"],
  reads: ["animal_ties", "animals", "calendar_feed_create", "calendar_feed_revoke", "calendar_feeds", "care_records", "extraction_claim_next", "extraction_complete", "extraction_fail", "horse_shares", "profiles", "records", "stock_animals", "training_logs", "upload_create", "uploads"],
  routes: ["/api/cron/papers", "/api/records/[id]/results", "/api/uploads", "/api/uploads/[id]", "/connect", "/connect/cameras", "/connect/cameras/[id]", "/connect/import", "/records", "/records/[horseId]", "/uploads", "/uploads/[id]"],
  aiTools: [],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["document_artifact"],
  consumedNodeTypes: ["animal"],
  emittedEvents: [],
  graphPathways: ["uploads_doc"],
  store: STORE["uploads-documents"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
