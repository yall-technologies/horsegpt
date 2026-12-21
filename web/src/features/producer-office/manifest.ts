import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Producer office: scaffold only (status legacy). Its code still lives in the old folders until its rebuild phase moves it
// here; owns, reads and routes fill in then. Checked by scripts/manifest_check.py in the gate.
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "producer-office",
  name: "Producer office",
  status: "legacy",
  owns: [],
  reads: [],
  routes: [],
  aiTools: [],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["event_show", "organization"],
  consumedNodeTypes: ["person"],
  emittedEvents: [],
  graphPathways: ["producer_office"],
  store: STORE["producer-office"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
