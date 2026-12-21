import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Cattle and stock: scaffold only (status legacy). Its code still lives in the old folders until its rebuild phase moves it
// here; owns, reads and routes fill in then. Checked by scripts/manifest_check.py in the gate.
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "cattle-stock",
  name: "Cattle and stock",
  status: "legacy",
  owns: [],
  reads: [],
  routes: [],
  aiTools: [],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["herd_or_lot", "animal"],
  consumedNodeTypes: ["animal"],
  emittedEvents: [],
  graphPathways: ["cattle_herd"],
  store: STORE["cattle-stock"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
