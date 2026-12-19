import type { AppManifest } from "@core/manifest";

// Own AI key (BYOK): a member's own vendor key, sealed and write-only. Checked by scripts/manifest_check.py.
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "byok-keys",
  name: "Own AI key",
  status: "rebuilt",
  owns: ["ai_own_keys", "byok_save", "byok_delete"],
  reads: [],
  routes: [],
  aiTools: [],
  switches: [],
  emits: [],
  consumes: [],
} as const satisfies AppManifest;
