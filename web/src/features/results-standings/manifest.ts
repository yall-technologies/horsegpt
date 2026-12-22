import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Results and standings: scaffold only (status legacy). Its code still lives in the old folders until its rebuild phase moves it
// here; owns, reads and routes fill in then. Checked by scripts/manifest_check.py in the gate.
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "results-standings",
  name: "Results and standings",
  status: "legacy",
  owns: [],
  reads: [],
  routes: [],
  aiTools: [],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["entry_run_result"],
  consumedNodeTypes: ["animal"],
  emittedEvents: [],
  graphPathways: ["results_run"],
  store: STORE["results-standings"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
