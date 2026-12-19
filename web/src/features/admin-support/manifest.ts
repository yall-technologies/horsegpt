import type { AppManifest } from "@core/manifest";

// Admin and support: what this app owns and touches. Checked by scripts/manifest_check.py in the gate (code must match it).
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "admin-support",
  name: "Admin and support",
  status: "rebuilt",
  owns: ["admin_set_phone_country", "admin_set_plan_limits", "admin_set_setting", "phone_countries", "system_settings"],
  reads: ["plans"],
  routes: ["/admin/plans", "/admin/settings"],
  aiTools: [],
  switches: [],
  emits: [],
  consumes: [],
} as const satisfies AppManifest;
