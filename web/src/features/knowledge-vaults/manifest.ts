import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "knowledge-vaults",
  name: "Knowledge vaults",
  status: "rebuilt",
  owns: ["knowledge_notebooks", "knowledge_docs", "knowledge_vault_chunks", "knowledge_watch_jobs", "search_knowledge_chunks", "knowledge_register_thing"],
  reads: ["ai_runtime_settings", "rulebook_watch_pages", "business_team_roles", "org_members"],
  routes: ["/knowledge", "/api/knowledge"],
  aiTools: [{ name: "search_knowledge", risk: "read" }],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["document_artifact"],
  consumedNodeTypes: ["event_show", "organization", "animal"],
  emittedEvents: [],
  graphPathways: ["knowledge_governs", "knowledge_fee", "knowledge_applies", "knowledge_supersedes", "knowledge_owned"],
  store: STORE["knowledge-vaults"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
