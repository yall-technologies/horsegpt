import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "admin-studio",
  name: "Admin Studio",
  status: "rebuilt",
  owns: ["starter_asks", "starter_ask_requirements", "starter_save_ask", "starter_triage_ask", "starter_switch_on", "starter_rule_mode", "audit_reason_min", "roadmap_items", "studio_create_roadmap_item", "studio_update_roadmap_item", "playbooks", "playbook_steps", "proof_runs", "proof_steps", "proof_gaps", "change_requests", "edit_registry", "builder_runs", "studio_link_ask", "studio_save_edit", "builder_next_item", "builder_claim_next", "playbook_problem", "rulebook_orgs", "rulebook_programs", "rulebook_links", "rulebook_rules", "rulebook_changes", "rulebook_settings", "rulebook_watch_pages", "rulebook_decide_org", "rulebook_decide_link", "rulebook_mark_change_reviewed", "rulebook_set_setting", "rulebook_record_page_check", "roadmap_change_requests", "studio_create_roadmap_change_request", "studio_list_roadmap_change_requests", "studio_decide_roadmap_change_request"],
  reads: ["feature_flags", "system_settings", "admin_set_flag", "admin_set_setting"],
  routes: ["/studio", "/studio/starter", "/studio/roadmap", "/studio/asks", "/studio/proof", "/studio/builder", "/studio/registry", "/studio/switches", "/studio/rules", "/studio/rulebook", "/studio/locks"],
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
    { layer: "platform", label: "Proof", route: "/studio/proof" },
    { layer: "platform", label: "Builder", route: "/studio/builder" },
    { layer: "platform", label: "Registry", route: "/studio/registry" },
    { layer: "platform", label: "Switches", route: "/studio/switches" },
    { layer: "platform", label: "Rules", route: "/studio/rules" },
    { layer: "platform", label: "Rulebook", route: "/studio/rulebook" },
    { layer: "platform", label: "Locks", route: "/studio/locks" },
  ],
} as const satisfies AppManifest;
