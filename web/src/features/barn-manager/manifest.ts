import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Barn manager: scaffold only (status legacy). Its code still lives in the old folders until its rebuild phase moves it
// here; owns, reads and routes fill in then. Checked by scripts/manifest_check.py in the gate.
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "barn-manager",
  name: "Barn manager",
  status: "legacy",
  owns: [],
  reads: [],
  routes: [],
  aiTools: [],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["place_venue", "land_parcel_paddock", "equipment_vehicle", "team_role"],
  consumedNodeTypes: ["animal"],
  emittedEvents: [],
  graphPathways: ["barn_boarded_at", "team_role", "place_parcel", "equipment"],
  store: STORE["barn-manager"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
