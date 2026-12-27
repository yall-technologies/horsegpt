import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "hayfield",
  name: "HayField",
  status: "rebuilt",
  owns: ["hayfield_fields", "hayfield_grazing", "hayfield_jobs", "hayfield_lots", "hayfield_water_logs", "hayfield_waters", "hay_turn_done"],
  reads: ["acrebook_parcels", "expenses", "feature_flags", "system_settings"],
  routes: ["/hay", "/hay/fields/[id]", "/hay/fields/new", "/hay/stock", "/hay/water", "/hay/weather"],
  aiTools: [{ name: "graph_navigate", risk: "navigate" }],
  switches: ["app_hayfield"],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["land_parcel_paddock"],
  consumedNodeTypes: ["place_venue"],
  emittedEvents: [],
  graphPathways: ["hayfield_lot"],
  store: STORE["hayfield"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
