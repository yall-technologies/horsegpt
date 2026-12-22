import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "posttime",
  name: "PostTime",
  status: "rebuilt",
  owns: ["lane2_post_cards"],
  reads: [],
  routes: ["/racing/posttime"],
  aiTools: [{ name: "graph_read", risk: "read" }],
  switches: ["graph_layer_on"],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["event_show"],
  consumedNodeTypes: ["person", "animal"],
  emittedEvents: ["posttime.pick_saved"],
  graphPathways: ["racing_fan"],
  store: STORE["posttime"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
