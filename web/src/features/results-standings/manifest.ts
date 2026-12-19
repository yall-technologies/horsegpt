import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Results and standings (StatBook): what this app owns and touches. Checked by scripts/manifest_check.py in the gate.
// Live values (limits, switches, lists, visibility defaults) are NOT here: they are rows in the database, changed on the
// admin panel and logged. Published results are read from the results database through key-gated read functions.
export const manifest = {
  id: "results-standings",
  name: "Results and standings",
  status: "rebuilt",
  owns: [
    "admin_sport_result_decide", "app_runs", "results", "sport_result_appeal", "sport_result_counts", "sport_result_dispute",
    "sport_result_submit", "sport_result_upload_log", "sport_result_uploads"
  ],
  reads: ["events", "upload_link_record"],
  routes: [
    "/add-results", "/add-results/sports", "/results", "/results/disciplines", "/results/event/[src]/[ref]", "/results/find",
    "/results/horse/[src]/[ref]", "/results/rider/[src]/[ref]", "/standings"
  ],
  aiTools: [],
  switches: [],
  emits: [],
  consumes: [],
  store: STORE["results-standings"],
  capabilities: [
    { key: "results:read", label: "See results and standings", layer: "platform" },
    { key: "results:add_run", label: "Add a run", layer: "platform" },
    { key: "results:review", label: "Confirm or flag a rider-added run", layer: "platform" },
    { key: "results:appeal", label: "Appeal a review decision", layer: "platform" },
    { key: "results:link_horse", label: "Link a result to a horse", layer: "platform" },
    { key: "results:claim_rider", label: "Claim rider records", layer: "platform" },
    { key: "results:upload", label: "Upload event results", layer: "workspace" },
    { key: "results:publish_event", label: "Turn an event's public results page on or off", layer: "workspace" },
    { key: "results:admin_review", label: "Decide reviews, appeals and claims", layer: "platform" },
    { key: "results:sources", label: "Switch results sources on or off", layer: "platform" },
    { key: "results:follow", label: "Follow horses, riders and events", layer: "platform" },
    { key: "results:challenge", label: "Start and join challenges", layer: "platform" },
    { key: "results:pick", label: "Play fan picks, votes and trivia", layer: "platform" },
    { key: "results:goal", label: "Set season goals", layer: "platform" },
    { key: "results:correction", label: "Ask for a result correction", layer: "platform" },
    { key: "results:attach_media", label: "Attach video and splits to a run", layer: "platform" },
    { key: "results:admin_boards", label: "Edit standings boards", layer: "platform" },
    { key: "results:admin_games", label: "Run fan games and trivia", layer: "platform" },
  ],
  panels: [],
} as const satisfies AppManifest;
