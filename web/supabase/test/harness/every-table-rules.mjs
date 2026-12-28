// Who may read a row that isn't theirs, table by table. Everything not named here is closed to other members.
// A table that opens up, or one here that closes, fails rls_every_table.mjs until someone reads its rule and edits this list.

export const MEMBERS_READ = [
  // Lists the screens are built from.
  "academy_explainers", "ai_assistants", "ai_runtime_settings", "ai_tool_registry", "area_helpers", "barnledger_categories",
  "care_record_kinds", "commerce_rules", "features", "glossary_terms", "helper_rules", "lane2_rules",
  "lane3_app_homes", "lane3_circles", "management_areas", "match_coverage_register", "open_ag_tools",
  "papertrail_formats", "proactive_triggers", "record_types", "refresh_rules", "report_formats",
  "role_capabilities", "roles", "setup_lists", "setup_questions", "taxonomy_aliases", "trust_levels",
  "visibility_defaults",
  // Plans and prices.
  "learn_creator_plans", "learn_prices", "plan_features", "plan_limits", "plan_quotas", "plans",
  "stablebook_dna_prices",
  // Public horse, show and money records, with their sources.
  "ancestor_stubs", "data_sources", "event_templates", "event_venues", "horse_name_aliases", "knowledge_chunks", "knowledge_sources",
  "known_fact_sources", "known_facts", "lane2_money_once", "lane2_run_dedupe", "lane2_unclaimed_producers",
  "health_lists", "outbreak_alerts", "owner_of_record", "payout_rules", "program_deadlines", "programs", "result_conflict_flags",
  "result_money_fingerprints", "web_sources",
  // Boards and pages members post on for each other. Races are not here: a race made from a show's class opens only with that class, and picks
  // stay hidden until the race closes. What members do see of a typed race is tried in rls_racing_app.mjs.
  "area_suggestions", "club_barns", "corral_groups", "corral_live_rooms", "corral_posts", "event_venue_reviews", "follows",
  "fundraisers", "handles", "haul_posts", "horsepages_listings", "job_posts",
  "rehoming_listings", "seller_reviews", "sponsors", "trail_reports",
];

/** Closed until its owner or an admin opens it: the column and the values that do. */
export const OPENED_BY = {
  ai_helpers: { enabled: [true] },
  ai_jobs: { enabled: [true] },
  ai_presets: { enabled: [true] },
  animals: { visibility: ["members"] },
  auctions: { status: ["live", "closed"] },
  biz_terms: { state: ["live"] },
  booking_offers: { active: [true] },
  event_series: { is_public: [true] },
  events: { status: ["published", "live", "results_in", "final", "cancelled"] },
  facts: { visibility: ["members"] },
  feature_switches: { members_can_read: [true] },
  format_profiles: { active: [true] },
  groups: { visibility: ["members"] },
  hauler_records: { proven: [true] },
  help_articles: { published: [true] },
  helper_questions: { active: [true] },
  knowledge_notebooks: { visibility: ["public"] },
  lane2_shows: { status: ["open", "closed"] },
  learn_courses: { status: ["published"] },
  learn_patterns: { status: ["published"] },
  learn_videos: { status: ["published"] },
  listings: { status: ["active"] },
  news_sources: { status: ["ok"] },
  open_ag_web_finds: { verified: [true] },
  phone_countries: { enabled: [true] },
  posts: { audience: ["everyone"] },
  profiles: { visibility: ["members"] },
  ride_challenges: { visibility: ["public", "members"] },
  ride_routes: { visibility: ["public", "members"] },
  sport_result_uploads: { status: ["approved", "disputed"] },
  travel_stops: { status: ["listed"] },
  unclaimed_events: { status: ["unclaimed", "claimed"] },
  uploads: { visibility: ["members"] },
  video_patterns: { active: [true] },
  waiver_forms: { active: [true] },
  yallsify_sites: { published: [true] },
};

/** Readable with no sign-in. */
export const SIGNED_OUT_READ = ["academy_explainers", "horsepages_listings"];
export const SIGNED_OUT_OPENED_BY = {
  animals: { audience: ["public"] },
  phone_countries: { enabled: [true] },
  profiles: { audience: ["public"] },
};

/** The row is always the adder's own; the person column says who they trust. */
export const NAMES_SOMEONE_ELSE = ["delegates"];
