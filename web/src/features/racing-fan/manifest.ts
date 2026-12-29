import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Race picks and fan games. For fun and points only: no money, no odds, no links to betting.
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "racing-fan",
  name: "Racing fan",
  status: "rebuilt",
  owns: ["race_cards", "race_entries", "race_picks", "race_players", "race_scores", "race_confirms", "race_votes", "race_leagues", "race_league_seats", "fantasy_picks", "fan_scores"],
  reads: ["group_role", "group_members", "event_streams", "glossary_search", "race_board", "race_card_picks", "race_card_results", "race_confirm", "race_confirm_counts", "race_entry_form", "race_followed", "race_league_days", "race_league_list", "race_league_start", "race_open_class", "race_pick_shares", "race_show_classes", "race_vote", "race_vote_counts", "svc_race_tick", "fan_score_set", "fantasy_pick", "fantasy_leaderboard", "fan_classes", "fan_events", "fantasy_field", "fan_judge_board", "fantasy_my_picks", "fan_class_board"],
  routes: ["/race-picks", "/fan"],
  aiTools: [{ name: "race_list", risk: "read" }, { name: "race_look", risk: "read" }, { name: "my_race_picks", risk: "read" }],
  switches: ["race_best_pick", "race_shows", "race_leagues", "race_clubs", "race_votes", "race_notices", "race_soon_notices", "race_morning_line"],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["event_show"],
  consumedNodeTypes: ["person"],
  emittedEvents: [],
  graphPathways: ["racing_fan"],
  store: STORE["racing-fan"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
