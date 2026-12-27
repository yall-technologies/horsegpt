import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Weather for the barn and other saved places, the weather service's own warnings, and a dated log of rain, ground and pasture.
// Its numbers (days shown, most places) and the warnings switch are Travel's rows in Admin.
export const manifest = {
  id: "ranchsky",
  name: "RanchSky",
  status: "rebuilt",
  owns: ["ranchsky_notes", "weather_places"],
  reads: ["user_settings", "system_settings", "feature_flags"],
  routes: ["/weather"],
  aiTools: [],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["place_venue"],
  consumedNodeTypes: ["animal"],
  emittedEvents: [],
  graphPathways: ["ranchsky_weather"],
  store: STORE["ranchsky"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
