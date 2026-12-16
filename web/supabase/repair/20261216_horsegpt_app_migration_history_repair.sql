-- HorseGPT APP (lbzgwhyuvgtrixmhymtu): make the migration history match the files in git.
-- WRITTEN 2026-12-16, NOT RUN. Running it needs Kinnon's yes. It changes only the history
-- table supabase_migrations.schema_migrations (the list of which files were applied). It does
-- not touch any app table, function or row.
--
-- What is wrong today (checked live 2026-12-16 ~20:55Z):
--  * 9 files were applied by psql from the MacBook and never written into the history:
--    244000 news_topics_all, 250000 hide_test_more, 251000 wiki_subject_index, 260001 bookings,
--    262000 inviter_rollups_force_rls, 263000 yalls_id_identity_links, 270000 sport_result_uploads,
--    280000 chat_list_fast, 281000 social_unread_count (all their objects ARE live).
--  * The first files were applied in pieces (p01, p02, ...) or under the time they ran, so the
--    history uses different numbers than the file names (e.g. file 20261215220000_horsegpt_wave1
--    is recorded as 20261215213621). Version 20261217270000 is recorded as role_share_links
--    but in git it is sport_result_uploads.
--  * Every live table, view and function in horsegpt, horsegpt_lockbox and yalls_id has its
--    create statement in a git migration file (checked name by name).
--  * 20261216350000_horsegpt_oauth_invites is in git but NOT live, so it is left out here.
--    The join page calls oauth_invite_claim, which does not exist live (Google/Apple sign-up
--    through an invite link fails). Applying that file is a separate database change.
--
-- After this runs, `supabase migration list` shows git and live in step, and only the
-- oauth_invites file shows as not applied.
-- UNDO: web/supabase/repair/UNDO_20261216_horsegpt_app_migration_history_repair.sql

begin;
create table if not exists supabase_migrations.schema_migrations_bak_20261216 as
  select * from supabase_migrations.schema_migrations;

delete from supabase_migrations.schema_migrations where version >= '20261215';

