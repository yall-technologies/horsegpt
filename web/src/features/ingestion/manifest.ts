import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "ingestion",
  name: "Ingestion",
  status: "rebuilt",
  owns: ["ingest_scrapers", "ingest_runs", "three_way_jobs", "ingest_tick", "svc_rule_pages_due", "svc_rule_page_read"],
  reads: ["rulebook_watch_pages"],
  routes: ["/admin/ingestion", "/api/cron/rulebook"],
  aiTools: [],
  switches: ["scraper_kill"],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["document_artifact"],
  consumedNodeTypes: ["animal", "organization"],
  emittedEvents: [],
  graphPathways: ["ingest_provenance"],
  store: STORE["ingestion"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
