import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "yallsify",
  name: "Ranch Sites",
  status: "rebuilt",
  owns: ["yallsify_sites", "yallsify_questions", "yallsify_ask"],
  reads: [],
  routes: ["/sites", "/sites/[slug]"],
  aiTools: ["graph_read"],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["place_venue"],
  consumedNodeTypes: ["animal", "organization"],
  emittedEvents: ["site_asked"],
  graphPathways: ["place_parcel"],
  store: STORE["yallsify"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
