import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "ranchwatch",
  name: "RanchWatch",
  status: "rebuilt",
  owns: ["ranch_alert_give", "ranch_alert_handle", "ranch_gadget_key", "ranch_gadget_post", "ranch_quiet_check", "ranch_quiet_run", "ranchwatch_alerts", "ranchwatch_devices", "ranchwatch_readings"],
  reads: ["acrebook_parcels", "barn_cameras", "feature_flags", "system_settings"],
  routes: ["/api/cron/ranch", "/ranch/watch", "/ranch/watch/[id]", "/ranch/watch/new", "/watch"],
  aiTools: [{ name: "graph_read", risk: "read" }],
  switches: ["app_ranchwatch", "ranch_gadget_posts", "ranch_quiet_timer"],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["device_sensor"],
  consumedNodeTypes: ["place_venue"],
  emittedEvents: [],
  graphPathways: ["ranchwatch_alert"],
  store: STORE["ranchwatch"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
