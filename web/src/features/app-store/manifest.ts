import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// App Store: scaffold only (status legacy). Its code still lives in the old folders until its rebuild phase moves it
// here; owns, reads and routes fill in then. Checked by scripts/manifest_check.py in the gate.
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "app-store",
  name: "App Store",
  status: "legacy",
  owns: [],
  reads: [],
  routes: [],
  aiTools: [],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["person"],
  consumedNodeTypes: ["person"],
  emittedEvents: [],
  graphPathways: ["app_store_pin"],
  store: STORE["app-store"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
