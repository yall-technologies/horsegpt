import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Social feed: scaffold only (status legacy). Its code still lives in the old folders until its rebuild phase moves it
// here; owns, reads and routes fill in then. Checked by scripts/manifest_check.py in the gate.
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "social-feed",
  name: "Social feed",
  status: "legacy",
  owns: ["follow_suggestions"],
  reads: [],
  routes: [],
  aiTools: [],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["post_media_content"],
  consumedNodeTypes: ["person"],
  emittedEvents: [],
  graphPathways: ["social_post"],
  store: STORE["social-feed"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