insert into supabase_migrations.schema_migrations (version, name) values
  ('20261215220000','horsegpt_wave1'),
  ('20261215230000','horsegpt_invites_profiles'),
  ('20261216000000','horsegpt_review_fixes'),
  ('20261216010000','horsegpt_day_one_tracks'),
  ('20261216020000','horsegpt_allow_minors'),
  ('20261216021000','horsegpt_chat_rename'),
  ('20261216100000','horsegpt_chat_support'),
  ('20261216110000','horsegpt_uploads'),
  ('20261216120000','horsegpt_horses_results'),
  ('20261216130000','horsegpt_barn_care'),
  ('20261216140000','horsegpt_profiles_social'),
  ('20261216150000','horsegpt_billing_admin'),
  ('20261216160000','horsegpt_research_memory'),
  ('20261216170000','horsegpt_close_public_names'),
  ('20261216180000','horsegpt_stripe_test_prices'),
  ('20261216190000','horsegpt_legal_requests'),
  ('20261216200000','horsegpt_affiliate_events'),
  ('20261216210000','yalls_id_window'),
  ('20261216220000','horsegpt_rate_limits'),
  ('20261216230000','horsegpt_screen_gaps'),
  ('20261216230600','horsegpt_wave6_riding_travel'),
  ('20261216235500','horsegpt_business_directory'),
  ('20261216300000','horsegpt_riding_tools'),
  ('20261216320000','horsegpt_community'),
  ('20261216330000','horsegpt_events_extra'),
  ('20261216340000','horsegpt_racing_cattle_ads'),
  ('20261217010000','horsegpt_wave5_social'),
  ('20261217020000','horsegpt_wave5_groups'),
  ('20261217030000','horsegpt_wave5_learn'),
  ('20261217040000','horsegpt_wave5_content'),
  ('20261217050000','horsegpt_wave4_market'),
  ('20261217060000','horsegpt_wave3_rules'),
  ('20261217061000','horsegpt_wave3_score_places'),
  ('20261217062000','horsegpt_wave3_draw_horse_for_staff'),
  ('20261217070000','horsegpt_wave6_fixes'),
  ('20261217070500','horsegpt_page_followers'),
  ('20261217080000','horsegpt_free_app_ai_plans'),
  ('20261217085000','horsegpt_phone_signup'),
  ('20261217090000','horsegpt_minor_commission_block'),
  ('20261217091000','horsegpt_minor_commission_teens_earn'),
  ('20261217093000','horsegpt_phone_first_v2'),
  ('20261217094000','horsegpt_listings_insert_id'),
  ('20261217095000','horsegpt_listing_alerts_policy_fix'),
  ('20261217100000','horsegpt_horse_wiki_browse'),
  ('20261217110000','horsegpt_learn_paid'),
  ('20261217113000','horsegpt_learn_affiliates'),
  ('20261217114000','horsegpt_learn_refund_hold'),
  ('20261217115000','horsegpt_learn_seller_name'),
  ('20261217120000','horsegpt_agent_actions'),
  ('20261217120500','horsegpt_foal_watch'),
  ('20261217130000','horsegpt_chat_stop_ai_cost'),
  ('20261217133000','horsegpt_page_fixes'),
  ('20261217134000','horsegpt_test_accounts'),
  ('20261217135000','horsegpt_member_handles'),
  ('20261217136000','horsegpt_wiki_subject_dedupe'),
  ('20261217137000','horsegpt_plan_daily_caps'),
  ('20261217138000','horsegpt_coaching_share_handle'),
  ('20261217139000','horsegpt_wiki_other_kind_merge'),
  ('20261217139500','horsegpt_minor_cards_visible'),
  ('20261217200000','horsegpt_db_audit_fixes'),
  ('20261217210000','horsegpt_parent_close_screens'),
  ('20261217211000','horsegpt_consent_ai_training_purpose'),
  ('20261217243000','horsegpt_registry_claims'),
  ('20261217244000','horsegpt_news_topics_all'),
  ('20261217250000','horsegpt_hide_test_more'),
  ('20261217251000','horsegpt_wiki_subject_index'),
  ('20261217260000','horsegpt_event_ticket_orders'),
  ('20261217260001','horsegpt_bookings'),
  ('20261217262000','horsegpt_inviter_rollups_force_rls'),
  ('20261217263000','yalls_id_identity_links'),
  ('20261217264000','horsegpt_one_plan_source'),
  ('20261217270000','horsegpt_sport_result_uploads'),
  ('20261217271000','horsegpt_role_share_links'),
  ('20261217280000','horsegpt_chat_list_fast'),
  ('20261217281000','horsegpt_social_unread_count'),
  ('20261217290000','horsegpt_gate_coggins'),
  ('20261217300010','horsegpt_stallion_semen_log'),
  ('20261217301000','horsegpt_member_search_handles'),
  ('20261217302000','horsegpt_record_links'),
  ('20261217302100','horsegpt_stock_any_animal'),
  ('20261217302200','horsegpt_ride_billing'),
  ('20261217303000','horsegpt_calendar_event_horses'),
  ('20261217304000','horsegpt_area_suggestions'),
  ('20261217304100','horsegpt_member_no_by_handle'),
  ('20261217304200','horsegpt_public_goals'),
  ('20261217304400','horsegpt_travel_stop_types'),
  ('20261217305000','horsegpt_account_lists_arena_merge'),
  ('20261217310000','horsegpt_speed_wiki_entries_calendar'),
  ('20261217310100','horsegpt_wiki_subjects_skip_visibility'),
  ('20261217310200','horsegpt_data_stamp'),
  ('20261217320000','horsegpt_team_join_requests'),
  ('20261217330000','horsegpt_calendar_range_fast'),
  ('20261217340000','horsegpt_admin_support_email_text'),
  ('20261217340100','horsegpt_admin_support_all_tab'),
  ('20261217350000','horsegpt_waivers');

select count(*) as rows_now from supabase_migrations.schema_migrations where version >= '20261215';
commit;
