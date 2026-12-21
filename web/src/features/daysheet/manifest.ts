import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "daysheet",
  name: "DaySheet",
  status: "rebuilt",
  owns: ["daysheet_staff_reminders", "daysheet_action_cards", "daysheet_voice_logs"],
  reads: ["calendar_events", "my_reminders", "animals", "lane3_hydrate_on_claim", "graph_upsert_temporal_edge", "things", "graph_edges"],
  routes: ["/today/sheet"],
  aiTools: [{ name: "graph_read", risk: "read" }],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["task_schedule_trip"],
  consumedNodeTypes: ["animal"],
  emittedEvents: [],
  graphPathways: ["daysheet_due_for"],
  store: STORE["daysheet"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
