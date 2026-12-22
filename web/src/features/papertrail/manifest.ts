import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "papertrail",
  name: "PaperTrail",
  status: "rebuilt",
  owns: ["papertrail_formats", "papertrail_upload_fields", "papertrail_second_checks", "papertrail_media_jobs", "papertrail_csv_maps", "papertrail_save_format", "lane3_coggins_cascade", "lane3_registration_cascade"],
  reads: ["uploads", "report_formats", "paper_field_maps", "animals", "lane3_hydrate_on_claim", "graph_upsert_temporal_edge", "things", "graph_edges"],
  routes: ["/papers"],
  aiTools: [{ name: "graph_read", risk: "read" }],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["document_artifact"],
  consumedNodeTypes: ["animal"],
  emittedEvents: [],
  graphPathways: ["papertrail_documents"],
  store: STORE["papertrail"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
