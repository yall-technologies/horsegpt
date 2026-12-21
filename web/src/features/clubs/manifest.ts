import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "clubs",
  name: "ClubBarn",
  status: "rebuilt",
  owns: ["club_barns"],
  reads: [],
  routes: ["/clubs"],
  aiTools: ["graph_read"],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["organization"],
  consumedNodeTypes: ["person"],
  emittedEvents: ["club_opened"],
  graphPathways: ["directory_org"],
  store: STORE["clubs"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
