import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "ingestion",
  name: "Ingestion",
  status: "rebuilt",
  owns: ["ingest_scrapers", "ingest_runs", "three_way_jobs", "ingest_tick"],
  reads: ["rulebook_watch_pages"],
  routes: ["/admin/ingestion"],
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
