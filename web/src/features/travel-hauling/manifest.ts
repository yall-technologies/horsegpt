import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Travel and hauling: scaffold only (status legacy). Its code still lives in the old folders until its rebuild phase moves it
// here; owns, reads and routes fill in then. Checked by scripts/manifest_check.py in the gate.
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "travel-hauling",
  name: "Travel and hauling",
  status: "legacy",
  owns: ["hauler_records"],
  reads: ["system_settings"],
  routes: [],
  aiTools: [],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["task_schedule_trip"],
  consumedNodeTypes: ["animal"],
  emittedEvents: [],
  graphPathways: ["travel_trip"],
  store: STORE["travel-hauling"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
