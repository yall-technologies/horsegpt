import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "ranchwatch",
  name: "RanchWatch",
  status: "rebuilt",
  owns: ["barn_sensor_alerts", "barn_sensors", "ranchwatch_alerts", "sensor_add", "sensor_report", "sensor_set"],
  reads: ["animals", "lane3_hydrate_on_claim", "graph_upsert_temporal_edge", "things", "graph_edges", "my_barns"],
  routes: ["/api/sensors", "/watch"],
  aiTools: [{ name: "graph_read", risk: "read" }],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["device_sensor"],
  consumedNodeTypes: ["place_venue"],
  emittedEvents: [],
  graphPathways: ["barn_sensor", "barn_sensor_alert", "ranchwatch_alert"],
  store: STORE["ranchwatch"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
