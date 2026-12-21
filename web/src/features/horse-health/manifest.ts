import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Horse health: scaffold only (status legacy). Its code still lives in the old folders until its rebuild phase moves it
// here; owns, reads and routes fill in then. Checked by scripts/manifest_check.py in the gate.
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "horse-health",
  name: "Horse health",
  status: "legacy",
  owns: [],
  reads: [],
  routes: [],
  aiTools: [],
  switches: [],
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
