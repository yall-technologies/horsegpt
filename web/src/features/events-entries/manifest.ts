import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "events-entries",
  name: "ShowDay",
  status: "rebuilt",
  owns: ["lane2_shows", "lane2_entries", "lane2_cart_papers", "lane2_packets", "lane2_outbox", "lane2_rules", "lane2_coggins_ready", "lane2_rule_int", "lane2_claim_invite", "lane2_claim_invites"],
  reads: ["system_settings", "field_definitions", "field_values", "field_value_save", "graph_edges", "things", "idempotency_keys", "setting_int", "event_live_stamp"],
  routes: ["/showday", "/showday/packet", "/events"],
  aiTools: [{ name: "graph_read", risk: "read" }, { name: "graph_navigate", risk: "navigate" }],
  switches: ["app_events_entries", "graph_layer_on"],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["event_show", "entry_run_result", "contract_legal_waiver"],
  consumedNodeTypes: ["animal", "person", "health_compliance_cert"],
  emittedEvents: ["showday.entry_saved", "showday.packet_queued"],
  graphPathways: ["events_entry", "contract_waiver", "health_cert"],
  store: STORE["events-entries"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
