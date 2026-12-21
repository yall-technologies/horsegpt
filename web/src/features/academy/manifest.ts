import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "academy",
  name: "SaddleAcademy",
  status: "rebuilt",
  owns: ["academy_explainers"],
  reads: [],
  routes: ["/learn/academy"],
  aiTools: ["graph_read"],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["document_artifact"],
  consumedNodeTypes: ["person"],
  emittedEvents: ["explainer_posted"],
  graphPathways: ["learn_course"],
  store: STORE["academy"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
