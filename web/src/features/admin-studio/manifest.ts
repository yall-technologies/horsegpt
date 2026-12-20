import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "admin-studio",
  name: "Admin Studio",
  status: "rebuilt",
  owns: ["starter_asks", "starter_ask_requirements", "starter_save_ask", "starter_triage_ask", "starter_switch_on", "starter_rule_mode", "audit_reason_min", "roadmap_items", "studio_create_roadmap_item", "studio_update_roadmap_item"],
  reads: ["feature_flags", "system_settings", "admin_set_flag", "admin_set_setting"],
  routes: ["/studio", "/studio/starter", "/studio/roadmap", "/studio/asks", "/studio/switches", "/studio/rules", "/studio/locks"],
  aiTools: [],
  switches: [],
  emits: [],
  consumes: [],
  store: STORE["admin-studio"],
  capabilities: [],
  panels: [
    { layer: "platform", label: "Starter", route: "/studio/starter" },
    { layer: "platform", label: "Roadmap", route: "/studio/roadmap" },
    { layer: "platform", label: "Asks", route: "/studio/asks" },
    { layer: "platform", label: "Switches", route: "/studio/switches" },
    { layer: "platform", label: "Rules", route: "/studio/rules" },
    { layer: "platform", label: "Locks", route: "/studio/locks" },
  ],
} as const satisfies AppManifest;
