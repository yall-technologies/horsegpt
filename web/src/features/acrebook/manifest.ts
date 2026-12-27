import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "acrebook",
  name: "AcreBook",
  status: "rebuilt",
  owns: ["acre_date_done", "acre_rent_schedule", "acrebook_dates", "acrebook_leases", "acrebook_parcels", "acrebook_photos", "acrebook_rents", "acrebook_values"],
  reads: ["expenses", "feature_flags", "hayfield_fields", "system_settings"],
  routes: ["/acres", "/acres/[id]", "/acres/measure", "/acres/new"],
  aiTools: [{ name: "graph_read", risk: "read" }],
  switches: ["app_acrebook"],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["land_parcel_paddock"],
  consumedNodeTypes: ["place_venue"],
  emittedEvents: [],
  graphPathways: ["acrebook_parcel"],
  store: STORE["acrebook"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
