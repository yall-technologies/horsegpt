import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Learn: scaffold only (status legacy). Its code still lives in the old folders until its rebuild phase moves it
// here; owns, reads and routes fill in then. Checked by scripts/manifest_check.py in the gate.
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "learn",
  name: "Learn",
  status: "legacy",
  owns: [],
  reads: [],
  routes: [],
  aiTools: [],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["document_artifact"],
  consumedNodeTypes: ["person"],
  emittedEvents: [],
  graphPathways: ["learn_course", "wiki_future"],
  store: STORE["learn"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
