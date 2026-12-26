import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Directory and services: finding a pro, business pages, quotes and jobs, clients, booking, reviews.
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "directory-services",
  name: "Directory and services",
  status: "rebuilt",
  owns: ["admin_biz_decide", "admin_biz_term", "admin_biz_waiting", "admin_sponsor_add", "biz_ask_answer", "biz_ask_pros", "biz_ask_seen", "biz_ask_send", "biz_asks", "biz_asks_for", "biz_book", "biz_cards", "biz_client_save", "biz_clients", "biz_clients_of", "biz_counts", "biz_day_off_drop", "biz_day_off_set", "biz_days_off", "biz_deals", "biz_details", "biz_drop", "biz_edit_decide", "biz_edit_suggest", "biz_edits", "biz_fave_vote", "biz_faves", "biz_faves_list", "biz_find", "biz_job_move", "biz_jobs", "biz_jobs_of", "biz_my_vote", "biz_numbers", "biz_page", "biz_papers", "biz_pass_give", "biz_passes", "biz_photos", "biz_places", "biz_put", "biz_quote_send", "biz_quotes", "biz_review_drop", "biz_review_flag", "biz_review_flags", "biz_review_points", "biz_review_reply", "biz_review_save", "biz_reviews", "biz_reviews_of", "biz_save", "biz_search_drop", "biz_search_save", "biz_searches", "biz_seen", "biz_services", "biz_sponsored", "biz_sponsors", "biz_term_propose", "biz_terms", "biz_travel_days", "biz_visit_keep", "biz_wait", "biz_waits", "biz_want_answer", "biz_want_answers", "biz_want_save", "biz_wants", "biz_wants_list", "biz_workbook_save", "biz_workbooks", "biz_workbooks_of", "booking_extras", "booking_move", "booking_outcome", "booking_rules", "booking_rules_set", "child_bookings", "directory_save", "my_asks", "my_businesses", "my_directory_data", "providers", "run_directory_reminders", "service_directory_page"],
  reads: ["animals", "profiles"],
  routes: ["/admin/directory/waiting", "/book", "/book/[id]", "/book/manage", "/businesses", "/businesses/[slug]", "/directory", "/directory/ask", "/directory/ask-around", "/directory/ask-around/[id]", "/directory/asks", "/directory/asks/[id]", "/directory/asks/jobs", "/directory/asks/visits", "/directory/faves", "/directory/list", "/directory/pro", "/directory/pro/[id]", "/directory/pro/[id]/asks", "/directory/pro/[id]/asks/[ask]", "/directory/pro/[id]/clients", "/directory/pro/[id]/clients/[client]", "/directory/pro/[id]/jobs", "/directory/pro/[id]/page", "/directory/saved"],
  aiTools: [],
  switches: ["app_directory_services", "directory_deals", "directory_faves", "directory_quotes", "directory_reviews", "directory_sponsored", "directory_travel_days", "directory_wants", "directory_workbooks"],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["organization"],
  consumedNodeTypes: ["person"],
  emittedEvents: [],
  graphPathways: ["directory_org", "jobs_future"],
  store: STORE["directory-services"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
