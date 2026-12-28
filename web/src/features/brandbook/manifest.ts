import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "brandbook",
  name: "BrandBook",
  status: "rebuilt",
  owns: ["brandbook_marks", "brand_inspections", "brand_inspection_animals", "lane3_brand_cascade"],
  reads: ["brand_save", "brand_remove", "brand_inspection_save", "brand_inspection_remove", "records"],
  routes: ["/brands"],
  aiTools: [],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["identity_genetic_record"],
  consumedNodeTypes: ["animal"],
  emittedEvents: [],
  graphPathways: ["brandbook_mark"],
  store: STORE["brandbook"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
