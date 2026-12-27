import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Producer office: what this app owns and touches. Checked by scripts/manifest_check.py in the gate (code must match it).
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "producer-office",
  name: "Producer office",
  status: "rebuilt",
  owns: ["announcer_list", "award_drop", "award_save", "back_numbers_give", "board_extras", "can_run_event_as", "class_add_round", "class_cutoffs", "class_draw_log", "class_draws", "class_finalize", "class_live_entries", "class_own_purse", "class_payees", "class_payees_save", "class_payout_plan", "class_pays", "class_pull_runs", "class_purse", "class_ride_enter", "class_ride_times", "class_tie_roll", "draw_move", "draw_tell", "draw_together", "entry_horse_key", "entry_rider_key", "entry_scratch", "event_awards", "event_blast", "event_blasts", "event_copy", "event_series", "event_series_shows", "event_settlement", "event_template_save", "event_templates", "event_thanks", "event_thanks_can", "event_thanks_hide", "event_thanks_list", "event_thanks_save", "event_use_template", "judge_score_save", "office_save_run", "on_deck_tell", "payee_key", "payout_check_set", "payout_checks", "payout_name_save", "payout_pay", "payout_rule_save", "payout_rules", "producer_my_data", "payout_tax_list", "payouts_due", "producer_draw_class", "producer_event_report", "producer_season_report", "producer_today", "run_scores", "series_drop", "series_mine", "series_save", "series_show_set", "series_standings", "sponsor_ask", "sponsor_ask_answer", "sponsor_ask_drop", "sponsor_asks", "sponsor_asks_list", "sponsor_board", "sponsor_counts", "sponsor_offer_claim", "sponsor_offer_claims", "sponsor_offer_save", "sponsor_offer_use", "sponsor_offers", "sponsor_offers_list", "sponsor_report", "sponsor_seen", "sponsor_slot_drop", "sponsor_slot_save", "sponsor_slots"],
  reads: ["can_run_event", "classes", "entries", "event_sponsors", "events", "live_class_board", "member_card", "publish_upload", "result_correct", "result_payouts", "result_upload_rows", "result_uploads", "results", "revoke_results", "timing_upload_publish", "upload_payout_check", "upload_ready"],
  routes: ["/producer", "/producer/events/new", "/producer/events/[id]", "/producer/events/[id]/announcer/[classId]", "/producer/events/[id]/checkin", "/producer/events/[id]/export/[list]", "/producer/events/[id]/score/[classId]", "/producer/series", "/producer/series/[id]", "/producer/sheets", "/producer/sheets/[id]", "/producer/sheets/[id]/problems", "/producer/taxes", "/producer/taxes/csv", "/series/[id]", "/board/[classId]", "/print/backs/[eventId]", "/print/checks/[eventId]", "/print/day/[eventId]", "/print/draw/[classId]", "/print/flyer/[eventId]", "/print/judges/[classId]", "/print/results/[eventId]", "/print/stalls/[eventId]", "/print/thanks/[eventId]", "/admin/producer"],
  aiTools: [{ name: "producer_today", risk: "read" }, { name: "producer_class_payout", risk: "read" }, { name: "producer_up_next", risk: "read" }, { name: "producer_left_to_pay", risk: "read" }, { name: "producer_money_check", risk: "read" }],
  switches: ["producer_draw_notices", "producer_on_deck_notices", "producer_blasts", "producer_sponsor_board", "producer_sponsor_offers", "producer_thanks", "producer_ai_tools"],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["event_show", "organization"],
  consumedNodeTypes: ["person"],
  emittedEvents: [],
  graphPathways: ["producer_office"],
  store: STORE["producer-office"],
  capabilities: [],
  panels: [{ layer: "platform", label: "Payout rules and class lists", route: "/admin/producer" }],
} as const satisfies AppManifest;
