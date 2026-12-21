import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Breeding and stallions: scaffold only (status legacy). Its code still lives in the old folders until its rebuild phase moves it
// here; owns, reads and routes fill in then. Checked by scripts/manifest_check.py in the gate.
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "breeding-stallions",
  name: "Breeding and stallions",
  status: "legacy",
  owns: [],
  reads: [],
  routes: [],
  aiTools: [],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["breeding_event", "identity_genetic_record"],
  consumedNodeTypes: ["animal"],
  emittedEvents: [],
  graphPathways: ["breeding_sire", "breeding_dam", "genetic_record", "breeding_event", "incentives_future"],
  store: STORE["breeding-stallions"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
