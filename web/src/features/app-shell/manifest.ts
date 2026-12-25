import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// App shell: what this app owns and touches. Checked by scripts/manifest_check.py in the gate (code must match it).
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "app-shell",
  name: "App shell",
  status: "rebuilt",
  owns: ["svc_email_claim", "svc_email_result", "push_device_remove", "push_device_save", "push_devices", "svc_push_claim", "svc_push_keys", "svc_push_result", "svc_push_word_ok"],
  reads: [],
  routes: ["/api/push/send"],
  aiTools: [],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["person"],
  consumedNodeTypes: ["animal"],
  emittedEvents: [],
  graphPathways: ["app_shell_nav", "search_future"],
  store: STORE["app-shell"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
