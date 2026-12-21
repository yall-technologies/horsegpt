import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// My horses: scaffold only (status legacy). Its code still lives in the old folders until its rebuild phase moves it
// here; owns, reads and routes fill in then. Checked by scripts/manifest_check.py in the gate.
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "my-horses",
  name: "My horses",
  status: "legacy",
  owns: [],
  reads: [],
  routes: [],
  aiTools: [],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["animal"],
  consumedNodeTypes: ["person"],
  emittedEvents: [],
  graphPathways: ["my_horses_owned_by", "my_horses_ridden_by"],
  store: STORE["my-horses"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
