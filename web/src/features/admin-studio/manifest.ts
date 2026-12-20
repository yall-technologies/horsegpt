import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "admin-studio",
  name: "Admin Studio",
  status: "rebuilt",
  owns: ["starter_asks", "starter_ask_requirements", "starter_save_ask", "starter_triage_ask", "starter_switch_on", "starter_rule_mode", "audit_reason_min"],
  reads: ["feature_flags", "system_settings", "admin_set_flag", "admin_set_setting"],
  routes: ["/admin/starter", "/admin/asks", "/admin/switches", "/admin/rules", "/admin/locks"],
  aiTools: [],
  switches: [],
  emits: [],
  consumes: [],
  store: STORE["admin-studio"],
  capabilities: [],
  panels: [
    { layer: "platform", label: "Starter", route: "/admin/starter" },
    { layer: "platform", label: "Asks", route: "/admin/asks" },
    { layer: "platform", label: "Switches", route: "/admin/switches" },
    { layer: "platform", label: "Rules", route: "/admin/rules" },
    { layer: "platform", label: "Locks", route: "/admin/locks" },
  ],
} as const satisfies AppManifest;
