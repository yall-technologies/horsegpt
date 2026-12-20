-- Day-1 settings, flags, and setting_definitions seed. Additive.
-- Undo: supabase/undo/UNDO_20261220180700_horsegpt_day1_settings_seed.sql

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('ai_monthly_cap_usd', '500'::jsonb, false, true, 'Monthly AI spend cap in US dollars.', 'integer', 1, 100000, null, false, 'AI monthly cap', 'AI', 'USD'),
  ('ai_default_cap_usd', '500'::jsonb, false, true, 'Fallback monthly AI cap when the live row is missing.', 'integer', 1, 100000, null, false, 'AI default cap', 'AI', 'USD'),
  ('vision_daily_limit', '40'::jsonb, false, true, 'AI vision looks per member per day.', 'integer', 1, 500, null, false, 'Vision daily looks', 'AI', 'looks'),
  ('vision_match_photos', '4'::jsonb, false, true, 'Horse photos sent with a markings match.', 'integer', 1, 12, null, false, 'Vision match photos', 'AI', 'photos'),
  ('max_seats', '500'::jsonb, false, true, 'Largest seat count a barn plan may buy.', 'integer', 1, 5000, null, false, 'Max seats', 'Plans', 'seats'),
  ('follow_daily_limit', '200'::jsonb, false, true, 'Follows a member may make in one day.', 'integer', 1, 2000, null, false, 'Follows per day', 'Social', 'follows'),
  ('feed_page_size', '20'::jsonb, false, true, 'Posts loaded in one feed page.', 'integer', 5, 100, null, false, 'Feed page size', 'Social', 'posts'),
  ('upload_route_mib', '25'::jsonb, false, true, 'Largest file the upload route accepts.', 'integer', 1, 100, null, false, 'Upload route size', 'Uploads', 'MiB'),
  ('gestation_days', '340'::jsonb, false, true, 'Default mare gestation length.', 'integer', 300, 400, null, false, 'Gestation days', 'Breeding', 'days'),
  ('payout_first_pct', '50'::jsonb, false, true, 'Default first-place payout percent.', 'integer', 0, 100, null, false, 'First place percent', 'Events', 'pct'),
  ('sms_consent_version', '"2026-12-21"'::jsonb, false, true, 'Current SMS consent wording version.', 'text', null, null, 40, false, 'SMS consent version', 'Sign-in', null),
  ('ai_price_table', '{"deepseek-v4.1-flash":{"in":0.3,"out":1.2}}'::jsonb, false, true, 'AI token prices in USD per million tokens.', 'json', null, null, null, false, 'AI price table', 'AI', null),
  ('fallback_model_fast', '"deepseek-v4.1-flash"'::jsonb, false, true, 'Fallback fast model id.', 'text', null, null, 80, false, 'Fallback fast model', 'AI', null),
  ('fallback_model_tools', '"glm-5.4"'::jsonb, false, true, 'Fallback tools model id.', 'text', null, null, 80, false, 'Fallback tools model', 'AI', null),
  ('fallback_model_deep', '"kimi-k3.1-pro"'::jsonb, false, true, 'Fallback deep model id.', 'text', null, null, 80, false, 'Fallback deep model', 'AI', null),
  ('fallback_model_vision', '"gemma4:31b"'::jsonb, false, true, 'Fallback vision model id.', 'text', null, null, 80, false, 'Fallback vision model', 'AI', null),
  ('due_farrier_weeks', '8'::jsonb, false, true, 'Weeks after last farrier visit when the next is due.', 'integer', 2, 16, null, false, 'Farrier due weeks', 'DaySheet', 'weeks'),
  ('health_ai_warn_pct', '80'::jsonb, false, true, 'AI cap percent that raises a warning.', 'integer', 50, 99, null, false, 'AI warn percent', 'Health', 'pct'),
  ('health_ai_crit_pct', '95'::jsonb, false, true, 'AI cap percent that raises a critical alert.', 'integer', 80, 100, null, false, 'AI critical percent', 'Health', 'pct'),
  ('match_score_cutoff', '80'::jsonb, false, true, 'Minimum match score for horse identity merge.', 'integer', 1, 100, null, false, 'Match score cutoff', 'Matching', 'score')
on conflict (key) do nothing;

insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('phone_signin', true, false, 'Phone SMS OTP is the default sign-in path.'),
  ('tester_mode', false, false, 'Private tester gate. Off lets every signed-in member in.'),
  ('app_chat_ai', true, false, 'HorseGPT chat app switch.'),
  ('app_social_feed', true, false, 'Corral social feed switch.'),
  ('app_messages', true, false, 'BarnLine messages switch.'),
  ('app_my_horses', true, false, 'StableBook switch.'),
  ('app_horse_health', true, false, 'VetVault switch.'),
  ('app_uploads_documents', true, false, 'PaperTrail switch.'),
  ('app_barn_manager', true, false, 'BarnBoss switch.'),
  ('app_today_reminders', true, false, 'DaySheet switch.'),
  ('app_results_standings', true, false, 'StatBook switch.'),
  ('app_events_entries', true, false, 'ShowDay switch.'),
  ('app_producer_office', true, false, 'ShowOffice switch.'),
  ('app_riding_training', true, false, 'RideLog switch.'),
  ('app_video_ai', true, false, 'RunClock switch.'),
  ('app_breeding_stallions', true, false, 'StallionRow switch.'),
  ('app_directory_services', true, false, 'HorsePages switch.'),
  ('app_marketplace', true, false, 'TradingPost switch.'),
  ('app_money', true, false, 'BarnLedger switch.'),
  ('app_learn', true, false, 'SaddleAcademy switch.'),
  ('app_racing_fan', true, false, 'PostTime switch.'),
  ('app_tools', true, false, 'BarnKit switch.'),
  ('app_travel_hauling', true, false, 'HaulRoute switch.'),
  ('app_cattle_stock', true, false, 'HerdBook switch.'),
  ('app_invites_affiliates', true, false, 'InviteClub switch.'),
  ('app_app_store', true, false, 'Apps store switch.'),
  ('app_accounts_signin', true, false, 'My Account switch.'),
  ('app_trust_safety', true, false, 'Safety Center switch.'),
  ('app_plans_billing', true, false, 'Membership switch.'),
  ('app_admin_studio', true, false, 'Build Studio switch.'),
  ('app_admin_support', true, false, 'Admin Studio switch.'),
  ('app_app_shell', true, false, 'App Shell switch.'),
  ('app_core', true, false, 'Core switch.'),
  ('app_test_tooling', true, false, 'Test Tooling switch.'),
  ('app_database', true, false, 'Database switch.'),
  ('app_mail_fleet', true, false, 'Mail fleet switch.'),
  ('app_yalls_cash_wallet', true, false, 'Yalls Cash wallet switch.'),
  ('app_insurance', true, false, 'Insurance app switch.'),
  ('app_contracts_legal', true, false, 'Contracts and legal switch.'),
  ('app_jobs', true, false, 'Horse jobs switch.'),
  ('app_wiki', true, false, 'Horse wiki switch.'),
  ('app_news', true, false, 'News switch.'),
  ('app_search', true, false, 'Search switch.'),
  ('app_sponsors', true, false, 'Sponsors switch.'),
  ('app_meet', false, false, 'Meet horse people switch. 18 plus only.'),
  ('app_auctions', true, false, 'Online auctions switch.'),
  ('app_incentives', true, false, 'Incentive programs switch.'),
  ('counsel_branded_debit', false, true, 'Branded debit cards stay off until counsel says yes.'),
  ('counsel_token', false, true, 'Token stays off until counsel says yes.'),
  ('counsel_points_public', false, true, 'Non-internal Points stay off until counsel says yes.'),
  ('payout_freeze', false, true, 'Freeze payouts. Needs step-up re-auth.'),
  ('scraper_kill', false, false, 'Stop ingestion scrapers. Needs step-up re-auth.'),
  ('maintenance_mode', false, false, 'Maintenance mode. Needs step-up re-auth.')
on conflict (key) do nothing;

insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'core', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit,
       coalesce(s.label, s.key), s.description, case when s.key like 'health_%' then 'high' else 'low' end
  from horsegpt.system_settings s
 where s.key in (
   'ai_monthly_cap_usd','ai_default_cap_usd','vision_daily_limit','vision_match_photos','max_seats',
   'follow_daily_limit','feed_page_size','upload_route_mib','gestation_days','payout_first_pct',
   'sms_consent_version','ai_price_table','fallback_model_fast','fallback_model_tools','fallback_model_deep',
   'fallback_model_vision','due_farrier_weeks','health_ai_warn_pct','health_ai_crit_pct','match_score_cutoff'
 )
on conflict (key) do nothing;
