import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "rideout",
  name: "RideOut",
  status: "rebuilt",
  owns: ["lane2_trail_rides"],
  reads: [],
  routes: ["/trails"],
  aiTools: [{ name: "graph_read", risk: "read" }],
  switches: ["graph_layer_on"],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["task_schedule_trip"],
  consumedNodeTypes: ["animal", "person", "place_venue"],
  emittedEvents: ["rideout.saved"],
  graphPathways: ["travel_trip"],
  store: STORE["rideout"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
