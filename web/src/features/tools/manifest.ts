import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Tools: scaffold only (status legacy). Its code still lives in the old folders until its rebuild phase moves it
// here; owns, reads and routes fill in then. Checked by scripts/manifest_check.py in the gate.
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "tools",
  name: "Tools",
  status: "legacy",
  owns: [],
  reads: [],
  routes: [],
  aiTools: [],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["device_sensor"],
  consumedNodeTypes: ["place_venue"],
  emittedEvents: [],
  graphPathways: ["tools_device"],
  store: STORE["tools"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
