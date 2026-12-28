import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Tools: calculators, course walk, run timer and log, arena designer, dressage practice tests, payout sums, stall cards, QR codes,
// emergency contacts and the units switch. Checked by scripts/manifest_check.py in the gate (code must match it).
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "tools",
  name: "Tools",
  status: "legacy",
  owns: ["arena_layouts", "stall_cards", "emergency_contact_remove", "emergency_contact_save", "emergency_contacts_list", "tools_my_data", "units_saved"],
  reads: ["care_records", "feed_items", "feed_plans", "flags", "medication_plans", "provider_horses", "providers", "settings_set", "system_settings", "training_logs", "video_logs_filmed"],
  routes: ["/tools", "/tools/calculators/[slug]", "/tools/strides", "/tools/timer", "/tools/runs", "/tools/runs/[id]", "/tools/dressage", "/tools/dressage/[slug]", "/tools/payout", "/tools/qr",
    "/tools/stall-card", "/tools/stall-card/[horseId]", "/tools/stall-card/print", "/tools/emergency", "/tools/settings", "/arena", "/arena/[id]", "/arena/[id]/print"],
  aiTools: [],
  switches: ["app_tools"],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["device_sensor"],
  consumedNodeTypes: ["place_venue"],
  emittedEvents: [],
  graphPathways: ["tools_device"],
  store: STORE["tools"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
