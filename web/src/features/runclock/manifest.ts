import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "runclock",
  name: "RunClock",
  status: "rebuilt",
  owns: ["lane2_run_clocks"],
  reads: ["lane2_rules"],
  routes: ["/clock"],
  aiTools: [{ name: "graph_read", risk: "read" }],
  switches: ["graph_layer_on"],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["entry_run_result"],
  consumedNodeTypes: ["animal", "person"],
  emittedEvents: ["runclock.saved"],
  graphPathways: ["video_run"],
  store: STORE["runclock"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
