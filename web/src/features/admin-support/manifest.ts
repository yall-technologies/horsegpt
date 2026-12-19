import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Admin and support: what this app owns and touches. Checked by scripts/manifest_check.py in the gate (code must match it).
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "admin-support",
  name: "Admin and support",
  status: "rebuilt",
  owns: ["admin_set_flag", "admin_save_ai_account", "admin_save_ai_model", "admin_save_ai_preset", "admin_set_ai_account_key", "admin_set_preset_model", "ai_account_secret", "ai_accounts", "ai_models", "ai_preset_models", "ai_presets", "admin_set_phone_country", "admin_set_plan_limits", "admin_set_setting", "change_requests", "phone_countries", "playbook_steps", "playbooks", "proof_gaps", "proof_runs", "proof_steps", "system_settings"],
  reads: ["feature_flags", "plans"],
  routes: ["/admin/ai-accounts", "/admin/plans", "/admin/process-proof", "/admin/settings", "/admin/switches"],
  aiTools: [],
  switches: [],
  emits: [],
  consumes: [],
  store: STORE["admin-support"],
  capabilities: [],
  panels: [
    { layer: "platform", label: "Settings", route: "/admin/settings" },
    { layer: "platform", label: "Process proof", route: "/admin/process-proof" },
    { layer: "platform", label: "Switches", route: "/admin/switches" },
    { layer: "platform", label: "Plans and AI limits", route: "/admin/plans" },
    { layer: "platform", label: "AI accounts", route: "/admin/ai-accounts" },
  ],
} as const satisfies AppManifest;
