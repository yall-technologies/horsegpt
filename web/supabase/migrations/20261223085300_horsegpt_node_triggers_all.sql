-- A row gets its node and links the moment it is saved, in every table. The giant lists and busy logs are the exception:
-- their rows become a node when first linked to a horse, show or rider, or when an admin looks one up.
-- Undo: web/supabase/undo/UNDO_20261223085300_horsegpt_node_triggers_all.sql

create or replace function core.sync_table(p_table text, p_nodes boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_table = 'animal_parentage' then perform core.sync_row('animal_parentage', to_jsonb(r), p_nodes) from horsegpt.animal_parentage r;
  elsif p_table = 'animal_ties' then perform core.sync_row('animal_ties', to_jsonb(r), p_nodes) from horsegpt.animal_ties r;
  elsif p_table = 'barn_horses' then perform core.sync_row('barn_horses', to_jsonb(r), p_nodes) from horsegpt.barn_horses r;
  elsif p_table = 'barn_members' then perform core.sync_row('barn_members', to_jsonb(r), p_nodes) from horsegpt.barn_members r;
  elsif p_table = 'barn_places' then perform core.sync_row('barn_places', to_jsonb(r), p_nodes) from horsegpt.barn_places r;
  elsif p_table = 'breedings' then perform core.sync_row('breedings', to_jsonb(r), p_nodes) from horsegpt.breedings r;
  elsif p_table = 'calendar_events' then perform core.sync_row('calendar_events', to_jsonb(r), p_nodes) from horsegpt.calendar_events r;
  elsif p_table = 'care_records' then perform core.sync_row('care_records', to_jsonb(r), p_nodes) from horsegpt.care_records r;
  elsif p_table = 'classes' then perform core.sync_row('classes', to_jsonb(r), p_nodes) from horsegpt.classes r;
  elsif p_table = 'client_invoices' then perform core.sync_row('client_invoices', to_jsonb(r), p_nodes) from horsegpt.client_invoices r;
  elsif p_table = 'entries' then perform core.sync_row('entries', to_jsonb(r), p_nodes) from horsegpt.entries r;
  elsif p_table = 'equipment' then perform core.sync_row('equipment', to_jsonb(r), p_nodes) from horsegpt.equipment r;
  elsif p_table = 'expenses' then perform core.sync_row('expenses', to_jsonb(r), p_nodes) from horsegpt.expenses r;
  elsif p_table = 'follows' then perform core.sync_row('follows', to_jsonb(r), p_nodes) from horsegpt.follows r;
  elsif p_table = 'goals' then perform core.sync_row('goals', to_jsonb(r), p_nodes) from horsegpt.goals r;
  elsif p_table = 'groups' then perform core.sync_row('groups', to_jsonb(r), p_nodes) from horsegpt.groups r;
  elsif p_table = 'learn_courses' then perform core.sync_row('learn_courses', to_jsonb(r), p_nodes) from horsegpt.learn_courses r;
  elsif p_table = 'listings' then perform core.sync_row('listings', to_jsonb(r), p_nodes) from horsegpt.listings r;
  elsif p_table = 'memberships' then perform core.sync_row('memberships', to_jsonb(r), p_nodes) from horsegpt.memberships r;
  elsif p_table = 'posts' then perform core.sync_row('posts', to_jsonb(r), p_nodes) from horsegpt.posts r;
  elsif p_table = 'producer_applications' then perform core.sync_row('producer_applications', to_jsonb(r), p_nodes) from horsegpt.producer_applications r;
  elsif p_table = 'programs' then perform core.sync_row('programs', to_jsonb(r), p_nodes) from horsegpt.programs r;
  elsif p_table = 'providers' then perform core.sync_row('providers', to_jsonb(r), p_nodes) from horsegpt.providers r;
  elsif p_table = 'results' then perform core.sync_row('results', to_jsonb(r), p_nodes) from horsegpt.results r;
  elsif p_table = 'training_logs' then perform core.sync_row('training_logs', to_jsonb(r), p_nodes) from horsegpt.training_logs r;
  elsif p_table = 'trips' then perform core.sync_row('trips', to_jsonb(r), p_nodes) from horsegpt.trips r;
  elsif p_table = 'unclaimed_events' then perform core.sync_row('unclaimed_events', to_jsonb(r), p_nodes) from horsegpt.unclaimed_events r;
  elsif p_table = 'uploads' then perform core.sync_row('uploads', to_jsonb(r), p_nodes) from horsegpt.uploads r;
  elsif p_table = 'academy_explainers' then perform core.sync_row('academy_explainers', to_jsonb(r), p_nodes) from horsegpt.academy_explainers r;
  elsif p_table = 'acrebook_parcels' then perform core.sync_row('acrebook_parcels', to_jsonb(r), p_nodes) from horsegpt.acrebook_parcels r;
  elsif p_table = 'add_later' then perform core.sync_row('add_later', to_jsonb(r), p_nodes) from horsegpt.add_later r;
  elsif p_table = 'admin_alerts' then perform core.sync_row('admin_alerts', to_jsonb(r), p_nodes) from horsegpt.admin_alerts r;
  elsif p_table = 'admin_webauthn_credentials' then perform core.sync_row('admin_webauthn_credentials', to_jsonb(r), p_nodes) from horsegpt.admin_webauthn_credentials r;
  elsif p_table = 'admins' then perform core.sync_row('admins', to_jsonb(r), p_nodes) from horsegpt.admins r;
  elsif p_table = 'affiliate_downline' then perform core.sync_row('affiliate_downline', to_jsonb(r), p_nodes) from horsegpt.affiliate_downline r;
  elsif p_table = 'affiliate_gate2' then perform core.sync_row('affiliate_gate2', to_jsonb(r), p_nodes) from horsegpt.affiliate_gate2 r;
  elsif p_table = 'affiliate_ledger' then perform core.sync_row('affiliate_ledger', to_jsonb(r), p_nodes) from horsegpt.affiliate_ledger r;
  elsif p_table = 'affiliate_tax_year' then perform core.sync_row('affiliate_tax_year', to_jsonb(r), p_nodes) from horsegpt.affiliate_tax_year r;
  elsif p_table = 'agent_action_undo' then perform core.sync_row('agent_action_undo', to_jsonb(r), p_nodes) from horsegpt.agent_action_undo r;
  elsif p_table = 'agent_actions' then perform core.sync_row('agent_actions', to_jsonb(r), p_nodes) from horsegpt.agent_actions r;
  elsif p_table = 'ai_accounts' then perform core.sync_row('ai_accounts', to_jsonb(r), p_nodes) from horsegpt.ai_accounts r;
  elsif p_table = 'ai_alerts' then perform core.sync_row('ai_alerts', to_jsonb(r), p_nodes) from ident.things t join horsegpt.ai_alerts r on r.id = t.thing_uuid where t.home_table = 'horsegpt.ai_alerts';
  elsif p_table = 'ai_assistants' then perform core.sync_row('ai_assistants', to_jsonb(r), p_nodes) from horsegpt.ai_assistants r;
  elsif p_table = 'ai_helpers' then perform core.sync_row('ai_helpers', to_jsonb(r), p_nodes) from horsegpt.ai_helpers r;
  elsif p_table = 'ai_jobs' then perform core.sync_row('ai_jobs', to_jsonb(r), p_nodes) from horsegpt.ai_jobs r;
  elsif p_table = 'ai_models' then perform core.sync_row('ai_models', to_jsonb(r), p_nodes) from horsegpt.ai_models r;
  elsif p_table = 'ai_preset_models' then perform core.sync_row('ai_preset_models', to_jsonb(r), p_nodes) from horsegpt.ai_preset_models r;
  elsif p_table = 'ai_presets' then perform core.sync_row('ai_presets', to_jsonb(r), p_nodes) from horsegpt.ai_presets r;
  elsif p_table = 'ai_reviews' then perform core.sync_row('ai_reviews', to_jsonb(r), p_nodes) from horsegpt.ai_reviews r;
  elsif p_table = 'ai_runtime_settings' then perform core.sync_row('ai_runtime_settings', to_jsonb(r), p_nodes) from horsegpt.ai_runtime_settings r;
  elsif p_table = 'ai_specialists' then perform core.sync_row('ai_specialists', to_jsonb(r), p_nodes) from horsegpt.ai_specialists r;
  elsif p_table = 'ai_tool_registry' then perform core.sync_row('ai_tool_registry', to_jsonb(r), p_nodes) from horsegpt.ai_tool_registry r;
  elsif p_table = 'ai_usage' then perform core.sync_row('ai_usage', to_jsonb(r), p_nodes) from ident.things t join horsegpt.ai_usage r on r.row_uuid = t.thing_uuid where t.home_table = 'horsegpt.ai_usage';
  elsif p_table = 'ancestor_stubs' then perform core.sync_row('ancestor_stubs', to_jsonb(r), p_nodes) from horsegpt.ancestor_stubs r;
  elsif p_table = 'animal_disputes' then perform core.sync_row('animal_disputes', to_jsonb(r), p_nodes) from horsegpt.animal_disputes r;
  elsif p_table = 'animal_leases' then perform core.sync_row('animal_leases', to_jsonb(r), p_nodes) from horsegpt.animal_leases r;
  elsif p_table = 'animal_liens' then perform core.sync_row('animal_liens', to_jsonb(r), p_nodes) from horsegpt.animal_liens r;
  elsif p_table = 'animal_photos' then perform core.sync_row('animal_photos', to_jsonb(r), p_nodes) from horsegpt.animal_photos r;
  elsif p_table = 'animal_transfers' then perform core.sync_row('animal_transfers', to_jsonb(r), p_nodes) from horsegpt.animal_transfers r;
  elsif p_table = 'answer_cache' then perform core.sync_row('answer_cache', to_jsonb(r), p_nodes) from ident.things t join horsegpt.answer_cache r on r.id = t.thing_uuid where t.home_table = 'horsegpt.answer_cache';
  elsif p_table = 'answer_cache_deps' then perform core.sync_row('answer_cache_deps', to_jsonb(r), p_nodes) from ident.things t join horsegpt.answer_cache_deps r on r.id = t.thing_uuid where t.home_table = 'horsegpt.answer_cache_deps';
  elsif p_table = 'answer_feedback' then perform core.sync_row('answer_feedback', to_jsonb(r), p_nodes) from horsegpt.answer_feedback r;
  elsif p_table = 'answer_reports' then perform core.sync_row('answer_reports', to_jsonb(r), p_nodes) from horsegpt.answer_reports r;
  elsif p_table = 'answer_reward_credits' then perform core.sync_row('answer_reward_credits', to_jsonb(r), p_nodes) from horsegpt.answer_reward_credits r;
  elsif p_table = 'answer_test_questions' then perform core.sync_row('answer_test_questions', to_jsonb(r), p_nodes) from horsegpt.answer_test_questions r;
  elsif p_table = 'answer_test_results' then perform core.sync_row('answer_test_results', to_jsonb(r), p_nodes) from horsegpt.answer_test_results r;
  elsif p_table = 'answer_test_runs' then perform core.sync_row('answer_test_runs', to_jsonb(r), p_nodes) from horsegpt.answer_test_runs r;
  elsif p_table = 'app_runs' then perform core.sync_row('app_runs', to_jsonb(r), p_nodes) from horsegpt.app_runs r;
  elsif p_table = 'area_helpers' then perform core.sync_row('area_helpers', to_jsonb(r), p_nodes) from horsegpt.area_helpers r;
  elsif p_table = 'area_suggestion_votes' then perform core.sync_row('area_suggestion_votes', to_jsonb(r), p_nodes) from horsegpt.area_suggestion_votes r;
  elsif p_table = 'area_suggestions' then perform core.sync_row('area_suggestions', to_jsonb(r), p_nodes) from horsegpt.area_suggestions r;
  elsif p_table = 'arena_designs' then perform core.sync_row('arena_designs', to_jsonb(r), p_nodes) from horsegpt.arena_designs r;
  elsif p_table = 'arena_layouts' then perform core.sync_row('arena_layouts', to_jsonb(r), p_nodes) from horsegpt.arena_layouts r;
  elsif p_table = 'auction_bids' then perform core.sync_row('auction_bids', to_jsonb(r), p_nodes) from horsegpt.auction_bids r;
  elsif p_table = 'auction_lots' then perform core.sync_row('auction_lots', to_jsonb(r), p_nodes) from horsegpt.auction_lots r;
  elsif p_table = 'auctions' then perform core.sync_row('auctions', to_jsonb(r), p_nodes) from horsegpt.auctions r;
  elsif p_table = 'audit_log' then perform core.sync_row('audit_log', to_jsonb(r), p_nodes) from ident.things t join horsegpt.audit_log r on r.row_uuid = t.thing_uuid where t.home_table = 'horsegpt.audit_log';
  elsif p_table = 'barn_announcements' then perform core.sync_row('barn_announcements', to_jsonb(r), p_nodes) from horsegpt.barn_announcements r;
  elsif p_table = 'barn_cameras' then perform core.sync_row('barn_cameras', to_jsonb(r), p_nodes) from horsegpt.barn_cameras r;
  elsif p_table = 'barn_messages' then perform core.sync_row('barn_messages', to_jsonb(r), p_nodes) from horsegpt.barn_messages r;
  elsif p_table = 'barnboss_chores' then perform core.sync_row('barnboss_chores', to_jsonb(r), p_nodes) from horsegpt.barnboss_chores r;
  elsif p_table = 'barnboss_feed_boards' then perform core.sync_row('barnboss_feed_boards', to_jsonb(r), p_nodes) from horsegpt.barnboss_feed_boards r;
  elsif p_table = 'barnboss_free_text' then perform core.sync_row('barnboss_free_text', to_jsonb(r), p_nodes) from horsegpt.barnboss_free_text r;
  elsif p_table = 'barnboss_outbox' then perform core.sync_row('barnboss_outbox', to_jsonb(r), p_nodes) from ident.things t join horsegpt.barnboss_outbox r on r.id = t.thing_uuid where t.home_table = 'horsegpt.barnboss_outbox';
  elsif p_table = 'barnkit_items' then perform core.sync_row('barnkit_items', to_jsonb(r), p_nodes) from horsegpt.barnkit_items r;
  elsif p_table = 'barnledger_categories' then perform core.sync_row('barnledger_categories', to_jsonb(r), p_nodes) from horsegpt.barnledger_categories r;
  elsif p_table = 'barnledger_entries' then perform core.sync_row('barnledger_entries', to_jsonb(r), p_nodes) from horsegpt.barnledger_entries r;
  elsif p_table = 'barnledger_invoices' then perform core.sync_row('barnledger_invoices', to_jsonb(r), p_nodes) from horsegpt.barnledger_invoices r;
  elsif p_table = 'barnledger_mileage' then perform core.sync_row('barnledger_mileage', to_jsonb(r), p_nodes) from horsegpt.barnledger_mileage r;
  elsif p_table = 'barnledger_receipts' then perform core.sync_row('barnledger_receipts', to_jsonb(r), p_nodes) from horsegpt.barnledger_receipts r;
  elsif p_table = 'barnline_messages' then perform core.sync_row('barnline_messages', to_jsonb(r), p_nodes) from horsegpt.barnline_messages r;
  elsif p_table = 'barnline_threads' then perform core.sync_row('barnline_threads', to_jsonb(r), p_nodes) from horsegpt.barnline_threads r;
  elsif p_table = 'barnpets_animals' then perform core.sync_row('barnpets_animals', to_jsonb(r), p_nodes) from horsegpt.barnpets_animals r;
  elsif p_table = 'billing_notices_sent' then perform core.sync_row('billing_notices_sent', to_jsonb(r), p_nodes) from ident.things t join horsegpt.billing_notices_sent r on r.row_uuid = t.thing_uuid where t.home_table = 'horsegpt.billing_notices_sent';
  elsif p_table = 'blocks' then perform core.sync_row('blocks', to_jsonb(r), p_nodes) from horsegpt.blocks r;
  elsif p_table = 'bloodline_watches' then perform core.sync_row('bloodline_watches', to_jsonb(r), p_nodes) from horsegpt.bloodline_watches r;
  elsif p_table = 'board_plans' then perform core.sync_row('board_plans', to_jsonb(r), p_nodes) from horsegpt.board_plans r;
  elsif p_table = 'booking_offers' then perform core.sync_row('booking_offers', to_jsonb(r), p_nodes) from horsegpt.booking_offers r;
  elsif p_table = 'booking_slots' then perform core.sync_row('booking_slots', to_jsonb(r), p_nodes) from horsegpt.booking_slots r;
  elsif p_table = 'bookings' then perform core.sync_row('bookings', to_jsonb(r), p_nodes) from horsegpt.bookings r;
  elsif p_table = 'brandbook_marks' then perform core.sync_row('brandbook_marks', to_jsonb(r), p_nodes) from horsegpt.brandbook_marks r;
  elsif p_table = 'builder_runs' then perform core.sync_row('builder_runs', to_jsonb(r), p_nodes) from horsegpt.builder_runs r;
  elsif p_table = 'business_ai_questions' then perform core.sync_row('business_ai_questions', to_jsonb(r), p_nodes) from horsegpt.business_ai_questions r;
  elsif p_table = 'business_enquiries' then perform core.sync_row('business_enquiries', to_jsonb(r), p_nodes) from horsegpt.business_enquiries r;
  elsif p_table = 'business_links' then perform core.sync_row('business_links', to_jsonb(r), p_nodes) from horsegpt.business_links r;
  elsif p_table = 'business_scheduled_posts' then perform core.sync_row('business_scheduled_posts', to_jsonb(r), p_nodes) from horsegpt.business_scheduled_posts r;
  elsif p_table = 'business_team_roles' then perform core.sync_row('business_team_roles', to_jsonb(r), p_nodes) from horsegpt.business_team_roles r;
  elsif p_table = 'calendar_event_animals' then perform core.sync_row('calendar_event_animals', to_jsonb(r), p_nodes) from horsegpt.calendar_event_animals r;
  elsif p_table = 'calendar_feeds' then perform core.sync_row('calendar_feeds', to_jsonb(r), p_nodes) from horsegpt.calendar_feeds r;
  elsif p_table = 'calendar_occurrences' then perform core.sync_row('calendar_occurrences', to_jsonb(r), p_nodes) from horsegpt.calendar_occurrences r;
  elsif p_table = 'care_helper_asks' then perform core.sync_row('care_helper_asks', to_jsonb(r), p_nodes) from horsegpt.care_helper_asks r;
  elsif p_table = 'care_invites' then perform core.sync_row('care_invites', to_jsonb(r), p_nodes) from horsegpt.care_invites r;
  elsif p_table = 'care_notification_prefs' then perform core.sync_row('care_notification_prefs', to_jsonb(r), p_nodes) from horsegpt.care_notification_prefs r;
  elsif p_table = 'care_notifications' then perform core.sync_row('care_notifications', to_jsonb(r), p_nodes) from ident.things t join horsegpt.care_notifications r on r.id = t.thing_uuid where t.home_table = 'horsegpt.care_notifications';
  elsif p_table = 'care_record_kinds' then perform core.sync_row('care_record_kinds', to_jsonb(r), p_nodes) from horsegpt.care_record_kinds r;
  elsif p_table = 'cash_transfers' then perform core.sync_row('cash_transfers', to_jsonb(r), p_nodes) from horsegpt.cash_transfers r;
  elsif p_table = 'cash_wallets' then perform core.sync_row('cash_wallets', to_jsonb(r), p_nodes) from horsegpt.cash_wallets r;
  elsif p_table = 'change_requests' then perform core.sync_row('change_requests', to_jsonb(r), p_nodes) from horsegpt.change_requests r;
  elsif p_table = 'chat_stops' then perform core.sync_row('chat_stops', to_jsonb(r), p_nodes) from ident.things t join horsegpt.chat_stops r on r.row_uuid = t.thing_uuid where t.home_table = 'horsegpt.chat_stops';
  elsif p_table = 'checklist_ticks' then perform core.sync_row('checklist_ticks', to_jsonb(r), p_nodes) from horsegpt.checklist_ticks r;
  elsif p_table = 'checklists' then perform core.sync_row('checklists', to_jsonb(r), p_nodes) from horsegpt.checklists r;
  elsif p_table = 'checkout_intents' then perform core.sync_row('checkout_intents', to_jsonb(r), p_nodes) from horsegpt.checkout_intents r;
  elsif p_table = 'claim_match_queue' then perform core.sync_row('claim_match_queue', to_jsonb(r), p_nodes) from horsegpt.claim_match_queue r;
  elsif p_table = 'class_divisions' then perform core.sync_row('class_divisions', to_jsonb(r), p_nodes) from horsegpt.class_divisions r;
  elsif p_table = 'client_contracts' then perform core.sync_row('client_contracts', to_jsonb(r), p_nodes) from horsegpt.client_contracts r;
  elsif p_table = 'club_barns' then perform core.sync_row('club_barns', to_jsonb(r), p_nodes) from horsegpt.club_barns r;
  elsif p_table = 'commerce_rules' then perform core.sync_row('commerce_rules', to_jsonb(r), p_nodes) from horsegpt.commerce_rules r;
  elsif p_table = 'contact_optouts' then perform core.sync_row('contact_optouts', to_jsonb(r), p_nodes) from horsegpt.contact_optouts r;
  elsif p_table = 'corral_groups' then perform core.sync_row('corral_groups', to_jsonb(r), p_nodes) from horsegpt.corral_groups r;
  elsif p_table = 'corral_live_rooms' then perform core.sync_row('corral_live_rooms', to_jsonb(r), p_nodes) from horsegpt.corral_live_rooms r;
  elsif p_table = 'corral_posts' then perform core.sync_row('corral_posts', to_jsonb(r), p_nodes) from horsegpt.corral_posts r;
  elsif p_table = 'countertop_tickets' then perform core.sync_row('countertop_tickets', to_jsonb(r), p_nodes) from horsegpt.countertop_tickets r;
  elsif p_table = 'country_allowlist' then perform core.sync_row('country_allowlist', to_jsonb(r), p_nodes) from horsegpt.country_allowlist r;
  elsif p_table = 'creator_earnings' then perform core.sync_row('creator_earnings', to_jsonb(r), p_nodes) from horsegpt.creator_earnings r;
  elsif p_table = 'crewpay_runs' then perform core.sync_row('crewpay_runs', to_jsonb(r), p_nodes) from horsegpt.crewpay_runs r;
  elsif p_table = 'crm_broadcasts' then perform core.sync_row('crm_broadcasts', to_jsonb(r), p_nodes) from horsegpt.crm_broadcasts r;
  elsif p_table = 'crm_export_audit' then perform core.sync_row('crm_export_audit', to_jsonb(r), p_nodes) from horsegpt.crm_export_audit r;
  elsif p_table = 'crm_export_tokens' then perform core.sync_row('crm_export_tokens', to_jsonb(r), p_nodes) from horsegpt.crm_export_tokens r;
  elsif p_table = 'crm_follows' then perform core.sync_row('crm_follows', to_jsonb(r), p_nodes) from horsegpt.crm_follows r;
  elsif p_table = 'crm_subscriptions' then perform core.sync_row('crm_subscriptions', to_jsonb(r), p_nodes) from horsegpt.crm_subscriptions r;
  elsif p_table = 'crm_who_has_me' then perform core.sync_row('crm_who_has_me', to_jsonb(r), p_nodes) from horsegpt.crm_who_has_me r;
  elsif p_table = 'data_fix_events' then perform core.sync_row('data_fix_events', to_jsonb(r), p_nodes) from horsegpt.data_fix_events r;
  elsif p_table = 'data_fixes' then perform core.sync_row('data_fixes', to_jsonb(r), p_nodes) from horsegpt.data_fixes r;
  elsif p_table = 'data_requests' then perform core.sync_row('data_requests', to_jsonb(r), p_nodes) from horsegpt.data_requests r;
  elsif p_table = 'data_sources' then perform core.sync_row('data_sources', to_jsonb(r), p_nodes) from horsegpt.data_sources r;
  elsif p_table = 'daysheet_action_cards' then perform core.sync_row('daysheet_action_cards', to_jsonb(r), p_nodes) from horsegpt.daysheet_action_cards r;
  elsif p_table = 'daysheet_staff_reminders' then perform core.sync_row('daysheet_staff_reminders', to_jsonb(r), p_nodes) from horsegpt.daysheet_staff_reminders r;
  elsif p_table = 'daysheet_voice_logs' then perform core.sync_row('daysheet_voice_logs', to_jsonb(r), p_nodes) from horsegpt.daysheet_voice_logs r;
  elsif p_table = 'dealpapers' then perform core.sync_row('dealpapers', to_jsonb(r), p_nodes) from horsegpt.dealpapers r;
  elsif p_table = 'delegates' then perform core.sync_row('delegates', to_jsonb(r), p_nodes) from horsegpt.delegates r;
  elsif p_table = 'directory_claim_invites' then perform core.sync_row('directory_claim_invites', to_jsonb(r), p_nodes) from horsegpt.directory_claim_invites r;
  elsif p_table = 'edit_registry' then perform core.sync_row('edit_registry', to_jsonb(r), p_nodes) from horsegpt.edit_registry r;
  elsif p_table = 'entry_extras' then perform core.sync_row('entry_extras', to_jsonb(r), p_nodes) from horsegpt.entry_extras r;
  elsif p_table = 'evening_reports' then perform core.sync_row('evening_reports', to_jsonb(r), p_nodes) from horsegpt.evening_reports r;
  elsif p_table = 'event_claims' then perform core.sync_row('event_claims', to_jsonb(r), p_nodes) from horsegpt.event_claims r;
  elsif p_table = 'event_extras' then perform core.sync_row('event_extras', to_jsonb(r), p_nodes) from horsegpt.event_extras r;
  elsif p_table = 'event_reminders' then perform core.sync_row('event_reminders', to_jsonb(r), p_nodes) from horsegpt.event_reminders r;
  elsif p_table = 'event_rsvps' then perform core.sync_row('event_rsvps', to_jsonb(r), p_nodes) from horsegpt.event_rsvps r;
  elsif p_table = 'event_sanctions' then perform core.sync_row('event_sanctions', to_jsonb(r), p_nodes) from horsegpt.event_sanctions r;
  elsif p_table = 'event_saves' then perform core.sync_row('event_saves', to_jsonb(r), p_nodes) from horsegpt.event_saves r;
  elsif p_table = 'event_schedule' then perform core.sync_row('event_schedule', to_jsonb(r), p_nodes) from horsegpt.event_schedule r;
  elsif p_table = 'event_sponsors' then perform core.sync_row('event_sponsors', to_jsonb(r), p_nodes) from horsegpt.event_sponsors r;
  elsif p_table = 'event_staff' then perform core.sync_row('event_staff', to_jsonb(r), p_nodes) from horsegpt.event_staff r;
  elsif p_table = 'event_streams' then perform core.sync_row('event_streams', to_jsonb(r), p_nodes) from horsegpt.event_streams r;
  elsif p_table = 'event_ticket_orders' then perform core.sync_row('event_ticket_orders', to_jsonb(r), p_nodes) from horsegpt.event_ticket_orders r;
  elsif p_table = 'event_ticket_types' then perform core.sync_row('event_ticket_types', to_jsonb(r), p_nodes) from horsegpt.event_ticket_types r;
  elsif p_table = 'event_updates' then perform core.sync_row('event_updates', to_jsonb(r), p_nodes) from horsegpt.event_updates r;
  elsif p_table = 'event_visit_info' then perform core.sync_row('event_visit_info', to_jsonb(r), p_nodes) from horsegpt.event_visit_info r;
  elsif p_table = 'expense_splits' then perform core.sync_row('expense_splits', to_jsonb(r), p_nodes) from horsegpt.expense_splits r;
  elsif p_table = 'extraction_jobs' then perform core.sync_row('extraction_jobs', to_jsonb(r), p_nodes) from horsegpt.extraction_jobs r;
  elsif p_table = 'fact_change_log' then perform core.sync_row('fact_change_log', to_jsonb(r), p_nodes) from ident.things t join horsegpt.fact_change_log r on r.row_uuid = t.thing_uuid where t.home_table = 'horsegpt.fact_change_log';
  elsif p_table = 'fact_disputes' then perform core.sync_row('fact_disputes', to_jsonb(r), p_nodes) from horsegpt.fact_disputes r;
  elsif p_table = 'fact_proposals' then perform core.sync_row('fact_proposals', to_jsonb(r), p_nodes) from horsegpt.fact_proposals r;
  elsif p_table = 'fact_votes' then perform core.sync_row('fact_votes', to_jsonb(r), p_nodes) from horsegpt.fact_votes r;
  elsif p_table = 'facts' then perform core.sync_row('facts', to_jsonb(r), p_nodes) from horsegpt.facts r;
  elsif p_table = 'fan_scores' then perform core.sync_row('fan_scores', to_jsonb(r), p_nodes) from horsegpt.fan_scores r;
  elsif p_table = 'fantasy_picks' then perform core.sync_row('fantasy_picks', to_jsonb(r), p_nodes) from horsegpt.fantasy_picks r;
  elsif p_table = 'farmfund_shares' then perform core.sync_row('farmfund_shares', to_jsonb(r), p_nodes) from horsegpt.farmfund_shares r;
  elsif p_table = 'feature_flags' then perform core.sync_row('feature_flags', to_jsonb(r), p_nodes) from horsegpt.feature_flags r;
  elsif p_table = 'feature_switches' then perform core.sync_row('feature_switches', to_jsonb(r), p_nodes) from horsegpt.feature_switches r;
  elsif p_table = 'features' then perform core.sync_row('features', to_jsonb(r), p_nodes) from horsegpt.features r;
  elsif p_table = 'feed_items' then perform core.sync_row('feed_items', to_jsonb(r), p_nodes) from horsegpt.feed_items r;
  elsif p_table = 'feed_plans' then perform core.sync_row('feed_plans', to_jsonb(r), p_nodes) from horsegpt.feed_plans r;
  elsif p_table = 'feed_ticks' then perform core.sync_row('feed_ticks', to_jsonb(r), p_nodes) from horsegpt.feed_ticks r;
  elsif p_table = 'field_corrections' then perform core.sync_row('field_corrections', to_jsonb(r), p_nodes) from horsegpt.field_corrections r;
  elsif p_table = 'field_privacy' then perform core.sync_row('field_privacy', to_jsonb(r), p_nodes) from horsegpt.field_privacy r;
  elsif p_table = 'format_profiles' then perform core.sync_row('format_profiles', to_jsonb(r), p_nodes) from horsegpt.format_profiles r;
  elsif p_table = 'fundraiser_donations' then perform core.sync_row('fundraiser_donations', to_jsonb(r), p_nodes) from horsegpt.fundraiser_donations r;
  elsif p_table = 'fundraisers' then perform core.sync_row('fundraisers', to_jsonb(r), p_nodes) from horsegpt.fundraisers r;
  elsif p_table = 'glossary_terms' then perform core.sync_row('glossary_terms', to_jsonb(r), p_nodes) from horsegpt.glossary_terms r;
  elsif p_table = 'goal_logs' then perform core.sync_row('goal_logs', to_jsonb(r), p_nodes) from horsegpt.goal_logs r;
  elsif p_table = 'group_members' then perform core.sync_row('group_members', to_jsonb(r), p_nodes) from horsegpt.group_members r;
  elsif p_table = 'group_posts' then perform core.sync_row('group_posts', to_jsonb(r), p_nodes) from horsegpt.group_posts r;
  elsif p_table = 'handles' then perform core.sync_row('handles', to_jsonb(r), p_nodes) from horsegpt.handles r;
  elsif p_table = 'haul_posts' then perform core.sync_row('haul_posts', to_jsonb(r), p_nodes) from horsegpt.haul_posts r;
  elsif p_table = 'haul_trip_shares' then perform core.sync_row('haul_trip_shares', to_jsonb(r), p_nodes) from horsegpt.haul_trip_shares r;
  elsif p_table = 'haulroute_roster' then perform core.sync_row('haulroute_roster', to_jsonb(r), p_nodes) from horsegpt.haulroute_roster r;
  elsif p_table = 'haulroute_trips' then perform core.sync_row('haulroute_trips', to_jsonb(r), p_nodes) from horsegpt.haulroute_trips r;
  elsif p_table = 'hayfield_lots' then perform core.sync_row('hayfield_lots', to_jsonb(r), p_nodes) from horsegpt.hayfield_lots r;
  elsif p_table = 'help_articles' then perform core.sync_row('help_articles', to_jsonb(r), p_nodes) from horsegpt.help_articles r;
  elsif p_table = 'helper_questions' then perform core.sync_row('helper_questions', to_jsonb(r), p_nodes) from horsegpt.helper_questions r;
  elsif p_table = 'helper_rules' then perform core.sync_row('helper_rules', to_jsonb(r), p_nodes) from horsegpt.helper_rules r;
  elsif p_table = 'herdbook_animals' then perform core.sync_row('herdbook_animals', to_jsonb(r), p_nodes) from horsegpt.herdbook_animals r;
  elsif p_table = 'homestead_places' then perform core.sync_row('homestead_places', to_jsonb(r), p_nodes) from horsegpt.homestead_places r;
  elsif p_table = 'horse_field_settings' then perform core.sync_row('horse_field_settings', to_jsonb(r), p_nodes) from horsegpt.horse_field_settings r;
  elsif p_table = 'horse_limits' then perform core.sync_row('horse_limits', to_jsonb(r), p_nodes) from horsegpt.horse_limits r;
  elsif p_table = 'horse_links' then perform core.sync_row('horse_links', to_jsonb(r), p_nodes) from horsegpt.horse_links r;
  elsif p_table = 'horse_name_aliases' then perform core.sync_row('horse_name_aliases', to_jsonb(r), p_nodes) from horsegpt.horse_name_aliases r;
  elsif p_table = 'horse_ownership_shares' then perform core.sync_row('horse_ownership_shares', to_jsonb(r), p_nodes) from horsegpt.horse_ownership_shares r;
  elsif p_table = 'horse_revisions' then perform core.sync_row('horse_revisions', to_jsonb(r), p_nodes) from horsegpt.horse_revisions r;
  elsif p_table = 'horse_shares' then perform core.sync_row('horse_shares', to_jsonb(r), p_nodes) from horsegpt.horse_shares r;
  elsif p_table = 'horse_uses' then perform core.sync_row('horse_uses', to_jsonb(r), p_nodes) from horsegpt.horse_uses r;
  elsif p_table = 'horsepages_listings' then perform core.sync_row('horsepages_listings', to_jsonb(r), p_nodes) from horsegpt.horsepages_listings r;
  elsif p_table = 'idempotency_keys' then perform core.sync_row('idempotency_keys', to_jsonb(r), p_nodes) from ident.things t join horsegpt.idempotency_keys r on r.id = t.thing_uuid where t.home_table = 'horsegpt.idempotency_keys';
  elsif p_table = 'impersonation_sessions' then perform core.sync_row('impersonation_sessions', to_jsonb(r), p_nodes) from horsegpt.impersonation_sessions r;
  elsif p_table = 'ingest_runs' then perform core.sync_row('ingest_runs', to_jsonb(r), p_nodes) from horsegpt.ingest_runs r;
  elsif p_table = 'ingest_scrapers' then perform core.sync_row('ingest_scrapers', to_jsonb(r), p_nodes) from horsegpt.ingest_scrapers r;
  elsif p_table = 'inventory_items' then perform core.sync_row('inventory_items', to_jsonb(r), p_nodes) from horsegpt.inventory_items r;
  elsif p_table = 'invite_links' then perform core.sync_row('invite_links', to_jsonb(r), p_nodes) from horsegpt.invite_links r;
  elsif p_table = 'invite_share_links' then perform core.sync_row('invite_share_links', to_jsonb(r), p_nodes) from horsegpt.invite_share_links r;
  elsif p_table = 'invite_waitlist' then perform core.sync_row('invite_waitlist', to_jsonb(r), p_nodes) from horsegpt.invite_waitlist r;
  elsif p_table = 'inviter_corrections' then perform core.sync_row('inviter_corrections', to_jsonb(r), p_nodes) from horsegpt.inviter_corrections r;
  elsif p_table = 'inviter_rollups' then perform core.sync_row('inviter_rollups', to_jsonb(r), p_nodes) from horsegpt.inviter_rollups r;
  elsif p_table = 'invoice_lines' then perform core.sync_row('invoice_lines', to_jsonb(r), p_nodes) from horsegpt.invoice_lines r;
  elsif p_table = 'invoices' then perform core.sync_row('invoices', to_jsonb(r), p_nodes) from horsegpt.invoices r;
  elsif p_table = 'job_contacts' then perform core.sync_row('job_contacts', to_jsonb(r), p_nodes) from horsegpt.job_contacts r;
  elsif p_table = 'job_posts' then perform core.sync_row('job_posts', to_jsonb(r), p_nodes) from horsegpt.job_posts r;
  elsif p_table = 'job_reports' then perform core.sync_row('job_reports', to_jsonb(r), p_nodes) from horsegpt.job_reports r;
  elsif p_table = 'kill_switch_stepup' then perform core.sync_row('kill_switch_stepup', to_jsonb(r), p_nodes) from horsegpt.kill_switch_stepup r;
  elsif p_table = 'knowledge_chunks' then perform core.sync_row('knowledge_chunks', to_jsonb(r), p_nodes) from horsegpt.knowledge_chunks r;
  elsif p_table = 'knowledge_docs' then perform core.sync_row('knowledge_docs', to_jsonb(r), p_nodes) from horsegpt.knowledge_docs r;
  elsif p_table = 'knowledge_notebooks' then perform core.sync_row('knowledge_notebooks', to_jsonb(r), p_nodes) from horsegpt.knowledge_notebooks r;
  elsif p_table = 'knowledge_sources' then perform core.sync_row('knowledge_sources', to_jsonb(r), p_nodes) from horsegpt.knowledge_sources r;
  elsif p_table = 'knowledge_vault_chunks' then perform core.sync_row('knowledge_vault_chunks', to_jsonb(r), p_nodes) from horsegpt.knowledge_vault_chunks r;
  elsif p_table = 'knowledge_watch_jobs' then perform core.sync_row('knowledge_watch_jobs', to_jsonb(r), p_nodes) from horsegpt.knowledge_watch_jobs r;
  elsif p_table = 'known_fact_sources' then perform core.sync_row('known_fact_sources', to_jsonb(r), p_nodes) from ident.things t join horsegpt.known_fact_sources r on r.row_uuid = t.thing_uuid where t.home_table = 'horsegpt.known_fact_sources';
  elsif p_table = 'known_facts' then perform core.sync_row('known_facts', to_jsonb(r), p_nodes) from ident.things t join horsegpt.known_facts r on r.id = t.thing_uuid where t.home_table = 'horsegpt.known_facts';
  elsif p_table = 'lane1_admin_claim_queue' then perform core.sync_row('lane1_admin_claim_queue', to_jsonb(r), p_nodes) from horsegpt.lane1_admin_claim_queue r;
  elsif p_table = 'lane1_name_memory' then perform core.sync_row('lane1_name_memory', to_jsonb(r), p_nodes) from horsegpt.lane1_name_memory r;
  elsif p_table = 'lane1_outbox' then perform core.sync_row('lane1_outbox', to_jsonb(r), p_nodes) from ident.things t join horsegpt.lane1_outbox r on r.id = t.thing_uuid where t.home_table = 'horsegpt.lane1_outbox';
  elsif p_table = 'lane2_cart_papers' then perform core.sync_row('lane2_cart_papers', to_jsonb(r), p_nodes) from horsegpt.lane2_cart_papers r;
  elsif p_table = 'lane2_checkins' then perform core.sync_row('lane2_checkins', to_jsonb(r), p_nodes) from horsegpt.lane2_checkins r;
  elsif p_table = 'lane2_claim_invites' then perform core.sync_row('lane2_claim_invites', to_jsonb(r), p_nodes) from horsegpt.lane2_claim_invites r;
  elsif p_table = 'lane2_draws' then perform core.sync_row('lane2_draws', to_jsonb(r), p_nodes) from horsegpt.lane2_draws r;
  elsif p_table = 'lane2_earn_sim' then perform core.sync_row('lane2_earn_sim', to_jsonb(r), p_nodes) from horsegpt.lane2_earn_sim r;
  elsif p_table = 'lane2_flyers' then perform core.sync_row('lane2_flyers', to_jsonb(r), p_nodes) from horsegpt.lane2_flyers r;
  elsif p_table = 'lane2_match_holds' then perform core.sync_row('lane2_match_holds', to_jsonb(r), p_nodes) from horsegpt.lane2_match_holds r;
  elsif p_table = 'lane2_member_uploads' then perform core.sync_row('lane2_member_uploads', to_jsonb(r), p_nodes) from horsegpt.lane2_member_uploads r;
  elsif p_table = 'lane2_money_once' then perform core.sync_row('lane2_money_once', to_jsonb(r), p_nodes) from horsegpt.lane2_money_once r;
  elsif p_table = 'lane2_name_memory' then perform core.sync_row('lane2_name_memory', to_jsonb(r), p_nodes) from horsegpt.lane2_name_memory r;
  elsif p_table = 'lane2_name_undo' then perform core.sync_row('lane2_name_undo', to_jsonb(r), p_nodes) from horsegpt.lane2_name_undo r;
  elsif p_table = 'lane2_nec_tracker' then perform core.sync_row('lane2_nec_tracker', to_jsonb(r), p_nodes) from horsegpt.lane2_nec_tracker r;
  elsif p_table = 'lane2_outbox' then perform core.sync_row('lane2_outbox', to_jsonb(r), p_nodes) from ident.things t join horsegpt.lane2_outbox r on r.id = t.thing_uuid where t.home_table = 'horsegpt.lane2_outbox';
  elsif p_table = 'lane2_packets' then perform core.sync_row('lane2_packets', to_jsonb(r), p_nodes) from horsegpt.lane2_packets r;
  elsif p_table = 'lane2_payouts' then perform core.sync_row('lane2_payouts', to_jsonb(r), p_nodes) from horsegpt.lane2_payouts r;
  elsif p_table = 'lane2_post_cards' then perform core.sync_row('lane2_post_cards', to_jsonb(r), p_nodes) from horsegpt.lane2_post_cards r;
  elsif p_table = 'lane2_pro_clients' then perform core.sync_row('lane2_pro_clients', to_jsonb(r), p_nodes) from horsegpt.lane2_pro_clients r;
  elsif p_table = 'lane2_result_verify' then perform core.sync_row('lane2_result_verify', to_jsonb(r), p_nodes) from horsegpt.lane2_result_verify r;
  elsif p_table = 'lane2_ride_logs' then perform core.sync_row('lane2_ride_logs', to_jsonb(r), p_nodes) from horsegpt.lane2_ride_logs r;
  elsif p_table = 'lane2_rules' then perform core.sync_row('lane2_rules', to_jsonb(r), p_nodes) from horsegpt.lane2_rules r;
  elsif p_table = 'lane2_run_clocks' then perform core.sync_row('lane2_run_clocks', to_jsonb(r), p_nodes) from horsegpt.lane2_run_clocks r;
  elsif p_table = 'lane2_run_dedupe' then perform core.sync_row('lane2_run_dedupe', to_jsonb(r), p_nodes) from horsegpt.lane2_run_dedupe r;
  elsif p_table = 'lane2_shows' then perform core.sync_row('lane2_shows', to_jsonb(r), p_nodes) from horsegpt.lane2_shows r;
  elsif p_table = 'lane2_timing_hooks' then perform core.sync_row('lane2_timing_hooks', to_jsonb(r), p_nodes) from horsegpt.lane2_timing_hooks r;
  elsif p_table = 'lane2_trail_rides' then perform core.sync_row('lane2_trail_rides', to_jsonb(r), p_nodes) from horsegpt.lane2_trail_rides r;
  elsif p_table = 'lane2_unclaimed_producers' then perform core.sync_row('lane2_unclaimed_producers', to_jsonb(r), p_nodes) from horsegpt.lane2_unclaimed_producers r;
  elsif p_table = 'lane3_app_homes' then perform core.sync_row('lane3_app_homes', to_jsonb(r), p_nodes) from horsegpt.lane3_app_homes r;
  elsif p_table = 'lane3_cascade_events' then perform core.sync_row('lane3_cascade_events', to_jsonb(r), p_nodes) from horsegpt.lane3_cascade_events r;
  elsif p_table = 'lane3_cascade_log' then perform core.sync_row('lane3_cascade_log', to_jsonb(r), p_nodes) from horsegpt.lane3_cascade_log r;
  elsif p_table = 'lane3_circle_members' then perform core.sync_row('lane3_circle_members', to_jsonb(r), p_nodes) from horsegpt.lane3_circle_members r;
  elsif p_table = 'lane3_circles' then perform core.sync_row('lane3_circles', to_jsonb(r), p_nodes) from horsegpt.lane3_circles r;
  elsif p_table = 'lane3_raw_intake' then perform core.sync_row('lane3_raw_intake', to_jsonb(r), p_nodes) from horsegpt.lane3_raw_intake r;
  elsif p_table = 'lane4_outbox' then perform core.sync_row('lane4_outbox', to_jsonb(r), p_nodes) from ident.things t join horsegpt.lane4_outbox r on r.id = t.thing_uuid where t.home_table = 'horsegpt.lane4_outbox';
  elsif p_table = 'learn_affiliate_earnings' then perform core.sync_row('learn_affiliate_earnings', to_jsonb(r), p_nodes) from horsegpt.learn_affiliate_earnings r;
  elsif p_table = 'learn_creator_plans' then perform core.sync_row('learn_creator_plans', to_jsonb(r), p_nodes) from horsegpt.learn_creator_plans r;
  elsif p_table = 'learn_lessons' then perform core.sync_row('learn_lessons', to_jsonb(r), p_nodes) from horsegpt.learn_lessons r;
  elsif p_table = 'learn_memberships' then perform core.sync_row('learn_memberships', to_jsonb(r), p_nodes) from horsegpt.learn_memberships r;
  elsif p_table = 'learn_patterns' then perform core.sync_row('learn_patterns', to_jsonb(r), p_nodes) from horsegpt.learn_patterns r;
  elsif p_table = 'learn_prices' then perform core.sync_row('learn_prices', to_jsonb(r), p_nodes) from horsegpt.learn_prices r;
  elsif p_table = 'learn_progress' then perform core.sync_row('learn_progress', to_jsonb(r), p_nodes) from horsegpt.learn_progress r;
  elsif p_table = 'learn_purchases' then perform core.sync_row('learn_purchases', to_jsonb(r), p_nodes) from horsegpt.learn_purchases r;
  elsif p_table = 'learn_quiz_attempts' then perform core.sync_row('learn_quiz_attempts', to_jsonb(r), p_nodes) from horsegpt.learn_quiz_attempts r;
  elsif p_table = 'learn_quiz_questions' then perform core.sync_row('learn_quiz_questions', to_jsonb(r), p_nodes) from horsegpt.learn_quiz_questions r;
  elsif p_table = 'learn_quizzes' then perform core.sync_row('learn_quizzes', to_jsonb(r), p_nodes) from horsegpt.learn_quizzes r;
  elsif p_table = 'learn_videos' then perform core.sync_row('learn_videos', to_jsonb(r), p_nodes) from horsegpt.learn_videos r;
  elsif p_table = 'learn_voice_notes' then perform core.sync_row('learn_voice_notes', to_jsonb(r), p_nodes) from horsegpt.learn_voice_notes r;
  elsif p_table = 'ledger_entries' then perform core.sync_row('ledger_entries', to_jsonb(r), p_nodes) from horsegpt.ledger_entries r;
  elsif p_table = 'legal_requests' then perform core.sync_row('legal_requests', to_jsonb(r), p_nodes) from horsegpt.legal_requests r;
  elsif p_table = 'lent_card_shares' then perform core.sync_row('lent_card_shares', to_jsonb(r), p_nodes) from horsegpt.lent_card_shares r;
  elsif p_table = 'listing_alerts' then perform core.sync_row('listing_alerts', to_jsonb(r), p_nodes) from horsegpt.listing_alerts r;
  elsif p_table = 'listing_feature_orders' then perform core.sync_row('listing_feature_orders', to_jsonb(r), p_nodes) from horsegpt.listing_feature_orders r;
  elsif p_table = 'listing_inquiries' then perform core.sync_row('listing_inquiries', to_jsonb(r), p_nodes) from horsegpt.listing_inquiries r;
  elsif p_table = 'listing_saves' then perform core.sync_row('listing_saves', to_jsonb(r), p_nodes) from horsegpt.listing_saves r;
  elsif p_table = 'management_areas' then perform core.sync_row('management_areas', to_jsonb(r), p_nodes) from horsegpt.management_areas r;
  elsif p_table = 'match_candidates' then perform core.sync_row('match_candidates', to_jsonb(r), p_nodes) from horsegpt.match_candidates r;
  elsif p_table = 'match_coverage_register' then perform core.sync_row('match_coverage_register', to_jsonb(r), p_nodes) from horsegpt.match_coverage_register r;
  elsif p_table = 'match_review_queue' then perform core.sync_row('match_review_queue', to_jsonb(r), p_nodes) from horsegpt.match_review_queue r;
  elsif p_table = 'match_undo_log' then perform core.sync_row('match_undo_log', to_jsonb(r), p_nodes) from horsegpt.match_undo_log r;
  elsif p_table = 'medication_plans' then perform core.sync_row('medication_plans', to_jsonb(r), p_nodes) from horsegpt.medication_plans r;
  elsif p_table = 'meet_choices' then perform core.sync_row('meet_choices', to_jsonb(r), p_nodes) from horsegpt.meet_choices r;
  elsif p_table = 'meet_profiles' then perform core.sync_row('meet_profiles', to_jsonb(r), p_nodes) from horsegpt.meet_profiles r;
  elsif p_table = 'member_match_suggestions' then perform core.sync_row('member_match_suggestions', to_jsonb(r), p_nodes) from horsegpt.member_match_suggestions r;
  elsif p_table = 'member_settings' then perform core.sync_row('member_settings', to_jsonb(r), p_nodes) from horsegpt.member_settings r;
  elsif p_table = 'mutes' then perform core.sync_row('mutes', to_jsonb(r), p_nodes) from horsegpt.mutes r;
  elsif p_table = 'news_follows' then perform core.sync_row('news_follows', to_jsonb(r), p_nodes) from horsegpt.news_follows r;
  elsif p_table = 'news_items' then perform core.sync_row('news_items', to_jsonb(r), p_nodes) from horsegpt.news_items r;
  elsif p_table = 'news_sources' then perform core.sync_row('news_sources', to_jsonb(r), p_nodes) from horsegpt.news_sources r;
  elsif p_table = 'notification_prefs' then perform core.sync_row('notification_prefs', to_jsonb(r), p_nodes) from horsegpt.notification_prefs r;
  elsif p_table = 'notifications' then perform core.sync_row('notifications', to_jsonb(r), p_nodes) from ident.things t join horsegpt.notifications r on r.id = t.thing_uuid where t.home_table = 'horsegpt.notifications';
  elsif p_table = 'offer_bookings' then perform core.sync_row('offer_bookings', to_jsonb(r), p_nodes) from horsegpt.offer_bookings r;
  elsif p_table = 'office_ledger' then perform core.sync_row('office_ledger', to_jsonb(r), p_nodes) from horsegpt.office_ledger r;
  elsif p_table = 'open_ag_circles' then perform core.sync_row('open_ag_circles', to_jsonb(r), p_nodes) from horsegpt.open_ag_circles r;
  elsif p_table = 'open_ag_tools' then perform core.sync_row('open_ag_tools', to_jsonb(r), p_nodes) from horsegpt.open_ag_tools r;
  elsif p_table = 'open_ag_web_finds' then perform core.sync_row('open_ag_web_finds', to_jsonb(r), p_nodes) from horsegpt.open_ag_web_finds r;
  elsif p_table = 'org_members' then perform core.sync_row('org_members', to_jsonb(r), p_nodes) from horsegpt.org_members r;
  elsif p_table = 'outbound_events' then perform core.sync_row('outbound_events', to_jsonb(r), p_nodes) from ident.things t join horsegpt.outbound_events r on r.id = t.thing_uuid where t.home_table = 'horsegpt.outbound_events';
  elsif p_table = 'outbreak_alerts' then perform core.sync_row('outbreak_alerts', to_jsonb(r), p_nodes) from horsegpt.outbreak_alerts r;
  elsif p_table = 'owner_of_record' then perform core.sync_row('owner_of_record', to_jsonb(r), p_nodes) from horsegpt.owner_of_record r;
  elsif p_table = 'ownership_change_lines' then perform core.sync_row('ownership_change_lines', to_jsonb(r), p_nodes) from horsegpt.ownership_change_lines r;
  elsif p_table = 'ownership_changes' then perform core.sync_row('ownership_changes', to_jsonb(r), p_nodes) from horsegpt.ownership_changes r;
  elsif p_table = 'page_claims' then perform core.sync_row('page_claims', to_jsonb(r), p_nodes) from horsegpt.page_claims r;
  elsif p_table = 'page_revisions' then perform core.sync_row('page_revisions', to_jsonb(r), p_nodes) from horsegpt.page_revisions r;
  elsif p_table = 'paper_field_maps' then perform core.sync_row('paper_field_maps', to_jsonb(r), p_nodes) from horsegpt.paper_field_maps r;
  elsif p_table = 'papertrail_csv_maps' then perform core.sync_row('papertrail_csv_maps', to_jsonb(r), p_nodes) from horsegpt.papertrail_csv_maps r;
  elsif p_table = 'papertrail_formats' then perform core.sync_row('papertrail_formats', to_jsonb(r), p_nodes) from horsegpt.papertrail_formats r;
  elsif p_table = 'papertrail_media_jobs' then perform core.sync_row('papertrail_media_jobs', to_jsonb(r), p_nodes) from horsegpt.papertrail_media_jobs r;
  elsif p_table = 'papertrail_second_checks' then perform core.sync_row('papertrail_second_checks', to_jsonb(r), p_nodes) from horsegpt.papertrail_second_checks r;
  elsif p_table = 'papertrail_upload_fields' then perform core.sync_row('papertrail_upload_fields', to_jsonb(r), p_nodes) from horsegpt.papertrail_upload_fields r;
  elsif p_table = 'pay_accounts' then perform core.sync_row('pay_accounts', to_jsonb(r), p_nodes) from horsegpt.pay_accounts r;
  elsif p_table = 'pay_intents' then perform core.sync_row('pay_intents', to_jsonb(r), p_nodes) from horsegpt.pay_intents r;
  elsif p_table = 'payout_screens' then perform core.sync_row('payout_screens', to_jsonb(r), p_nodes) from horsegpt.payout_screens r;
  elsif p_table = 'payout_signatures' then perform core.sync_row('payout_signatures', to_jsonb(r), p_nodes) from horsegpt.payout_signatures r;
  elsif p_table = 'pedigree_notes' then perform core.sync_row('pedigree_notes', to_jsonb(r), p_nodes) from horsegpt.pedigree_notes r;
  elsif p_table = 'people_history' then perform core.sync_row('people_history', to_jsonb(r), p_nodes) from horsegpt.people_history r;
  elsif p_table = 'phone_countries' then perform core.sync_row('phone_countries', to_jsonb(r), p_nodes) from horsegpt.phone_countries r;
  elsif p_table = 'place_assignments' then perform core.sync_row('place_assignments', to_jsonb(r), p_nodes) from horsegpt.place_assignments r;
  elsif p_table = 'plan_features' then perform core.sync_row('plan_features', to_jsonb(r), p_nodes) from horsegpt.plan_features r;
  elsif p_table = 'plan_grants' then perform core.sync_row('plan_grants', to_jsonb(r), p_nodes) from horsegpt.plan_grants r;
  elsif p_table = 'plan_limits' then perform core.sync_row('plan_limits', to_jsonb(r), p_nodes) from horsegpt.plan_limits r;
  elsif p_table = 'plan_quotas' then perform core.sync_row('plan_quotas', to_jsonb(r), p_nodes) from horsegpt.plan_quotas r;
  elsif p_table = 'planned_crosses' then perform core.sync_row('planned_crosses', to_jsonb(r), p_nodes) from horsegpt.planned_crosses r;
  elsif p_table = 'plans' then perform core.sync_row('plans', to_jsonb(r), p_nodes) from horsegpt.plans r;
  elsif p_table = 'playbook_steps' then perform core.sync_row('playbook_steps', to_jsonb(r), p_nodes) from horsegpt.playbook_steps r;
  elsif p_table = 'playbooks' then perform core.sync_row('playbooks', to_jsonb(r), p_nodes) from horsegpt.playbooks r;
  elsif p_table = 'post_comments' then perform core.sync_row('post_comments', to_jsonb(r), p_nodes) from horsegpt.post_comments r;
  elsif p_table = 'post_reactions' then perform core.sync_row('post_reactions', to_jsonb(r), p_nodes) from horsegpt.post_reactions r;
  elsif p_table = 'post_tags' then perform core.sync_row('post_tags', to_jsonb(r), p_nodes) from horsegpt.post_tags r;
  elsif p_table = 'price_changes' then perform core.sync_row('price_changes', to_jsonb(r), p_nodes) from horsegpt.price_changes r;
  elsif p_table = 'proactive_greetings' then perform core.sync_row('proactive_greetings', to_jsonb(r), p_nodes) from horsegpt.proactive_greetings r;
  elsif p_table = 'proactive_nudges' then perform core.sync_row('proactive_nudges', to_jsonb(r), p_nodes) from horsegpt.proactive_nudges r;
  elsif p_table = 'proactive_opt_in' then perform core.sync_row('proactive_opt_in', to_jsonb(r), p_nodes) from horsegpt.proactive_opt_in r;
  elsif p_table = 'proactive_triggers' then perform core.sync_row('proactive_triggers', to_jsonb(r), p_nodes) from horsegpt.proactive_triggers r;
  elsif p_table = 'profile_claim_binds' then perform core.sync_row('profile_claim_binds', to_jsonb(r), p_nodes) from horsegpt.profile_claim_binds r;
  elsif p_table = 'program_deadlines' then perform core.sync_row('program_deadlines', to_jsonb(r), p_nodes) from horsegpt.program_deadlines r;
  elsif p_table = 'program_enrollments' then perform core.sync_row('program_enrollments', to_jsonb(r), p_nodes) from horsegpt.program_enrollments r;
  elsif p_table = 'prompts' then perform core.sync_row('prompts', to_jsonb(r), p_nodes) from horsegpt.prompts r;
  elsif p_table = 'proof_runs' then perform core.sync_row('proof_runs', to_jsonb(r), p_nodes) from horsegpt.proof_runs r;
  elsif p_table = 'proof_steps' then perform core.sync_row('proof_steps', to_jsonb(r), p_nodes) from horsegpt.proof_steps r;
  elsif p_table = 'provider_horses' then perform core.sync_row('provider_horses', to_jsonb(r), p_nodes) from horsegpt.provider_horses r;
  elsif p_table = 'public_api_conversations' then perform core.sync_row('public_api_conversations', to_jsonb(r), p_nodes) from horsegpt.public_api_conversations r;
  elsif p_table = 'public_api_keys' then perform core.sync_row('public_api_keys', to_jsonb(r), p_nodes) from horsegpt.public_api_keys r;
  elsif p_table = 'public_api_messages' then perform core.sync_row('public_api_messages', to_jsonb(r), p_nodes) from horsegpt.public_api_messages r;
  elsif p_table = 'public_api_meter' then perform core.sync_row('public_api_meter', to_jsonb(r), p_nodes) from ident.things t join horsegpt.public_api_meter r on r.id = t.thing_uuid where t.home_table = 'horsegpt.public_api_meter';
  elsif p_table = 'push_prompt_log' then perform core.sync_row('push_prompt_log', to_jsonb(r), p_nodes) from ident.things t join horsegpt.push_prompt_log r on r.id = t.thing_uuid where t.home_table = 'horsegpt.push_prompt_log';
  elsif p_table = 'race_cards' then perform core.sync_row('race_cards', to_jsonb(r), p_nodes) from horsegpt.race_cards r;
  elsif p_table = 'race_entries' then perform core.sync_row('race_entries', to_jsonb(r), p_nodes) from horsegpt.race_entries r;
  elsif p_table = 'race_picks' then perform core.sync_row('race_picks', to_jsonb(r), p_nodes) from horsegpt.race_picks r;
  elsif p_table = 'racing_partners' then perform core.sync_row('racing_partners', to_jsonb(r), p_nodes) from horsegpt.racing_partners r;
  elsif p_table = 'racing_partnerships' then perform core.sync_row('racing_partnerships', to_jsonb(r), p_nodes) from horsegpt.racing_partnerships r;
  elsif p_table = 'ranchsky_notes' then perform core.sync_row('ranchsky_notes', to_jsonb(r), p_nodes) from horsegpt.ranchsky_notes r;
  elsif p_table = 'ranchwatch_alerts' then perform core.sync_row('ranchwatch_alerts', to_jsonb(r), p_nodes) from horsegpt.ranchwatch_alerts r;
  elsif p_table = 'rate_limit_rules' then perform core.sync_row('rate_limit_rules', to_jsonb(r), p_nodes) from horsegpt.rate_limit_rules r;
  elsif p_table = 'record_files' then perform core.sync_row('record_files', to_jsonb(r), p_nodes) from horsegpt.record_files r;
  elsif p_table = 'record_links' then perform core.sync_row('record_links', to_jsonb(r), p_nodes) from horsegpt.record_links r;
  elsif p_table = 'record_reputation' then perform core.sync_row('record_reputation', to_jsonb(r), p_nodes) from horsegpt.record_reputation r;
  elsif p_table = 'record_types' then perform core.sync_row('record_types', to_jsonb(r), p_nodes) from horsegpt.record_types r;
  elsif p_table = 'record_votes' then perform core.sync_row('record_votes', to_jsonb(r), p_nodes) from horsegpt.record_votes r;
  elsif p_table = 'refresh_rules' then perform core.sync_row('refresh_rules', to_jsonb(r), p_nodes) from horsegpt.refresh_rules r;
  elsif p_table = 'refunds' then perform core.sync_row('refunds', to_jsonb(r), p_nodes) from horsegpt.refunds r;
  elsif p_table = 'registry_claims' then perform core.sync_row('registry_claims', to_jsonb(r), p_nodes) from horsegpt.registry_claims r;
  elsif p_table = 'registry_links' then perform core.sync_row('registry_links', to_jsonb(r), p_nodes) from horsegpt.registry_links r;
  elsif p_table = 'rehoming_enquiries' then perform core.sync_row('rehoming_enquiries', to_jsonb(r), p_nodes) from horsegpt.rehoming_enquiries r;
  elsif p_table = 'rehoming_listings' then perform core.sync_row('rehoming_listings', to_jsonb(r), p_nodes) from horsegpt.rehoming_listings r;
  elsif p_table = 'report_actions' then perform core.sync_row('report_actions', to_jsonb(r), p_nodes) from horsegpt.report_actions r;
  elsif p_table = 'report_formats' then perform core.sync_row('report_formats', to_jsonb(r), p_nodes) from horsegpt.report_formats r;
  elsif p_table = 'reports' then perform core.sync_row('reports', to_jsonb(r), p_nodes) from horsegpt.reports r;
  elsif p_table = 'research_jobs' then perform core.sync_row('research_jobs', to_jsonb(r), p_nodes) from horsegpt.research_jobs r;
  elsif p_table = 'research_log' then perform core.sync_row('research_log', to_jsonb(r), p_nodes) from ident.things t join horsegpt.research_log r on r.row_uuid = t.thing_uuid where t.home_table = 'horsegpt.research_log';
  elsif p_table = 'result_column_maps' then perform core.sync_row('result_column_maps', to_jsonb(r), p_nodes) from horsegpt.result_column_maps r;
  elsif p_table = 'result_conflict_flags' then perform core.sync_row('result_conflict_flags', to_jsonb(r), p_nodes) from horsegpt.result_conflict_flags r;
  elsif p_table = 'result_money_fingerprints' then perform core.sync_row('result_money_fingerprints', to_jsonb(r), p_nodes) from horsegpt.result_money_fingerprints r;
  elsif p_table = 'result_payouts' then perform core.sync_row('result_payouts', to_jsonb(r), p_nodes) from horsegpt.result_payouts r;
  elsif p_table = 'result_upload_rows' then perform core.sync_row('result_upload_rows', to_jsonb(r), p_nodes) from horsegpt.result_upload_rows r;
  elsif p_table = 'result_uploads' then perform core.sync_row('result_uploads', to_jsonb(r), p_nodes) from horsegpt.result_uploads r;
  elsif p_table = 'rider_claims' then perform core.sync_row('rider_claims', to_jsonb(r), p_nodes) from horsegpt.rider_claims r;
  elsif p_table = 'rider_goals' then perform core.sync_row('rider_goals', to_jsonb(r), p_nodes) from horsegpt.rider_goals r;
  elsif p_table = 'roadmap_change_requests' then perform core.sync_row('roadmap_change_requests', to_jsonb(r), p_nodes) from horsegpt.roadmap_change_requests r;
  elsif p_table = 'roadmap_items' then perform core.sync_row('roadmap_items', to_jsonb(r), p_nodes) from horsegpt.roadmap_items r;
  elsif p_table = 'role_capabilities' then perform core.sync_row('role_capabilities', to_jsonb(r), p_nodes) from horsegpt.role_capabilities r;
  elsif p_table = 'roles' then perform core.sync_row('roles', to_jsonb(r), p_nodes) from horsegpt.roles r;
  elsif p_table = 'rulebook_changes' then perform core.sync_row('rulebook_changes', to_jsonb(r), p_nodes) from horsegpt.rulebook_changes r;
  elsif p_table = 'rulebook_links' then perform core.sync_row('rulebook_links', to_jsonb(r), p_nodes) from horsegpt.rulebook_links r;
  elsif p_table = 'rulebook_orgs' then perform core.sync_row('rulebook_orgs', to_jsonb(r), p_nodes) from horsegpt.rulebook_orgs r;
  elsif p_table = 'rulebook_programs' then perform core.sync_row('rulebook_programs', to_jsonb(r), p_nodes) from horsegpt.rulebook_programs r;
  elsif p_table = 'rulebook_rules' then perform core.sync_row('rulebook_rules', to_jsonb(r), p_nodes) from horsegpt.rulebook_rules r;
  elsif p_table = 'rulebook_settings' then perform core.sync_row('rulebook_settings', to_jsonb(r), p_nodes) from horsegpt.rulebook_settings r;
  elsif p_table = 'rulebook_watch_pages' then perform core.sync_row('rulebook_watch_pages', to_jsonb(r), p_nodes) from horsegpt.rulebook_watch_pages r;
  elsif p_table = 'safehaven_cases' then perform core.sync_row('safehaven_cases', to_jsonb(r), p_nodes) from horsegpt.safehaven_cases r;
  elsif p_table = 'safety_guardian_controls' then perform core.sync_row('safety_guardian_controls', to_jsonb(r), p_nodes) from horsegpt.safety_guardian_controls r;
  elsif p_table = 'sale_events' then perform core.sync_row('sale_events', to_jsonb(r), p_nodes) from horsegpt.sale_events r;
  elsif p_table = 'sale_notes' then perform core.sync_row('sale_notes', to_jsonb(r), p_nodes) from horsegpt.sale_notes r;
  elsif p_table = 'sale_results' then perform core.sync_row('sale_results', to_jsonb(r), p_nodes) from horsegpt.sale_results r;
  elsif p_table = 'sales_leads' then perform core.sync_row('sales_leads', to_jsonb(r), p_nodes) from horsegpt.sales_leads r;
  elsif p_table = 'saved_alerts' then perform core.sync_row('saved_alerts', to_jsonb(r), p_nodes) from horsegpt.saved_alerts r;
  elsif p_table = 'saved_patterns' then perform core.sync_row('saved_patterns', to_jsonb(r), p_nodes) from horsegpt.saved_patterns r;
  elsif p_table = 'self_referral_guards' then perform core.sync_row('self_referral_guards', to_jsonb(r), p_nodes) from horsegpt.self_referral_guards r;
  elsif p_table = 'seller_reviews' then perform core.sync_row('seller_reviews', to_jsonb(r), p_nodes) from horsegpt.seller_reviews r;
  elsif p_table = 'service_requests' then perform core.sync_row('service_requests', to_jsonb(r), p_nodes) from horsegpt.service_requests r;
  elsif p_table = 'setting_definitions' then perform core.sync_row('setting_definitions', to_jsonb(r), p_nodes) from horsegpt.setting_definitions r;
  elsif p_table = 'settings_snapshots' then perform core.sync_row('settings_snapshots', to_jsonb(r), p_nodes) from horsegpt.settings_snapshots r;
  elsif p_table = 'setup_answers' then perform core.sync_row('setup_answers', to_jsonb(r), p_nodes) from horsegpt.setup_answers r;
  elsif p_table = 'setup_lists' then perform core.sync_row('setup_lists', to_jsonb(r), p_nodes) from horsegpt.setup_lists r;
  elsif p_table = 'setup_progress' then perform core.sync_row('setup_progress', to_jsonb(r), p_nodes) from horsegpt.setup_progress r;
  elsif p_table = 'setup_questions' then perform core.sync_row('setup_questions', to_jsonb(r), p_nodes) from horsegpt.setup_questions r;
  elsif p_table = 'share_links' then perform core.sync_row('share_links', to_jsonb(r), p_nodes) from horsegpt.share_links r;
  elsif p_table = 'show_day_plans' then perform core.sync_row('show_day_plans', to_jsonb(r), p_nodes) from horsegpt.show_day_plans r;
  elsif p_table = 'show_office_timer_hooks' then perform core.sync_row('show_office_timer_hooks', to_jsonb(r), p_nodes) from horsegpt.show_office_timer_hooks r;
  elsif p_table = 'slo_rules' then perform core.sync_row('slo_rules', to_jsonb(r), p_nodes) from horsegpt.slo_rules r;
  elsif p_table = 'smart_links' then perform core.sync_row('smart_links', to_jsonb(r), p_nodes) from horsegpt.smart_links r;
  elsif p_table = 'sponsors' then perform core.sync_row('sponsors', to_jsonb(r), p_nodes) from horsegpt.sponsors r;
  elsif p_table = 'sport_result_upload_log' then perform core.sync_row('sport_result_upload_log', to_jsonb(r), p_nodes) from ident.things t join horsegpt.sport_result_upload_log r on r.row_uuid = t.thing_uuid where t.home_table = 'horsegpt.sport_result_upload_log';
  elsif p_table = 'sport_result_uploads' then perform core.sync_row('sport_result_uploads', to_jsonb(r), p_nodes) from horsegpt.sport_result_uploads r;
  elsif p_table = 'stablebook_dna_orders' then perform core.sync_row('stablebook_dna_orders', to_jsonb(r), p_nodes) from horsegpt.stablebook_dna_orders r;
  elsif p_table = 'stablebook_dna_prices' then perform core.sync_row('stablebook_dna_prices', to_jsonb(r), p_nodes) from horsegpt.stablebook_dna_prices r;
  elsif p_table = 'stablebook_owner_history' then perform core.sync_row('stablebook_owner_history', to_jsonb(r), p_nodes) from horsegpt.stablebook_owner_history r;
  elsif p_table = 'stablebook_profiles' then perform core.sync_row('stablebook_profiles', to_jsonb(r), p_nodes) from horsegpt.stablebook_profiles r;
  elsif p_table = 'stablebook_share_rows' then perform core.sync_row('stablebook_share_rows', to_jsonb(r), p_nodes) from horsegpt.stablebook_share_rows r;
  elsif p_table = 'stablecover_policies' then perform core.sync_row('stablecover_policies', to_jsonb(r), p_nodes) from horsegpt.stablecover_policies r;
  elsif p_table = 'stall_bookings' then perform core.sync_row('stall_bookings', to_jsonb(r), p_nodes) from horsegpt.stall_bookings r;
  elsif p_table = 'stallion_details' then perform core.sync_row('stallion_details', to_jsonb(r), p_nodes) from horsegpt.stallion_details r;
  elsif p_table = 'stallion_semen_log' then perform core.sync_row('stallion_semen_log', to_jsonb(r), p_nodes) from horsegpt.stallion_semen_log r;
  elsif p_table = 'stallionrow_breedings' then perform core.sync_row('stallionrow_breedings', to_jsonb(r), p_nodes) from horsegpt.stallionrow_breedings r;
  elsif p_table = 'stallionrow_public_pages' then perform core.sync_row('stallionrow_public_pages', to_jsonb(r), p_nodes) from horsegpt.stallionrow_public_pages r;
  elsif p_table = 'stallionrow_tanks' then perform core.sync_row('stallionrow_tanks', to_jsonb(r), p_nodes) from horsegpt.stallionrow_tanks r;
  elsif p_table = 'standings' then perform core.sync_row('standings', to_jsonb(r), p_nodes) from horsegpt.standings r;
  elsif p_table = 'starter_ask_requirements' then perform core.sync_row('starter_ask_requirements', to_jsonb(r), p_nodes) from horsegpt.starter_ask_requirements r;
  elsif p_table = 'starter_asks' then perform core.sync_row('starter_asks', to_jsonb(r), p_nodes) from horsegpt.starter_asks r;
  elsif p_table = 'stock_animals' then perform core.sync_row('stock_animals', to_jsonb(r), p_nodes) from horsegpt.stock_animals r;
  elsif p_table = 'stock_health_notes' then perform core.sync_row('stock_health_notes', to_jsonb(r), p_nodes) from horsegpt.stock_health_notes r;
  elsif p_table = 'stock_use_log' then perform core.sync_row('stock_use_log', to_jsonb(r), p_nodes) from horsegpt.stock_use_log r;
  elsif p_table = 'studio_channel_posts' then perform core.sync_row('studio_channel_posts', to_jsonb(r), p_nodes) from horsegpt.studio_channel_posts r;
  elsif p_table = 'studio_controls' then perform core.sync_row('studio_controls', to_jsonb(r), p_nodes) from horsegpt.studio_controls r;
  elsif p_table = 'studio_discount_codes' then perform core.sync_row('studio_discount_codes', to_jsonb(r), p_nodes) from horsegpt.studio_discount_codes r;
  elsif p_table = 'studio_promo_kits' then perform core.sync_row('studio_promo_kits', to_jsonb(r), p_nodes) from horsegpt.studio_promo_kits r;
  elsif p_table = 'subscriptions' then perform core.sync_row('subscriptions', to_jsonb(r), p_nodes) from horsegpt.subscriptions r;
  elsif p_table = 'support_messages' then perform core.sync_row('support_messages', to_jsonb(r), p_nodes) from horsegpt.support_messages r;
  elsif p_table = 'support_replies' then perform core.sync_row('support_replies', to_jsonb(r), p_nodes) from horsegpt.support_replies r;
  elsif p_table = 'support_tickets' then perform core.sync_row('support_tickets', to_jsonb(r), p_nodes) from horsegpt.support_tickets r;
  elsif p_table = 'suppressions' then perform core.sync_row('suppressions', to_jsonb(r), p_nodes) from horsegpt.suppressions r;
  elsif p_table = 'system_settings' then perform core.sync_row('system_settings', to_jsonb(r), p_nodes) from horsegpt.system_settings r;
  elsif p_table = 'taxonomy_aliases' then perform core.sync_row('taxonomy_aliases', to_jsonb(r), p_nodes) from horsegpt.taxonomy_aliases r;
  elsif p_table = 'team_join_requests' then perform core.sync_row('team_join_requests', to_jsonb(r), p_nodes) from horsegpt.team_join_requests r;
  elsif p_table = 'team_seats' then perform core.sync_row('team_seats', to_jsonb(r), p_nodes) from horsegpt.team_seats r;
  elsif p_table = 'three_way_jobs' then perform core.sync_row('three_way_jobs', to_jsonb(r), p_nodes) from horsegpt.three_way_jobs r;
  elsif p_table = 'time_entries' then perform core.sync_row('time_entries', to_jsonb(r), p_nodes) from horsegpt.time_entries r;
  elsif p_table = 'townless_name_bucket' then perform core.sync_row('townless_name_bucket', to_jsonb(r), p_nodes) from horsegpt.townless_name_bucket r;
  elsif p_table = 'tradingpost_leads' then perform core.sync_row('tradingpost_leads', to_jsonb(r), p_nodes) from horsegpt.tradingpost_leads r;
  elsif p_table = 'tradingpost_orders' then perform core.sync_row('tradingpost_orders', to_jsonb(r), p_nodes) from horsegpt.tradingpost_orders r;
  elsif p_table = 'training_plans' then perform core.sync_row('training_plans', to_jsonb(r), p_nodes) from horsegpt.training_plans r;
  elsif p_table = 'travel_stop_stays' then perform core.sync_row('travel_stop_stays', to_jsonb(r), p_nodes) from horsegpt.travel_stop_stays r;
  elsif p_table = 'travel_stops' then perform core.sync_row('travel_stops', to_jsonb(r), p_nodes) from horsegpt.travel_stops r;
  elsif p_table = 'trust_levels' then perform core.sync_row('trust_levels', to_jsonb(r), p_nodes) from horsegpt.trust_levels r;
  elsif p_table = 'turnout_groups' then perform core.sync_row('turnout_groups', to_jsonb(r), p_nodes) from horsegpt.turnout_groups r;
  elsif p_table = 'upload_fields' then perform core.sync_row('upload_fields', to_jsonb(r), p_nodes) from horsegpt.upload_fields r;
  elsif p_table = 'upload_links' then perform core.sync_row('upload_links', to_jsonb(r), p_nodes) from horsegpt.upload_links r;
  elsif p_table = 'upload_log' then perform core.sync_row('upload_log', to_jsonb(r), p_nodes) from ident.things t join horsegpt.upload_log r on r.row_uuid = t.thing_uuid where t.home_table = 'horsegpt.upload_log';
  elsif p_table = 'upload_shares' then perform core.sync_row('upload_shares', to_jsonb(r), p_nodes) from horsegpt.upload_shares r;
  elsif p_table = 'upload_tags' then perform core.sync_row('upload_tags', to_jsonb(r), p_nodes) from horsegpt.upload_tags r;
  elsif p_table = 'user_ai_context' then perform core.sync_row('user_ai_context', to_jsonb(r), p_nodes) from horsegpt.user_ai_context r;
  elsif p_table = 'user_scope_roles' then perform core.sync_row('user_scope_roles', to_jsonb(r), p_nodes) from horsegpt.user_scope_roles r;
  elsif p_table = 'user_shell_pins' then perform core.sync_row('user_shell_pins', to_jsonb(r), p_nodes) from horsegpt.user_shell_pins r;
  elsif p_table = 'venue_map_pins' then perform core.sync_row('venue_map_pins', to_jsonb(r), p_nodes) from horsegpt.venue_map_pins r;
  elsif p_table = 'vetvault_access_grants' then perform core.sync_row('vetvault_access_grants', to_jsonb(r), p_nodes) from horsegpt.vetvault_access_grants r;
  elsif p_table = 'vetvault_paid_toggles' then perform core.sync_row('vetvault_paid_toggles', to_jsonb(r), p_nodes) from horsegpt.vetvault_paid_toggles r;
  elsif p_table = 'vetvault_records' then perform core.sync_row('vetvault_records', to_jsonb(r), p_nodes) from horsegpt.vetvault_records r;
  elsif p_table = 'video_comments' then perform core.sync_row('video_comments', to_jsonb(r), p_nodes) from horsegpt.video_comments r;
  elsif p_table = 'video_shares' then perform core.sync_row('video_shares', to_jsonb(r), p_nodes) from horsegpt.video_shares r;
  elsif p_table = 'view_as_sessions' then perform core.sync_row('view_as_sessions', to_jsonb(r), p_nodes) from horsegpt.view_as_sessions r;
  elsif p_table = 'visibility_defaults' then perform core.sync_row('visibility_defaults', to_jsonb(r), p_nodes) from horsegpt.visibility_defaults r;
  elsif p_table = 'volunteer_shifts' then perform core.sync_row('volunteer_shifts', to_jsonb(r), p_nodes) from horsegpt.volunteer_shifts r;
  elsif p_table = 'waiver_forms' then perform core.sync_row('waiver_forms', to_jsonb(r), p_nodes) from horsegpt.waiver_forms r;
  elsif p_table = 'waiver_signatures' then perform core.sync_row('waiver_signatures', to_jsonb(r), p_nodes) from horsegpt.waiver_signatures r;
  elsif p_table = 'watches' then perform core.sync_row('watches', to_jsonb(r), p_nodes) from horsegpt.watches r;
  elsif p_table = 'web_searches' then perform core.sync_row('web_searches', to_jsonb(r), p_nodes) from ident.things t join horsegpt.web_searches r on r.id = t.thing_uuid where t.home_table = 'horsegpt.web_searches';
  elsif p_table = 'web_sources' then perform core.sync_row('web_sources', to_jsonb(r), p_nodes) from ident.things t join horsegpt.web_sources r on r.id = t.thing_uuid where t.home_table = 'horsegpt.web_sources';
  elsif p_table = 'webhook_events' then perform core.sync_row('webhook_events', to_jsonb(r), p_nodes) from ident.things t join horsegpt.webhook_events r on r.id = t.thing_uuid where t.home_table = 'horsegpt.webhook_events';
  elsif p_table = 'wiki_dirty' then perform core.sync_row('wiki_dirty', to_jsonb(r), p_nodes) from ident.things t join horsegpt.wiki_dirty r on r.row_uuid = t.thing_uuid where t.home_table = 'horsegpt.wiki_dirty';
  elsif p_table = 'wiki_merge_log' then perform core.sync_row('wiki_merge_log', to_jsonb(r), p_nodes) from ident.things t join horsegpt.wiki_merge_log r on r.row_uuid = t.thing_uuid where t.home_table = 'horsegpt.wiki_merge_log';
  elsif p_table = 'wiki_stats_cache' then perform core.sync_row('wiki_stats_cache', to_jsonb(r), p_nodes) from ident.things t join horsegpt.wiki_stats_cache r on r.row_uuid = t.thing_uuid where t.home_table = 'horsegpt.wiki_stats_cache';
  elsif p_table = 'wiki_stats_delta' then perform core.sync_row('wiki_stats_delta', to_jsonb(r), p_nodes) from ident.things t join horsegpt.wiki_stats_delta r on r.row_uuid = t.thing_uuid where t.home_table = 'horsegpt.wiki_stats_delta';
  elsif p_table = 'wiki_subject_index' then perform core.sync_row('wiki_subject_index', to_jsonb(r), p_nodes) from ident.things t join horsegpt.wiki_subject_index r on r.row_uuid = t.thing_uuid where t.home_table = 'horsegpt.wiki_subject_index';
  elsif p_table = 'yallsify_questions' then perform core.sync_row('yallsify_questions', to_jsonb(r), p_nodes) from horsegpt.yallsify_questions r;
  elsif p_table = 'yallsify_sites' then perform core.sync_row('yallsify_sites', to_jsonb(r), p_nodes) from horsegpt.yallsify_sites r;
  else raise exception 'No records are connected from %', p_table using errcode = '42P01';
  end if;
end $$;

create or replace function core.register_on_demand(p_uuid uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_row jsonb; v_table text;
begin
  if v_row is null then select to_jsonb(r), 'ai_alerts' into v_row, v_table from horsegpt.ai_alerts r where r.id = p_uuid; end if;
  if v_row is null then select to_jsonb(r), 'ai_usage' into v_row, v_table from horsegpt.ai_usage r where r.row_uuid = p_uuid; end if;
  if v_row is null then select to_jsonb(r), 'answer_cache' into v_row, v_table from horsegpt.answer_cache r where r.id = p_uuid; end if;
  if v_row is null then select to_jsonb(r), 'answer_cache_deps' into v_row, v_table from horsegpt.answer_cache_deps r where r.id = p_uuid; end if;
  if v_row is null then select to_jsonb(r), 'audit_log' into v_row, v_table from horsegpt.audit_log r where r.row_uuid = p_uuid; end if;
  if v_row is null then select to_jsonb(r), 'barnboss_outbox' into v_row, v_table from horsegpt.barnboss_outbox r where r.id = p_uuid; end if;
  if v_row is null then select to_jsonb(r), 'billing_notices_sent' into v_row, v_table from horsegpt.billing_notices_sent r where r.row_uuid = p_uuid; end if;
  if v_row is null then select to_jsonb(r), 'care_notifications' into v_row, v_table from horsegpt.care_notifications r where r.id = p_uuid; end if;
  if v_row is null then select to_jsonb(r), 'chat_stops' into v_row, v_table from horsegpt.chat_stops r where r.row_uuid = p_uuid; end if;
  if v_row is null then select to_jsonb(r), 'fact_change_log' into v_row, v_table from horsegpt.fact_change_log r where r.row_uuid = p_uuid; end if;
  if v_row is null then select to_jsonb(r), 'idempotency_keys' into v_row, v_table from horsegpt.idempotency_keys r where r.id = p_uuid; end if;
  if v_row is null then select to_jsonb(r), 'known_fact_sources' into v_row, v_table from horsegpt.known_fact_sources r where r.row_uuid = p_uuid; end if;
  if v_row is null then select to_jsonb(r), 'known_facts' into v_row, v_table from horsegpt.known_facts r where r.id = p_uuid; end if;
  if v_row is null then select to_jsonb(r), 'lane1_outbox' into v_row, v_table from horsegpt.lane1_outbox r where r.id = p_uuid; end if;
  if v_row is null then select to_jsonb(r), 'lane2_outbox' into v_row, v_table from horsegpt.lane2_outbox r where r.id = p_uuid; end if;
  if v_row is null then select to_jsonb(r), 'lane4_outbox' into v_row, v_table from horsegpt.lane4_outbox r where r.id = p_uuid; end if;
  if v_row is null then select to_jsonb(r), 'notifications' into v_row, v_table from horsegpt.notifications r where r.id = p_uuid; end if;
  if v_row is null then select to_jsonb(r), 'outbound_events' into v_row, v_table from horsegpt.outbound_events r where r.id = p_uuid; end if;
  if v_row is null then select to_jsonb(r), 'public_api_meter' into v_row, v_table from horsegpt.public_api_meter r where r.id = p_uuid; end if;
  if v_row is null then select to_jsonb(r), 'push_prompt_log' into v_row, v_table from horsegpt.push_prompt_log r where r.id = p_uuid; end if;
  if v_row is null then select to_jsonb(r), 'research_log' into v_row, v_table from horsegpt.research_log r where r.row_uuid = p_uuid; end if;
  if v_row is null then select to_jsonb(r), 'sport_result_upload_log' into v_row, v_table from horsegpt.sport_result_upload_log r where r.row_uuid = p_uuid; end if;
  if v_row is null then select to_jsonb(r), 'upload_log' into v_row, v_table from horsegpt.upload_log r where r.row_uuid = p_uuid; end if;
  if v_row is null then select to_jsonb(r), 'web_searches' into v_row, v_table from horsegpt.web_searches r where r.id = p_uuid; end if;
  if v_row is null then select to_jsonb(r), 'web_sources' into v_row, v_table from horsegpt.web_sources r where r.id = p_uuid; end if;
  if v_row is null then select to_jsonb(r), 'webhook_events' into v_row, v_table from horsegpt.webhook_events r where r.id = p_uuid; end if;
  if v_row is null then select to_jsonb(r), 'wiki_dirty' into v_row, v_table from horsegpt.wiki_dirty r where r.row_uuid = p_uuid; end if;
  if v_row is null then select to_jsonb(r), 'wiki_merge_log' into v_row, v_table from horsegpt.wiki_merge_log r where r.row_uuid = p_uuid; end if;
  if v_row is null then select to_jsonb(r), 'wiki_stats_cache' into v_row, v_table from horsegpt.wiki_stats_cache r where r.row_uuid = p_uuid; end if;
  if v_row is null then select to_jsonb(r), 'wiki_stats_delta' into v_row, v_table from horsegpt.wiki_stats_delta r where r.row_uuid = p_uuid; end if;
  if v_row is null then select to_jsonb(r), 'wiki_subject_index' into v_row, v_table from horsegpt.wiki_subject_index r where r.row_uuid = p_uuid; end if;
  if v_row is null then return false; end if;
  perform core.register_node(v_table, v_row);
  perform core.sync_links(v_table, v_row, false);
  return true;
end $$;
revoke all on function core.register_on_demand(uuid) from public, anon, authenticated;

create trigger academy_explainers_node after insert or delete or update of title, author_id on horsegpt.academy_explainers
  for each row execute function core.sync_node_trigger();
create trigger acrebook_parcels_node after insert or delete or update of kind, owner_id on horsegpt.acrebook_parcels
  for each row execute function core.sync_node_trigger();
create trigger add_later_node after insert or delete or update of user_id, question_id on horsegpt.add_later
  for each row execute function core.sync_node_trigger();
create trigger admin_alerts_node after insert or delete or update of kind, ack_by on horsegpt.admin_alerts
  for each row execute function core.sync_node_trigger();
create trigger admin_webauthn_credentials_node after insert or delete or update of user_id on horsegpt.admin_webauthn_credentials
  for each row execute function core.sync_node_trigger();
create trigger admins_node after insert or delete or update of user_id, granted_by on horsegpt.admins
  for each row execute function core.sync_node_trigger();
create trigger affiliate_downline_node after insert or delete on horsegpt.affiliate_downline
  for each row execute function core.sync_node_trigger();
create trigger affiliate_gate2_node after insert or delete or update of owner_id on horsegpt.affiliate_gate2
  for each row execute function core.sync_node_trigger();
create trigger affiliate_ledger_node after insert or delete or update of recipient_id, dual_recipient_business_id on horsegpt.affiliate_ledger
  for each row execute function core.sync_node_trigger();
create trigger affiliate_tax_year_node after insert or delete or update of user_id on horsegpt.affiliate_tax_year
  for each row execute function core.sync_node_trigger();
create trigger agent_action_undo_node after insert or delete or update of user_id, action_id on horsegpt.agent_action_undo
  for each row execute function core.sync_node_trigger();
create trigger agent_actions_node after insert or delete or update of user_id on horsegpt.agent_actions
  for each row execute function core.sync_node_trigger();
create trigger ai_accounts_node after insert or delete or update of kind, label on horsegpt.ai_accounts
  for each row execute function core.sync_node_trigger();
create trigger ai_alerts_node after delete on horsegpt.ai_alerts
  for each row execute function core.sync_node_trigger();
create trigger ai_assistants_node after insert or delete or update of label on horsegpt.ai_assistants
  for each row execute function core.sync_node_trigger();
create trigger ai_helpers_node after insert or delete or update of label, area_code, job on horsegpt.ai_helpers
  for each row execute function core.sync_node_trigger();
create trigger ai_jobs_node after insert or delete or update of label, job, plan_required on horsegpt.ai_jobs
  for each row execute function core.sync_node_trigger();
create trigger ai_models_node after insert or delete or update of account_id on horsegpt.ai_models
  for each row execute function core.sync_node_trigger();
create trigger ai_preset_models_node after insert or delete or update of preset_slug, model_id on horsegpt.ai_preset_models
  for each row execute function core.sync_node_trigger();
create trigger ai_presets_node after insert or delete or update of slug on horsegpt.ai_presets
  for each row execute function core.sync_node_trigger();
create trigger ai_reviews_node after insert or delete or update of kind, user_id, animal_id, training_log_id on horsegpt.ai_reviews
  for each row execute function core.sync_node_trigger();
create trigger ai_runtime_settings_node after insert or delete or update of label on horsegpt.ai_runtime_settings
  for each row execute function core.sync_node_trigger();
create trigger ai_specialists_node after insert or delete or update of label on horsegpt.ai_specialists
  for each row execute function core.sync_node_trigger();
create trigger ai_tool_registry_node after insert or delete on horsegpt.ai_tool_registry
  for each row execute function core.sync_node_trigger();
create trigger ai_usage_node after delete on horsegpt.ai_usage
  for each row execute function core.sync_node_trigger();
create trigger ancestor_stubs_node after insert or delete or update of animal_id on horsegpt.ancestor_stubs
  for each row execute function core.sync_node_trigger();
create trigger animal_disputes_node after insert or delete or update of opened_by, animal_id, settled_by on horsegpt.animal_disputes
  for each row execute function core.sync_node_trigger();
create trigger animal_leases_node after insert or delete or update of kind, lessee_user_id, animal_id, created_by on horsegpt.animal_leases
  for each row execute function core.sync_node_trigger();
create trigger animal_liens_node after insert or delete or update of animal_id, created_by on horsegpt.animal_liens
  for each row execute function core.sync_node_trigger();
create trigger animal_photos_node after insert or delete or update of animal_id, uploaded_by on horsegpt.animal_photos
  for each row execute function core.sync_node_trigger();
create trigger animal_transfers_node after insert or delete or update of kind, created_by, animal_id, from_user, to_user, decided_by, proof_upload_id on horsegpt.animal_transfers
  for each row execute function core.sync_node_trigger();
create trigger answer_cache_node after delete on horsegpt.answer_cache
  for each row execute function core.sync_node_trigger();
create trigger answer_cache_deps_node after delete on horsegpt.answer_cache_deps
  for each row execute function core.sync_node_trigger();
create trigger answer_feedback_node after insert or delete or update of giver on horsegpt.answer_feedback
  for each row execute function core.sync_node_trigger();
create trigger answer_reports_node after insert or delete or update of reporter, test_question_id, resolved_by on horsegpt.answer_reports
  for each row execute function core.sync_node_trigger();
create trigger answer_reward_credits_node after insert or delete or update of user_id on horsegpt.answer_reward_credits
  for each row execute function core.sync_node_trigger();
create trigger answer_test_questions_node after insert or delete or update of id on horsegpt.answer_test_questions
  for each row execute function core.sync_node_trigger();
create trigger answer_test_results_node after insert or delete or update of run_id, question_id on horsegpt.answer_test_results
  for each row execute function core.sync_node_trigger();
create trigger answer_test_runs_node after insert or delete or update of started_by on horsegpt.answer_test_runs
  for each row execute function core.sync_node_trigger();
create trigger app_runs_node after insert or delete or update of owner_id, animal_id, rider_profile_id, event_id, upload_id, matched_result_id, verified_by on horsegpt.app_runs
  for each row execute function core.sync_node_trigger();
create trigger area_helpers_node after insert or delete or update of area_code on horsegpt.area_helpers
  for each row execute function core.sync_node_trigger();
create trigger area_suggestion_votes_node after insert or delete or update of voter_id, suggestion_id on horsegpt.area_suggestion_votes
  for each row execute function core.sync_node_trigger();
create trigger area_suggestions_node after insert or delete or update of author_id on horsegpt.area_suggestions
  for each row execute function core.sync_node_trigger();
create trigger arena_designs_node after insert or delete or update of kind, title, user_id on horsegpt.arena_designs
  for each row execute function core.sync_node_trigger();
create trigger arena_layouts_node after insert or delete or update of kind, name, user_id on horsegpt.arena_layouts
  for each row execute function core.sync_node_trigger();
create trigger auction_bids_node after insert or delete or update of lot_id, bidder_id on horsegpt.auction_bids
  for each row execute function core.sync_node_trigger();
create trigger auction_lots_node after insert or delete or update of auction_id, listing_id on horsegpt.auction_lots
  for each row execute function core.sync_node_trigger();
create trigger auctions_node after insert or delete or update of title, host_id, profile_id on horsegpt.auctions
  for each row execute function core.sync_node_trigger();
create trigger audit_log_node after delete on horsegpt.audit_log
  for each row execute function core.sync_node_trigger();
create trigger barn_announcements_node after insert or delete or update of title, hidden_at, barn_id, sender_id on horsegpt.barn_announcements
  for each row execute function core.sync_node_trigger();
create trigger barn_cameras_node after insert or delete or update of kind, name, created_by, barn_id, animal_id on horsegpt.barn_cameras
  for each row execute function core.sync_node_trigger();
create trigger barn_messages_node after insert or delete or update of sender_id, barn_id, to_user_id, animal_id on horsegpt.barn_messages
  for each row execute function core.sync_node_trigger();
create trigger barnboss_chores_node after insert or delete or update of title, owner_id on horsegpt.barnboss_chores
  for each row execute function core.sync_node_trigger();
create trigger barnboss_feed_boards_node after insert or delete or update of owner_id on horsegpt.barnboss_feed_boards
  for each row execute function core.sync_node_trigger();
create trigger barnboss_free_text_node after insert or delete or update of kind, owner_id on horsegpt.barnboss_free_text
  for each row execute function core.sync_node_trigger();
create trigger barnboss_outbox_node after delete on horsegpt.barnboss_outbox
  for each row execute function core.sync_node_trigger();
create trigger barnkit_items_node after insert or delete or update of owner_id on horsegpt.barnkit_items
  for each row execute function core.sync_node_trigger();
create trigger barnledger_categories_node after insert or delete or update of kind, label on horsegpt.barnledger_categories
  for each row execute function core.sync_node_trigger();
create trigger barnledger_entries_node after insert or delete or update of owner_id, barn_uuid, source_order_id, horse_uuid on horsegpt.barnledger_entries
  for each row execute function core.sync_node_trigger();
create trigger barnledger_invoices_node after insert or delete or update of owner_id, client_uuid, horse_uuid on horsegpt.barnledger_invoices
  for each row execute function core.sync_node_trigger();
create trigger barnledger_mileage_node after insert or delete or update of owner_id, horse_uuid on horsegpt.barnledger_mileage
  for each row execute function core.sync_node_trigger();
create trigger barnledger_receipts_node after insert or delete or update of owner_id, entry_id on horsegpt.barnledger_receipts
  for each row execute function core.sync_node_trigger();
create trigger barnline_messages_node after insert or delete or update of thread_id, sender_id on horsegpt.barnline_messages
  for each row execute function core.sync_node_trigger();
create trigger barnline_threads_node after insert or delete or update of member_a, member_b on horsegpt.barnline_threads
  for each row execute function core.sync_node_trigger();
create trigger barnpets_animals_node after insert or delete or update of owner_id, animal_id on horsegpt.barnpets_animals
  for each row execute function core.sync_node_trigger();
create trigger billing_notices_sent_node after delete on horsegpt.billing_notices_sent
  for each row execute function core.sync_node_trigger();
create trigger blocks_node after insert or delete or update of blocker, blocked on horsegpt.blocks
  for each row execute function core.sync_node_trigger();
create trigger bloodline_watches_node after insert or delete or update of owner_id on horsegpt.bloodline_watches
  for each row execute function core.sync_node_trigger();
create trigger board_plans_node after insert or delete or update of barn_id, animal_id, client_user_id, created_by on horsegpt.board_plans
  for each row execute function core.sync_node_trigger();
create trigger booking_offers_node after insert or delete or update of kind, title, owner_id, profile_id on horsegpt.booking_offers
  for each row execute function core.sync_node_trigger();
create trigger booking_slots_node after insert or delete or update of kind, barn_id, place_id, host_user_id, created_by on horsegpt.booking_slots
  for each row execute function core.sync_node_trigger();
create trigger bookings_node after insert or delete or update of kind, booked_by, barn_id, slot_id, place_id, provider_id, rider_profile_id, calendar_event_id, host_user_id, animal_id on horsegpt.bookings
  for each row execute function core.sync_node_trigger();
create trigger brandbook_marks_node after insert or delete or update of owner_id, animal_id on horsegpt.brandbook_marks
  for each row execute function core.sync_node_trigger();
create trigger builder_runs_node after insert or delete on horsegpt.builder_runs
  for each row execute function core.sync_node_trigger();
create trigger business_ai_questions_node after insert or delete or update of user_id, business_id on horsegpt.business_ai_questions
  for each row execute function core.sync_node_trigger();
create trigger business_enquiries_node after insert or delete or update of user_id, support_ticket_id on horsegpt.business_enquiries
  for each row execute function core.sync_node_trigger();
create trigger business_links_node after insert or delete or update of user_id, profile_id, responded_by on horsegpt.business_links
  for each row execute function core.sync_node_trigger();
create trigger business_scheduled_posts_node after insert or delete or update of created_by, business_id on horsegpt.business_scheduled_posts
  for each row execute function core.sync_node_trigger();
create trigger business_team_roles_node after insert or delete or update of user_id, business_id on horsegpt.business_team_roles
  for each row execute function core.sync_node_trigger();
create trigger calendar_event_animals_node after insert or delete or update of event_id, animal_id on horsegpt.calendar_event_animals
  for each row execute function core.sync_node_trigger();
create trigger calendar_feeds_node after insert or delete or update of label, user_id, barn_id, animal_ids on horsegpt.calendar_feeds
  for each row execute function core.sync_node_trigger();
create trigger calendar_occurrences_node after insert or delete or update of event_id, record_id, done_by on horsegpt.calendar_occurrences
  for each row execute function core.sync_node_trigger();
create trigger care_helper_asks_node after insert or delete or update of user_id, area_code, animal_id, saved_record_id, saved_event_id on horsegpt.care_helper_asks
  for each row execute function core.sync_node_trigger();
create trigger care_invites_node after insert or delete or update of label, barn_id, horse_ids, animal_id, created_by, used_by on horsegpt.care_invites
  for each row execute function core.sync_node_trigger();
create trigger care_notification_prefs_node after insert or delete or update of kind, user_id on horsegpt.care_notification_prefs
  for each row execute function core.sync_node_trigger();
create trigger care_notifications_node after delete on horsegpt.care_notifications
  for each row execute function core.sync_node_trigger();
create trigger care_record_kinds_node after insert or delete or update of kind, name, area_code on horsegpt.care_record_kinds
  for each row execute function core.sync_node_trigger();
create trigger cash_transfers_node after insert or delete or update of kind, from_owner_id, to_owner_id on horsegpt.cash_transfers
  for each row execute function core.sync_node_trigger();
create trigger cash_wallets_node after insert or delete or update of owner_id on horsegpt.cash_wallets
  for each row execute function core.sync_node_trigger();
create trigger change_requests_node after insert or delete or update of kind on horsegpt.change_requests
  for each row execute function core.sync_node_trigger();
create trigger chat_stops_node after delete on horsegpt.chat_stops
  for each row execute function core.sync_node_trigger();
create trigger checklist_ticks_node after insert or delete or update of checklist_id, done_by on horsegpt.checklist_ticks
  for each row execute function core.sync_node_trigger();
create trigger checklists_node after insert or delete or update of name, created_by, barn_id on horsegpt.checklists
  for each row execute function core.sync_node_trigger();
create trigger checkout_intents_node after insert or delete or update of account_id, beneficiary_id, plan_slug on horsegpt.checkout_intents
  for each row execute function core.sync_node_trigger();
create trigger claim_match_queue_node after insert or delete or update of user_id, animal_id on horsegpt.claim_match_queue
  for each row execute function core.sync_node_trigger();
create trigger class_divisions_node after insert or delete or update of class_id on horsegpt.class_divisions
  for each row execute function core.sync_node_trigger();
create trigger client_contracts_node after insert or delete or update of kind, title, barn_id, client_user_id, created_by, animal_id on horsegpt.client_contracts
  for each row execute function core.sync_node_trigger();
create trigger club_barns_node after insert or delete or update of title, owner_id on horsegpt.club_barns
  for each row execute function core.sync_node_trigger();
create trigger commerce_rules_node after insert or delete or update of label on horsegpt.commerce_rules
  for each row execute function core.sync_node_trigger();
create trigger contact_optouts_node after insert or delete or update of user_id on horsegpt.contact_optouts
  for each row execute function core.sync_node_trigger();
create trigger corral_groups_node after insert or delete or update of title, owner_id on horsegpt.corral_groups
  for each row execute function core.sync_node_trigger();
create trigger corral_live_rooms_node after insert or delete or update of title, host_id on horsegpt.corral_live_rooms
  for each row execute function core.sync_node_trigger();
create trigger corral_posts_node after insert or delete or update of author_id, group_id, posted_as_thing_uuid, tagged_entity_uuids on horsegpt.corral_posts
  for each row execute function core.sync_node_trigger();
create trigger countertop_tickets_node after insert or delete or update of owner_id on horsegpt.countertop_tickets
  for each row execute function core.sync_node_trigger();
create trigger country_allowlist_node after insert or delete on horsegpt.country_allowlist
  for each row execute function core.sync_node_trigger();
create trigger creator_earnings_node after insert or delete or update of creator_id, purchase_id, membership_id, buyer_id on horsegpt.creator_earnings
  for each row execute function core.sync_node_trigger();
create trigger crewpay_runs_node after insert or delete or update of owner_id, worker_id on horsegpt.crewpay_runs
  for each row execute function core.sync_node_trigger();
create trigger crm_broadcasts_node after insert or delete or update of created_by, business_id on horsegpt.crm_broadcasts
  for each row execute function core.sync_node_trigger();
create trigger crm_export_audit_node after insert or delete or update of business_id, exported_by on horsegpt.crm_export_audit
  for each row execute function core.sync_node_trigger();
create trigger crm_export_tokens_node after insert or delete or update of business_id, issued_to on horsegpt.crm_export_tokens
  for each row execute function core.sync_node_trigger();
create trigger crm_follows_node after insert or delete or update of follower_id, target_uuid, owner_crm_id on horsegpt.crm_follows
  for each row execute function core.sync_node_trigger();
create trigger crm_subscriptions_node after insert or delete or update of user_id, business_id on horsegpt.crm_subscriptions
  for each row execute function core.sync_node_trigger();
create trigger crm_who_has_me_node after insert or delete or update of member_id, business_id on horsegpt.crm_who_has_me
  for each row execute function core.sync_node_trigger();
create trigger data_fix_events_node after insert or delete or update of id, fix_id, actor on horsegpt.data_fix_events
  for each row execute function core.sync_node_trigger();
create trigger data_fixes_node after insert or delete or update of kind, label, reporter, reviewed_by, producer_by, evidence, appeal_of on horsegpt.data_fixes
  for each row execute function core.sync_node_trigger();
create trigger data_requests_node after insert or delete or update of kind, user_id, handled_by on horsegpt.data_requests
  for each row execute function core.sync_node_trigger();
create trigger data_sources_node after insert or delete or update of kind, name on horsegpt.data_sources
  for each row execute function core.sync_node_trigger();
create trigger daysheet_action_cards_node after insert or delete or update of title, owner_id, animal_id on horsegpt.daysheet_action_cards
  for each row execute function core.sync_node_trigger();
create trigger daysheet_staff_reminders_node after insert or delete or update of title, owner_id, animal_id on horsegpt.daysheet_staff_reminders
  for each row execute function core.sync_node_trigger();
create trigger daysheet_voice_logs_node after insert or delete or update of owner_id, animal_id on horsegpt.daysheet_voice_logs
  for each row execute function core.sync_node_trigger();
create trigger dealpapers_node after insert or delete or update of kind, owner_id, counterparty_id, horse_uuid, order_id on horsegpt.dealpapers
  for each row execute function core.sync_node_trigger();
create trigger delegates_node after insert or delete or update of owner_id, delegate_id on horsegpt.delegates
  for each row execute function core.sync_node_trigger();
create trigger directory_claim_invites_node after insert or delete or update of created_by, used_by on horsegpt.directory_claim_invites
  for each row execute function core.sync_node_trigger();
create trigger edit_registry_node after insert or delete or update of created_by on horsegpt.edit_registry
  for each row execute function core.sync_node_trigger();
create trigger entry_extras_node after insert or delete or update of entrant_id, event_id, event_extra_id, entry_id on horsegpt.entry_extras
  for each row execute function core.sync_node_trigger();
create trigger evening_reports_node after insert or delete on horsegpt.evening_reports
  for each row execute function core.sync_node_trigger();
create trigger event_claims_node after insert or delete or update of claimer, event_id, decided_by on horsegpt.event_claims
  for each row execute function core.sync_node_trigger();
create trigger event_extras_node after insert or delete or update of kind, label, event_id on horsegpt.event_extras
  for each row execute function core.sync_node_trigger();
create trigger event_reminders_node after insert or delete or update of user_id, event_id on horsegpt.event_reminders
  for each row execute function core.sync_node_trigger();
create trigger event_rsvps_node after insert or delete or update of user_id, event_id on horsegpt.event_rsvps
  for each row execute function core.sync_node_trigger();
create trigger event_sanctions_node after insert or delete or update of event_id on horsegpt.event_sanctions
  for each row execute function core.sync_node_trigger();
create trigger event_saves_node after insert or delete or update of user_id, event_id on horsegpt.event_saves
  for each row execute function core.sync_node_trigger();
create trigger event_schedule_node after insert or delete or update of label, event_id, class_id on horsegpt.event_schedule
  for each row execute function core.sync_node_trigger();
create trigger event_sponsors_node after insert or delete or update of name, event_id on horsegpt.event_sponsors
  for each row execute function core.sync_node_trigger();
create trigger event_staff_node after insert or delete or update of user_id, event_id, role, added_by on horsegpt.event_staff
  for each row execute function core.sync_node_trigger();
create trigger event_streams_node after insert or delete or update of kind, title, event_id, class_id, created_by on horsegpt.event_streams
  for each row execute function core.sync_node_trigger();
create trigger event_ticket_orders_node after insert or delete or update of buyer_id, event_id, ticket_id on horsegpt.event_ticket_orders
  for each row execute function core.sync_node_trigger();
create trigger event_ticket_types_node after insert or delete or update of name, event_id on horsegpt.event_ticket_types
  for each row execute function core.sync_node_trigger();
create trigger event_updates_node after insert or delete or update of kind, event_id, class_id, created_by on horsegpt.event_updates
  for each row execute function core.sync_node_trigger();
create trigger event_visit_info_node after insert or delete or update of event_id on horsegpt.event_visit_info
  for each row execute function core.sync_node_trigger();
create trigger expense_splits_node after insert or delete or update of expense_id, animal_id on horsegpt.expense_splits
  for each row execute function core.sync_node_trigger();
create trigger extraction_jobs_node after insert or delete or update of owner_id, upload_id on horsegpt.extraction_jobs
  for each row execute function core.sync_node_trigger();
create trigger fact_change_log_node after delete on horsegpt.fact_change_log
  for each row execute function core.sync_node_trigger();
create trigger fact_disputes_node after insert or delete or update of opened_by, fact_id, corrected_fact_id, resolved_by on horsegpt.fact_disputes
  for each row execute function core.sync_node_trigger();
create trigger fact_proposals_node after insert or delete or update of job_id, reviewed_by on horsegpt.fact_proposals
  for each row execute function core.sync_node_trigger();
create trigger fact_votes_node after insert or delete or update of voter, fact_id on horsegpt.fact_votes
  for each row execute function core.sync_node_trigger();
create trigger facts_node after insert or delete or update of created_by, subject_id, upload_id, field_id, confirmed_by on horsegpt.facts
  for each row execute function core.sync_node_trigger();
create trigger fan_scores_node after insert or delete or update of user_id, result_id, class_id on horsegpt.fan_scores
  for each row execute function core.sync_node_trigger();
create trigger fantasy_picks_node after insert or delete or update of user_id, event_id on horsegpt.fantasy_picks
  for each row execute function core.sync_node_trigger();
create trigger farmfund_shares_node after insert or delete or update of owner_id, lender_uuid, horse_uuid on horsegpt.farmfund_shares
  for each row execute function core.sync_node_trigger();
create trigger feature_flags_node after insert or delete or update of key, pending_on_by on horsegpt.feature_flags
  for each row execute function core.sync_node_trigger();
create trigger feature_switches_node after insert or delete or update of key on horsegpt.feature_switches
  for each row execute function core.sync_node_trigger();
create trigger features_node after insert or delete or update of name, key on horsegpt.features
  for each row execute function core.sync_node_trigger();
create trigger feed_items_node after insert or delete or update of kind, plan_id, created_by on horsegpt.feed_items
  for each row execute function core.sync_node_trigger();
create trigger feed_plans_node after insert or delete or update of animal_id, created_by on horsegpt.feed_plans
  for each row execute function core.sync_node_trigger();
create trigger feed_ticks_node after insert or delete or update of plan_id, done_by on horsegpt.feed_ticks
  for each row execute function core.sync_node_trigger();
create trigger field_corrections_node after insert or delete or update of template_id, upload_id, record_type, corrected_by, reviewed_by on horsegpt.field_corrections
  for each row execute function core.sync_node_trigger();
create trigger field_privacy_node after insert or delete or update of user_id, field on horsegpt.field_privacy
  for each row execute function core.sync_node_trigger();
create trigger format_profiles_node after insert or delete or update of name, record_type on horsegpt.format_profiles
  for each row execute function core.sync_node_trigger();
create trigger fundraiser_donations_node after insert or delete or update of donor_id, fundraiser_id on horsegpt.fundraiser_donations
  for each row execute function core.sync_node_trigger();
create trigger fundraisers_node after insert or delete or update of title, profile_id, created_by on horsegpt.fundraisers
  for each row execute function core.sync_node_trigger();
create trigger glossary_terms_node after insert or delete on horsegpt.glossary_terms
  for each row execute function core.sync_node_trigger();
create trigger goal_logs_node after insert or delete or update of user_id, goal_id on horsegpt.goal_logs
  for each row execute function core.sync_node_trigger();
create trigger group_members_node after insert or delete or update of user_id, group_id, invited_by on horsegpt.group_members
  for each row execute function core.sync_node_trigger();
create trigger group_posts_node after insert or delete or update of author, hidden_at, group_id on horsegpt.group_posts
  for each row execute function core.sync_node_trigger();
create trigger handles_node after insert or delete or update of owner_id, handle, target_id on horsegpt.handles
  for each row execute function core.sync_node_trigger();
create trigger haul_posts_node after insert or delete or update of kind, created_by on horsegpt.haul_posts
  for each row execute function core.sync_node_trigger();
create trigger haul_trip_shares_node after insert or delete or update of user_id, trip_id on horsegpt.haul_trip_shares
  for each row execute function core.sync_node_trigger();
create trigger haulroute_roster_node after insert or delete or update of owner_id, trip_id, animal_id on horsegpt.haulroute_roster
  for each row execute function core.sync_node_trigger();
create trigger haulroute_trips_node after insert or delete or update of title, owner_id on horsegpt.haulroute_trips
  for each row execute function core.sync_node_trigger();
create trigger hayfield_lots_node after insert or delete or update of owner_id on horsegpt.hayfield_lots
  for each row execute function core.sync_node_trigger();
create trigger help_articles_node after insert or delete or update of title on horsegpt.help_articles
  for each row execute function core.sync_node_trigger();
create trigger helper_questions_node after insert or delete or update of id, area_code on horsegpt.helper_questions
  for each row execute function core.sync_node_trigger();
create trigger helper_rules_node after insert or delete or update of area_code on horsegpt.helper_rules
  for each row execute function core.sync_node_trigger();
create trigger herdbook_animals_node after insert or delete or update of owner_id, animal_id on horsegpt.herdbook_animals
  for each row execute function core.sync_node_trigger();
create trigger homestead_places_node after insert or delete or update of owner_id on horsegpt.homestead_places
  for each row execute function core.sync_node_trigger();
create trigger horse_field_settings_node after insert or delete or update of animal_id, group_key, set_by on horsegpt.horse_field_settings
  for each row execute function core.sync_node_trigger();
create trigger horse_limits_node after insert or delete or update of user_id, animal_id on horsegpt.horse_limits
  for each row execute function core.sync_node_trigger();
create trigger horse_links_node after insert or delete or update of animal_id, confirmed_by, created_by on horsegpt.horse_links
  for each row execute function core.sync_node_trigger();
create trigger horse_name_aliases_node after insert or delete or update of animal_id on horsegpt.horse_name_aliases
  for each row execute function core.sync_node_trigger();
create trigger horse_ownership_shares_node after insert or delete or update of user_id, animal_id on horsegpt.horse_ownership_shares
  for each row execute function core.sync_node_trigger();
create trigger horse_revisions_node after insert or delete or update of id, animal_id on horsegpt.horse_revisions
  for each row execute function core.sync_node_trigger();
create trigger horse_shares_node after insert or delete or update of user_id, animal_id, granted_by on horsegpt.horse_shares
  for each row execute function core.sync_node_trigger();
create trigger horse_uses_node after insert or delete or update of kind, user_id, animal_id on horsegpt.horse_uses
  for each row execute function core.sync_node_trigger();
create trigger horsepages_listings_node after insert or delete or update of kind, title, owner_id, entity_uuid on horsegpt.horsepages_listings
  for each row execute function core.sync_node_trigger();
create trigger idempotency_keys_node after delete on horsegpt.idempotency_keys
  for each row execute function core.sync_node_trigger();
create trigger impersonation_sessions_node after insert or delete or update of member_id, admin_id on horsegpt.impersonation_sessions
  for each row execute function core.sync_node_trigger();
create trigger ingest_runs_node after insert or delete or update of scraper_id on horsegpt.ingest_runs
  for each row execute function core.sync_node_trigger();
create trigger ingest_scrapers_node after insert or delete or update of label on horsegpt.ingest_scrapers
  for each row execute function core.sync_node_trigger();
create trigger inventory_items_node after insert or delete or update of kind, name, created_by, barn_id on horsegpt.inventory_items
  for each row execute function core.sync_node_trigger();
create trigger invite_links_node after insert or delete or update of label, created_by, used_by, team_profile_id on horsegpt.invite_links
  for each row execute function core.sync_node_trigger();
create trigger invite_share_links_node after insert or delete or update of user_id on horsegpt.invite_share_links
  for each row execute function core.sync_node_trigger();
create trigger invite_waitlist_node after insert or delete on horsegpt.invite_waitlist
  for each row execute function core.sync_node_trigger();
create trigger inviter_corrections_node after insert or delete or update of user_id, old_inviter, new_inviter, corrected_by on horsegpt.inviter_corrections
  for each row execute function core.sync_node_trigger();
create trigger inviter_rollups_node after insert or delete or update of user_id, invited_by on horsegpt.inviter_rollups
  for each row execute function core.sync_node_trigger();
create trigger invoice_lines_node after insert or delete or update of invoice_id, expense_id, care_record_id, animal_id on horsegpt.invoice_lines
  for each row execute function core.sync_node_trigger();
create trigger invoices_node after insert or delete or update of account_id, subscription_id on horsegpt.invoices
  for each row execute function core.sync_node_trigger();
create trigger job_contacts_node after insert or delete or update of user_id, job_id on horsegpt.job_contacts
  for each row execute function core.sync_node_trigger();
create trigger job_posts_node after insert or delete or update of kind, title, poster_id, hidden_at, profile_id on horsegpt.job_posts
  for each row execute function core.sync_node_trigger();
create trigger job_reports_node after insert or delete or update of reporter, job_id on horsegpt.job_reports
  for each row execute function core.sync_node_trigger();
create trigger kill_switch_stepup_node after insert or delete or update of admin_user_id on horsegpt.kill_switch_stepup
  for each row execute function core.sync_node_trigger();
create trigger knowledge_chunks_node after insert or delete or update of source_id on horsegpt.knowledge_chunks
  for each row execute function core.sync_node_trigger();
create trigger knowledge_docs_node after insert or delete or update of title, notebook_id, thing_uuid on horsegpt.knowledge_docs
  for each row execute function core.sync_node_trigger();
create trigger knowledge_notebooks_node after insert or delete or update of title, owner_user_id, thing_uuid, tenant_uuid on horsegpt.knowledge_notebooks
  for each row execute function core.sync_node_trigger();
create trigger knowledge_sources_node after insert or delete or update of kind, title, added_by on horsegpt.knowledge_sources
  for each row execute function core.sync_node_trigger();
create trigger knowledge_vault_chunks_node after insert or delete or update of notebook_id, doc_id, thing_uuid on horsegpt.knowledge_vault_chunks
  for each row execute function core.sync_node_trigger();
create trigger knowledge_watch_jobs_node after insert or delete or update of owner_user_id, notebook_id on horsegpt.knowledge_watch_jobs
  for each row execute function core.sync_node_trigger();
create trigger known_fact_sources_node after delete on horsegpt.known_fact_sources
  for each row execute function core.sync_node_trigger();
create trigger known_facts_node after delete on horsegpt.known_facts
  for each row execute function core.sync_node_trigger();
create trigger known_facts_node_linked after insert or update of animal_id, event_id, rider_profile_id on horsegpt.known_facts
  for each row when (new.animal_id is not null or new.event_id is not null or new.rider_profile_id is not null) execute function core.sync_node_trigger();
create trigger lane1_admin_claim_queue_node after insert or delete or update of member_id, animal_id on horsegpt.lane1_admin_claim_queue
  for each row execute function core.sync_node_trigger();
create trigger lane1_name_memory_node after insert or delete or update of member_id, animal_id on horsegpt.lane1_name_memory
  for each row execute function core.sync_node_trigger();
create trigger lane1_outbox_node after delete on horsegpt.lane1_outbox
  for each row execute function core.sync_node_trigger();
create trigger lane2_cart_papers_node after insert or delete or update of rider_id, entry_id, cert_uuid on horsegpt.lane2_cart_papers
  for each row execute function core.sync_node_trigger();
create trigger lane2_checkins_node after insert or delete or update of producer_id, show_id, entry_id on horsegpt.lane2_checkins
  for each row execute function core.sync_node_trigger();
create trigger lane2_claim_invites_node after insert or delete or update of kind, actor_id, target_id on horsegpt.lane2_claim_invites
  for each row execute function core.sync_node_trigger();
create trigger lane2_draws_node after insert or delete or update of rider_id, show_id, producer_id on horsegpt.lane2_draws
  for each row execute function core.sync_node_trigger();
create trigger lane2_earn_sim_node after insert or delete or update of member_id, horse_uuid on horsegpt.lane2_earn_sim
  for each row execute function core.sync_node_trigger();
create trigger lane2_flyers_node after insert or delete or update of producer_id, show_id on horsegpt.lane2_flyers
  for each row execute function core.sync_node_trigger();
create trigger lane2_match_holds_node after insert or delete or update of member_id on horsegpt.lane2_match_holds
  for each row execute function core.sync_node_trigger();
create trigger lane2_member_uploads_node after insert or delete or update of member_id, horse_uuid, show_id on horsegpt.lane2_member_uploads
  for each row execute function core.sync_node_trigger();
create trigger lane2_money_once_node after insert or delete or update of horse_uuid, owner_id on horsegpt.lane2_money_once
  for each row execute function core.sync_node_trigger();
create trigger lane2_name_memory_node after insert or delete or update of scope_id, horse_uuid on horsegpt.lane2_name_memory
  for each row execute function core.sync_node_trigger();
create trigger lane2_name_undo_node after insert or delete or update of memory_id, actor_id on horsegpt.lane2_name_undo
  for each row execute function core.sync_node_trigger();
create trigger lane2_nec_tracker_node after insert or delete or update of rider_id, producer_id on horsegpt.lane2_nec_tracker
  for each row execute function core.sync_node_trigger();
create trigger lane2_outbox_node after delete on horsegpt.lane2_outbox
  for each row execute function core.sync_node_trigger();
create trigger lane2_packets_node after insert or delete or update of rider_id, show_id on horsegpt.lane2_packets
  for each row execute function core.sync_node_trigger();
create trigger lane2_payouts_node after insert or delete or update of rider_id, show_id, producer_id on horsegpt.lane2_payouts
  for each row execute function core.sync_node_trigger();
create trigger lane2_post_cards_node after insert or delete or update of member_id on horsegpt.lane2_post_cards
  for each row execute function core.sync_node_trigger();
create trigger lane2_pro_clients_node after insert or delete or update of pro_id, client_uuid, horse_uuid on horsegpt.lane2_pro_clients
  for each row execute function core.sync_node_trigger();
create trigger lane2_result_verify_node after insert or delete or update of member_id, horse_uuid on horsegpt.lane2_result_verify
  for each row execute function core.sync_node_trigger();
create trigger lane2_ride_logs_node after insert or delete or update of rider_id, horse_uuid on horsegpt.lane2_ride_logs
  for each row execute function core.sync_node_trigger();
create trigger lane2_rules_node after insert or delete or update of label on horsegpt.lane2_rules
  for each row execute function core.sync_node_trigger();
create trigger lane2_run_clocks_node after insert or delete or update of rider_id, horse_uuid on horsegpt.lane2_run_clocks
  for each row execute function core.sync_node_trigger();
create trigger lane2_run_dedupe_node after insert or delete or update of horse_uuid, owner_id on horsegpt.lane2_run_dedupe
  for each row execute function core.sync_node_trigger();
create trigger lane2_shows_node after insert or delete or update of title, owner_id, event_uuid, producer_uuid on horsegpt.lane2_shows
  for each row execute function core.sync_node_trigger();
create trigger lane2_timing_hooks_node after insert or delete or update of producer_id, show_id, entry_id on horsegpt.lane2_timing_hooks
  for each row execute function core.sync_node_trigger();
create trigger lane2_trail_rides_node after insert or delete or update of rider_id, horse_uuid on horsegpt.lane2_trail_rides
  for each row execute function core.sync_node_trigger();
create trigger lane2_unclaimed_producers_node after insert or delete or update of label, producer_uuid, owner_id, show_id on horsegpt.lane2_unclaimed_producers
  for each row execute function core.sync_node_trigger();
create trigger lane3_app_homes_node after insert or delete on horsegpt.lane3_app_homes
  for each row execute function core.sync_node_trigger();
create trigger lane3_cascade_events_node after insert or delete or update of owner_id, animal_id on horsegpt.lane3_cascade_events
  for each row execute function core.sync_node_trigger();
create trigger lane3_cascade_log_node after insert or delete or update of owner_id, animal_id on horsegpt.lane3_cascade_log
  for each row execute function core.sync_node_trigger();
create trigger lane3_circle_members_node after insert or delete or update of owner_id, circle_id, animal_id on horsegpt.lane3_circle_members
  for each row execute function core.sync_node_trigger();
create trigger lane3_circles_node after insert or delete or update of label on horsegpt.lane3_circles
  for each row execute function core.sync_node_trigger();
create trigger lane3_raw_intake_node after insert or delete or update of owner_id, thing_uuid on horsegpt.lane3_raw_intake
  for each row execute function core.sync_node_trigger();
create trigger lane4_outbox_node after delete on horsegpt.lane4_outbox
  for each row execute function core.sync_node_trigger();
create trigger learn_affiliate_earnings_node after insert or delete or update of earning_id, affiliate_id, buyer_id on horsegpt.learn_affiliate_earnings
  for each row execute function core.sync_node_trigger();
create trigger learn_creator_plans_node after insert or delete or update of creator_id on horsegpt.learn_creator_plans
  for each row execute function core.sync_node_trigger();
create trigger learn_lessons_node after insert or delete or update of title, course_id on horsegpt.learn_lessons
  for each row execute function core.sync_node_trigger();
create trigger learn_memberships_node after insert or delete or update of member_id, creator_id on horsegpt.learn_memberships
  for each row execute function core.sync_node_trigger();
create trigger learn_patterns_node after insert or delete or update of title, hidden_at, author_id, published_by, barn_id on horsegpt.learn_patterns
  for each row execute function core.sync_node_trigger();
create trigger learn_prices_node after insert or delete or update of item_kind, item_id, creator_id on horsegpt.learn_prices
  for each row execute function core.sync_node_trigger();
create trigger learn_progress_node after insert or delete or update of user_id, lesson_id, course_id on horsegpt.learn_progress
  for each row execute function core.sync_node_trigger();
create trigger learn_purchases_node after insert or delete or update of buyer_id, creator_id, item_id on horsegpt.learn_purchases
  for each row execute function core.sync_node_trigger();
create trigger learn_quiz_attempts_node after insert or delete or update of user_id, quiz_id on horsegpt.learn_quiz_attempts
  for each row execute function core.sync_node_trigger();
create trigger learn_quiz_questions_node after insert or delete or update of quiz_id on horsegpt.learn_quiz_questions
  for each row execute function core.sync_node_trigger();
create trigger learn_quizzes_node after insert or delete or update of kind, title, course_id on horsegpt.learn_quizzes
  for each row execute function core.sync_node_trigger();
create trigger learn_videos_node after insert or delete or update of title, hidden_at, course_id, barn_id, author_id, published_by on horsegpt.learn_videos
  for each row execute function core.sync_node_trigger();
create trigger learn_voice_notes_node after insert or delete or update of title, coach_id, rider_id on horsegpt.learn_voice_notes
  for each row execute function core.sync_node_trigger();
create trigger ledger_entries_node after insert or delete on horsegpt.ledger_entries
  for each row execute function core.sync_node_trigger();
create trigger legal_requests_node after insert or delete or update of kind, submitted_by on horsegpt.legal_requests
  for each row execute function core.sync_node_trigger();
create trigger lent_card_shares_node after insert or delete or update of owner_id, animal_id, viewer_id on horsegpt.lent_card_shares
  for each row execute function core.sync_node_trigger();
create trigger listing_alerts_node after insert or delete or update of label, owner_id on horsegpt.listing_alerts
  for each row execute function core.sync_node_trigger();
create trigger listing_feature_orders_node after insert or delete or update of buyer_id, listing_id on horsegpt.listing_feature_orders
  for each row execute function core.sync_node_trigger();
create trigger listing_inquiries_node after insert or delete or update of kind, buyer_id, listing_id, dm_thread_id on horsegpt.listing_inquiries
  for each row execute function core.sync_node_trigger();
create trigger listing_saves_node after insert or delete or update of user_id, listing_id on horsegpt.listing_saves
  for each row execute function core.sync_node_trigger();
create trigger management_areas_node after insert or delete or update of name, code on horsegpt.management_areas
  for each row execute function core.sync_node_trigger();
create trigger match_candidates_node after insert or delete on horsegpt.match_candidates
  for each row execute function core.sync_node_trigger();
create trigger match_coverage_register_node after insert or delete on horsegpt.match_coverage_register
  for each row execute function core.sync_node_trigger();
create trigger match_review_queue_node after insert or delete or update of subject_uuid on horsegpt.match_review_queue
  for each row execute function core.sync_node_trigger();
create trigger match_undo_log_node after insert or delete or update of candidate_id, undone_by on horsegpt.match_undo_log
  for each row execute function core.sync_node_trigger();
create trigger medication_plans_node after insert or delete or update of animal_id, prescribed_by, calendar_event_id, created_by on horsegpt.medication_plans
  for each row execute function core.sync_node_trigger();
create trigger meet_choices_node after insert or delete or update of chooser, target on horsegpt.meet_choices
  for each row execute function core.sync_node_trigger();
create trigger meet_profiles_node after insert or delete or update of user_id, hidden_at on horsegpt.meet_profiles
  for each row execute function core.sync_node_trigger();
create trigger member_match_suggestions_node after insert or delete or update of member_id, target_entity_uuid on horsegpt.member_match_suggestions
  for each row execute function core.sync_node_trigger();
create trigger member_settings_node after insert or delete or update of user_id on horsegpt.member_settings
  for each row execute function core.sync_node_trigger();
create trigger mutes_node after insert or delete or update of muter, target_kind, target_id on horsegpt.mutes
  for each row execute function core.sync_node_trigger();
create trigger news_follows_node after insert or delete or update of kind, user_id, target on horsegpt.news_follows
  for each row execute function core.sync_node_trigger();
create trigger news_items_node after insert or delete or update of title, hidden_at, source_id on horsegpt.news_items
  for each row execute function core.sync_node_trigger();
create trigger news_sources_node after insert or delete or update of kind, name, added_by on horsegpt.news_sources
  for each row execute function core.sync_node_trigger();
create trigger notification_prefs_node after insert or delete or update of user_id, category on horsegpt.notification_prefs
  for each row execute function core.sync_node_trigger();
create trigger notifications_node after delete on horsegpt.notifications
  for each row execute function core.sync_node_trigger();
create trigger offer_bookings_node after insert or delete or update of booker_id, offer_id on horsegpt.offer_bookings
  for each row execute function core.sync_node_trigger();
create trigger office_ledger_node after insert or delete or update of kind, event_id, entry_id, client_uuid, recorded_by on horsegpt.office_ledger
  for each row execute function core.sync_node_trigger();
create trigger open_ag_circles_node after insert or delete or update of owner_user_id on horsegpt.open_ag_circles
  for each row execute function core.sync_node_trigger();
create trigger open_ag_tools_node after insert or delete on horsegpt.open_ag_tools
  for each row execute function core.sync_node_trigger();
create trigger open_ag_web_finds_node after insert or delete or update of owner_user_id, thing_uuid on horsegpt.open_ag_web_finds
  for each row execute function core.sync_node_trigger();
create trigger org_members_node after insert or delete or update of user_id, profile_id, added_by on horsegpt.org_members
  for each row execute function core.sync_node_trigger();
create trigger outbound_events_node after delete on horsegpt.outbound_events
  for each row execute function core.sync_node_trigger();
create trigger outbreak_alerts_node after insert or delete or update of title, added_by on horsegpt.outbreak_alerts
  for each row execute function core.sync_node_trigger();
create trigger owner_of_record_node after insert or delete or update of animal_id on horsegpt.owner_of_record
  for each row execute function core.sync_node_trigger();
create trigger ownership_change_lines_node after insert or delete or update of party_user_id, change_id on horsegpt.ownership_change_lines
  for each row execute function core.sync_node_trigger();
create trigger ownership_changes_node after insert or delete or update of kind, created_by, animal_id on horsegpt.ownership_changes
  for each row execute function core.sync_node_trigger();
create trigger page_claims_node after insert or delete or update of claimant, page_id, decided_by on horsegpt.page_claims
  for each row execute function core.sync_node_trigger();
create trigger page_revisions_node after insert or delete or update of id, page_id on horsegpt.page_revisions
  for each row execute function core.sync_node_trigger();
create trigger paper_field_maps_node after insert or delete or update of animal_id on horsegpt.paper_field_maps
  for each row execute function core.sync_node_trigger();
create trigger papertrail_csv_maps_node after insert or delete or update of owner_id on horsegpt.papertrail_csv_maps
  for each row execute function core.sync_node_trigger();
create trigger papertrail_formats_node after insert or delete or update of label, owner_id on horsegpt.papertrail_formats
  for each row execute function core.sync_node_trigger();
create trigger papertrail_media_jobs_node after insert or delete or update of owner_id on horsegpt.papertrail_media_jobs
  for each row execute function core.sync_node_trigger();
create trigger papertrail_second_checks_node after insert or delete or update of owner_id, animal_id on horsegpt.papertrail_second_checks
  for each row execute function core.sync_node_trigger();
create trigger papertrail_upload_fields_node after insert or delete or update of owner_id, upload_id, animal_id on horsegpt.papertrail_upload_fields
  for each row execute function core.sync_node_trigger();
create trigger pay_accounts_node after insert or delete or update of kind, owner_id on horsegpt.pay_accounts
  for each row execute function core.sync_node_trigger();
create trigger pay_intents_node after insert or delete or update of kind, owner_id on horsegpt.pay_intents
  for each row execute function core.sync_node_trigger();
create trigger payout_screens_node after insert or delete or update of owner_id, payout_id on horsegpt.payout_screens
  for each row execute function core.sync_node_trigger();
create trigger payout_signatures_node after insert or delete or update of payout_id, signer_id on horsegpt.payout_signatures
  for each row execute function core.sync_node_trigger();
create trigger pedigree_notes_node after insert or delete or update of author_id, animal_id on horsegpt.pedigree_notes
  for each row execute function core.sync_node_trigger();
create trigger people_history_node after insert or delete or update of id, animal_id, actor on horsegpt.people_history
  for each row execute function core.sync_node_trigger();
create trigger phone_countries_node after insert or delete or update of name, code on horsegpt.phone_countries
  for each row execute function core.sync_node_trigger();
create trigger place_assignments_node after insert or delete or update of place_id, barn_id, animal_id, created_by on horsegpt.place_assignments
  for each row execute function core.sync_node_trigger();
create trigger plan_features_node after insert or delete or update of plan_slug, feature_key on horsegpt.plan_features
  for each row execute function core.sync_node_trigger();
create trigger plan_grants_node after insert or delete or update of user_id, granted_by, plan_slug on horsegpt.plan_grants
  for each row execute function core.sync_node_trigger();
create trigger plan_limits_node after insert or delete or update of label, plan_code on horsegpt.plan_limits
  for each row execute function core.sync_node_trigger();
create trigger plan_quotas_node after insert or delete on horsegpt.plan_quotas
  for each row execute function core.sync_node_trigger();
create trigger planned_crosses_node after insert or delete or update of label, owner_id, mare_animal_id, stallion_animal_id on horsegpt.planned_crosses
  for each row execute function core.sync_node_trigger();
create trigger plans_node after insert or delete or update of name, slug on horsegpt.plans
  for each row execute function core.sync_node_trigger();
create trigger playbook_steps_node after insert or delete or update of name, playbook_id on horsegpt.playbook_steps
  for each row execute function core.sync_node_trigger();
create trigger playbooks_node after insert or delete on horsegpt.playbooks
  for each row execute function core.sync_node_trigger();
create trigger post_comments_node after insert or delete or update of author, hidden_at, post_id on horsegpt.post_comments
  for each row execute function core.sync_node_trigger();
create trigger post_reactions_node after insert or delete or update of kind, user_id, post_id on horsegpt.post_reactions
  for each row execute function core.sync_node_trigger();
create trigger post_tags_node after insert or delete or update of post_id, tag_kind, tag_id on horsegpt.post_tags
  for each row execute function core.sync_node_trigger();
create trigger price_changes_node after insert or delete or update of plan_slug, created_by on horsegpt.price_changes
  for each row execute function core.sync_node_trigger();
create trigger proactive_greetings_node after insert or delete or update of user_id, invite_uuids on horsegpt.proactive_greetings
  for each row execute function core.sync_node_trigger();
create trigger proactive_nudges_node after insert or delete or update of user_id, trigger_id on horsegpt.proactive_nudges
  for each row execute function core.sync_node_trigger();
create trigger proactive_opt_in_node after insert or delete or update of user_id on horsegpt.proactive_opt_in
  for each row execute function core.sync_node_trigger();
create trigger proactive_triggers_node after insert or delete or update of label on horsegpt.proactive_triggers
  for each row execute function core.sync_node_trigger();
create trigger profile_claim_binds_node after insert or delete or update of member_id, target_entity_uuid on horsegpt.profile_claim_binds
  for each row execute function core.sync_node_trigger();
create trigger program_deadlines_node after insert or delete or update of label, program_id on horsegpt.program_deadlines
  for each row execute function core.sync_node_trigger();
create trigger program_enrollments_node after insert or delete or update of animal_id, program_id, entry_id, created_by on horsegpt.program_enrollments
  for each row execute function core.sync_node_trigger();
create trigger prompts_node after insert or delete or update of id, created_by on horsegpt.prompts
  for each row execute function core.sync_node_trigger();
create trigger proof_runs_node after insert or delete or update of playbook_id on horsegpt.proof_runs
  for each row execute function core.sync_node_trigger();
create trigger proof_steps_node after insert or delete or update of run_id on horsegpt.proof_steps
  for each row execute function core.sync_node_trigger();
create trigger provider_horses_node after insert or delete or update of provider_id, animal_id, created_by on horsegpt.provider_horses
  for each row execute function core.sync_node_trigger();
create trigger public_api_conversations_node after insert or delete or update of title, owner_user_id on horsegpt.public_api_conversations
  for each row execute function core.sync_node_trigger();
create trigger public_api_keys_node after insert or delete or update of label, owner_user_id on horsegpt.public_api_keys
  for each row execute function core.sync_node_trigger();
create trigger public_api_messages_node after insert or delete or update of owner_user_id on horsegpt.public_api_messages
  for each row execute function core.sync_node_trigger();
create trigger public_api_meter_node after delete on horsegpt.public_api_meter
  for each row execute function core.sync_node_trigger();
create trigger push_prompt_log_node after delete on horsegpt.push_prompt_log
  for each row execute function core.sync_node_trigger();
create trigger race_cards_node after insert or delete or update of created_by on horsegpt.race_cards
  for each row execute function core.sync_node_trigger();
create trigger race_entries_node after insert or delete or update of card_id, animal_id on horsegpt.race_entries
  for each row execute function core.sync_node_trigger();
create trigger race_picks_node after insert or delete or update of card_id, win_entry, place_entry, show_entry, exacta_first, exacta_second, user_id on horsegpt.race_picks
  for each row execute function core.sync_node_trigger();
create trigger racing_partners_node after insert or delete or update of name, animal_id on horsegpt.racing_partners
  for each row execute function core.sync_node_trigger();
create trigger racing_partnerships_node after insert or delete or update of name, animal_id on horsegpt.racing_partnerships
  for each row execute function core.sync_node_trigger();
create trigger ranchsky_notes_node after insert or delete or update of owner_id on horsegpt.ranchsky_notes
  for each row execute function core.sync_node_trigger();
create trigger ranchwatch_alerts_node after insert or delete or update of title, owner_id on horsegpt.ranchwatch_alerts
  for each row execute function core.sync_node_trigger();
create trigger rate_limit_rules_node after insert or delete on horsegpt.rate_limit_rules
  for each row execute function core.sync_node_trigger();
create trigger record_files_node after insert or delete or update of owner_id, source_id on horsegpt.record_files
  for each row execute function core.sync_node_trigger();
create trigger record_links_node after insert or delete or update of owner_id, source_id, target_id on horsegpt.record_links
  for each row execute function core.sync_node_trigger();
create trigger record_reputation_node after insert or delete or update of user_id on horsegpt.record_reputation
  for each row execute function core.sync_node_trigger();
create trigger record_types_node after insert or delete or update of label, code on horsegpt.record_types
  for each row execute function core.sync_node_trigger();
create trigger record_votes_node after insert or delete or update of voter, fix_id on horsegpt.record_votes
  for each row execute function core.sync_node_trigger();
create trigger refresh_rules_node after insert or delete or update of refresh_class on horsegpt.refresh_rules
  for each row execute function core.sync_node_trigger();
create trigger refunds_node after insert or delete or update of kind, account_id, invoice_id, requested_by on horsegpt.refunds
  for each row execute function core.sync_node_trigger();
create trigger registry_claims_node after insert or delete or update of kind, claimant, decided_by on horsegpt.registry_claims
  for each row execute function core.sync_node_trigger();
create trigger registry_links_node after insert or delete or update of kind, user_id, claim_id, removed_by on horsegpt.registry_links
  for each row execute function core.sync_node_trigger();
create trigger rehoming_enquiries_node after insert or delete or update of sender_id, listing_id on horsegpt.rehoming_enquiries
  for each row execute function core.sync_node_trigger();
create trigger rehoming_listings_node after insert or delete or update of kind, owner_id, profile_id on horsegpt.rehoming_listings
  for each row execute function core.sync_node_trigger();
create trigger report_actions_node after insert or delete or update of report_id, acted_by on horsegpt.report_actions
  for each row execute function core.sync_node_trigger();
create trigger report_formats_node after insert or delete or update of label on horsegpt.report_formats
  for each row execute function core.sync_node_trigger();
create trigger reports_node after insert or delete or update of reporter, target_id, target_owner, resolved_by on horsegpt.reports
  for each row execute function core.sync_node_trigger();
create trigger research_jobs_node after insert or delete or update of asked_by on horsegpt.research_jobs
  for each row execute function core.sync_node_trigger();
create trigger research_log_node after delete on horsegpt.research_log
  for each row execute function core.sync_node_trigger();
create trigger result_column_maps_node after insert or delete or update of name, owner_id on horsegpt.result_column_maps
  for each row execute function core.sync_node_trigger();
create trigger result_conflict_flags_node after insert or delete or update of animal_id on horsegpt.result_conflict_flags
  for each row execute function core.sync_node_trigger();
create trigger result_money_fingerprints_node after insert or delete or update of animal_id on horsegpt.result_money_fingerprints
  for each row execute function core.sync_node_trigger();
create trigger result_payouts_node after insert or delete or update of result_id, payee_profile_id on horsegpt.result_payouts
  for each row execute function core.sync_node_trigger();
create trigger result_upload_rows_node after insert or delete or update of upload_id, class_id, matched_rider_profile_id, matched_animal_id on horsegpt.result_upload_rows
  for each row execute function core.sync_node_trigger();
create trigger result_uploads_node after insert or delete or update of uploaded_by, event_id, data_source_id, org_profile_id, format_profile_id, replaces_upload_id, published_by on horsegpt.result_uploads
  for each row execute function core.sync_node_trigger();
create trigger rider_claims_node after insert or delete or update of claimer, rider_profile_id, result_ids, reviewed_by on horsegpt.rider_claims
  for each row execute function core.sync_node_trigger();
create trigger rider_goals_node after insert or delete or update of kind, title, user_id, animal_id on horsegpt.rider_goals
  for each row execute function core.sync_node_trigger();
create trigger roadmap_change_requests_node after insert or delete or update of requested_by, approved_by on horsegpt.roadmap_change_requests
  for each row execute function core.sync_node_trigger();
create trigger roadmap_items_node after insert or delete or update of kind, title, created_by on horsegpt.roadmap_items
  for each row execute function core.sync_node_trigger();
create trigger role_capabilities_node after insert or delete or update of role_id on horsegpt.role_capabilities
  for each row execute function core.sync_node_trigger();
create trigger roles_node after insert or delete or update of label on horsegpt.roles
  for each row execute function core.sync_node_trigger();
create trigger rulebook_changes_node after insert or delete or update of kind, thing_id on horsegpt.rulebook_changes
  for each row execute function core.sync_node_trigger();
create trigger rulebook_links_node after insert or delete or update of subject_id, object_id on horsegpt.rulebook_links
  for each row execute function core.sync_node_trigger();
create trigger rulebook_orgs_node after insert or delete or update of kind, name on horsegpt.rulebook_orgs
  for each row execute function core.sync_node_trigger();
create trigger rulebook_programs_node after insert or delete or update of kind, name, run_by on horsegpt.rulebook_programs
  for each row execute function core.sync_node_trigger();
create trigger rulebook_rules_node after insert or delete or update of title, org_id, program_id on horsegpt.rulebook_rules
  for each row execute function core.sync_node_trigger();
create trigger rulebook_settings_node after insert or delete on horsegpt.rulebook_settings
  for each row execute function core.sync_node_trigger();
create trigger rulebook_watch_pages_node after insert or delete or update of thing_id on horsegpt.rulebook_watch_pages
  for each row execute function core.sync_node_trigger();
create trigger safehaven_cases_node after insert or delete or update of title, owner_id, animal_id on horsegpt.safehaven_cases
  for each row execute function core.sync_node_trigger();
create trigger safety_guardian_controls_node after insert or delete or update of guardian_id, minor_id on horsegpt.safety_guardian_controls
  for each row execute function core.sync_node_trigger();
create trigger sale_events_node after insert or delete or update of kind, id, account_id, invoice_id, refund_id on horsegpt.sale_events
  for each row execute function core.sync_node_trigger();
create trigger sale_notes_node after insert or delete or update of owner_id, sale_result_id on horsegpt.sale_notes
  for each row execute function core.sync_node_trigger();
create trigger sale_results_node after insert or delete or update of data_source_id, animal_id on horsegpt.sale_results
  for each row execute function core.sync_node_trigger();
create trigger sales_leads_node after insert or delete or update of created_by, buyer_user_id, barn_id, listing_ref, animal_id on horsegpt.sales_leads
  for each row execute function core.sync_node_trigger();
create trigger saved_alerts_node after insert or delete or update of owner_id on horsegpt.saved_alerts
  for each row execute function core.sync_node_trigger();
create trigger saved_patterns_node after insert or delete or update of title, owner_id on horsegpt.saved_patterns
  for each row execute function core.sync_node_trigger();
create trigger self_referral_guards_node after insert or delete or update of member_id on horsegpt.self_referral_guards
  for each row execute function core.sync_node_trigger();
create trigger seller_reviews_node after insert or delete or update of seller_id, reviewer_id, listing_id on horsegpt.seller_reviews
  for each row execute function core.sync_node_trigger();
create trigger service_requests_node after insert or delete or update of kind, user_id, ticket_id on horsegpt.service_requests
  for each row execute function core.sync_node_trigger();
create trigger setting_definitions_node after insert or delete or update of label on horsegpt.setting_definitions
  for each row execute function core.sync_node_trigger();
create trigger settings_snapshots_node after insert or delete or update of taken_by on horsegpt.settings_snapshots
  for each row execute function core.sync_node_trigger();
create trigger setup_answers_node after insert or delete or update of user_id, question_id on horsegpt.setup_answers
  for each row execute function core.sync_node_trigger();
create trigger setup_lists_node after insert or delete or update of name on horsegpt.setup_lists
  for each row execute function core.sync_node_trigger();
create trigger setup_progress_node after insert or delete or update of user_id on horsegpt.setup_progress
  for each row execute function core.sync_node_trigger();
create trigger setup_questions_node after insert or delete or update of id on horsegpt.setup_questions
  for each row execute function core.sync_node_trigger();
create trigger share_links_node after insert or delete or update of kind, created_by on horsegpt.share_links
  for each row execute function core.sync_node_trigger();
create trigger show_day_plans_node after insert or delete or update of owner_id, entry_id, event_id, animal_id on horsegpt.show_day_plans
  for each row execute function core.sync_node_trigger();
create trigger show_office_timer_hooks_node after insert or delete or update of event_id on horsegpt.show_office_timer_hooks
  for each row execute function core.sync_node_trigger();
create trigger slo_rules_node after insert or delete or update of label on horsegpt.slo_rules
  for each row execute function core.sync_node_trigger();
create trigger smart_links_node after insert or delete or update of target_entity_uuid on horsegpt.smart_links
  for each row execute function core.sync_node_trigger();
create trigger sponsors_node after insert or delete or update of name, created_by on horsegpt.sponsors
  for each row execute function core.sync_node_trigger();
create trigger sport_result_upload_log_node after delete on horsegpt.sport_result_upload_log
  for each row execute function core.sync_node_trigger();
create trigger sport_result_uploads_node after insert or delete or update of submitted_by, reviewed_by on horsegpt.sport_result_uploads
  for each row execute function core.sync_node_trigger();
create trigger stablebook_dna_orders_node after insert or delete or update of owner_id, animal_id on horsegpt.stablebook_dna_orders
  for each row execute function core.sync_node_trigger();
create trigger stablebook_dna_prices_node after insert or delete or update of owner_id on horsegpt.stablebook_dna_prices
  for each row execute function core.sync_node_trigger();
create trigger stablebook_owner_history_node after insert or delete or update of owner_id, animal_id on horsegpt.stablebook_owner_history
  for each row execute function core.sync_node_trigger();
create trigger stablebook_profiles_node after insert or delete or update of owner_id, animal_id on horsegpt.stablebook_profiles
  for each row execute function core.sync_node_trigger();
create trigger stablebook_share_rows_node after insert or delete or update of owner_id, animal_id on horsegpt.stablebook_share_rows
  for each row execute function core.sync_node_trigger();
create trigger stablecover_policies_node after insert or delete or update of owner_id, horse_uuid on horsegpt.stablecover_policies
  for each row execute function core.sync_node_trigger();
create trigger stall_bookings_node after insert or delete or update of kind, owner_id, event_id, event_extra_id, animal_id on horsegpt.stall_bookings
  for each row execute function core.sync_node_trigger();
create trigger stallion_details_node after insert or delete or update of animal_id, standing_at_profile_id on horsegpt.stallion_details
  for each row execute function core.sync_node_trigger();
create trigger stallion_semen_log_node after insert or delete or update of owner_id, animal_id, breeding_id on horsegpt.stallion_semen_log
  for each row execute function core.sync_node_trigger();
create trigger stallionrow_breedings_node after insert or delete or update of owner_id, stallion_id, mare_id, foal_id on horsegpt.stallionrow_breedings
  for each row execute function core.sync_node_trigger();
create trigger stallionrow_public_pages_node after insert or delete or update of owner_id, stallion_id on horsegpt.stallionrow_public_pages
  for each row execute function core.sync_node_trigger();
create trigger stallionrow_tanks_node after insert or delete or update of owner_id, stallion_id on horsegpt.stallionrow_tanks
  for each row execute function core.sync_node_trigger();
create trigger standings_node after insert or delete or update of data_source_id, rider_profile_id, animal_id on horsegpt.standings
  for each row execute function core.sync_node_trigger();
create trigger starter_ask_requirements_node after insert or delete or update of ask_id on horsegpt.starter_ask_requirements
  for each row execute function core.sync_node_trigger();
create trigger starter_asks_node after insert or delete or update of duplicate_of, proof_run_id, created_by on horsegpt.starter_asks
  for each row execute function core.sync_node_trigger();
create trigger stock_animals_node after insert or delete or update of kind, owner_id on horsegpt.stock_animals
  for each row execute function core.sync_node_trigger();
create trigger stock_health_notes_node after insert or delete or update of owner_id, stock_id on horsegpt.stock_health_notes
  for each row execute function core.sync_node_trigger();
create trigger stock_use_log_node after insert or delete or update of owner_id, stock_id on horsegpt.stock_use_log
  for each row execute function core.sync_node_trigger();
create trigger studio_channel_posts_node after insert or delete or update of business_id on horsegpt.studio_channel_posts
  for each row execute function core.sync_node_trigger();
create trigger studio_controls_node after insert or delete or update of label on horsegpt.studio_controls
  for each row execute function core.sync_node_trigger();
create trigger studio_discount_codes_node after insert or delete or update of business_id on horsegpt.studio_discount_codes
  for each row execute function core.sync_node_trigger();
create trigger studio_promo_kits_node after insert or delete or update of business_id on horsegpt.studio_promo_kits
  for each row execute function core.sync_node_trigger();
create trigger subscriptions_node after insert or delete or update of account_id, beneficiary_id, plan_slug, intent_id on horsegpt.subscriptions
  for each row execute function core.sync_node_trigger();
create trigger support_messages_node after insert or delete or update of ticket_id, author_id on horsegpt.support_messages
  for each row execute function core.sync_node_trigger();
create trigger support_replies_node after insert or delete or update of title on horsegpt.support_replies
  for each row execute function core.sync_node_trigger();
create trigger support_tickets_node after insert or delete or update of user_id on horsegpt.support_tickets
  for each row execute function core.sync_node_trigger();
create trigger suppressions_node after insert or delete or update of created_by on horsegpt.suppressions
  for each row execute function core.sync_node_trigger();
create trigger system_settings_node after insert or delete or update of label, key on horsegpt.system_settings
  for each row execute function core.sync_node_trigger();
create trigger taxonomy_aliases_node after insert or delete or update of kind on horsegpt.taxonomy_aliases
  for each row execute function core.sync_node_trigger();
create trigger team_join_requests_node after insert or delete or update of user_id, profile_id, decided_by on horsegpt.team_join_requests
  for each row execute function core.sync_node_trigger();
create trigger team_seats_node after insert or delete or update of user_id, subscription_id, invited_by on horsegpt.team_seats
  for each row execute function core.sync_node_trigger();
create trigger three_way_jobs_node after insert or delete on horsegpt.three_way_jobs
  for each row execute function core.sync_node_trigger();
create trigger time_entries_node after insert or delete or update of user_id, barn_id on horsegpt.time_entries
  for each row execute function core.sync_node_trigger();
create trigger townless_name_bucket_node after insert or delete on horsegpt.townless_name_bucket
  for each row execute function core.sync_node_trigger();
create trigger tradingpost_leads_node after insert or delete or update of kind, owner_id, horse_uuid on horsegpt.tradingpost_leads
  for each row execute function core.sync_node_trigger();
create trigger tradingpost_orders_node after insert or delete or update of buyer_id, listing_uuid, horse_uuid, seller_id on horsegpt.tradingpost_orders
  for each row execute function core.sync_node_trigger();
create trigger training_plans_node after insert or delete or update of title, user_id, animal_id on horsegpt.training_plans
  for each row execute function core.sync_node_trigger();
create trigger travel_stop_stays_node after insert or delete or update of user_id, stop_id on horsegpt.travel_stop_stays
  for each row execute function core.sync_node_trigger();
create trigger travel_stops_node after insert or delete or update of name, created_by on horsegpt.travel_stops
  for each row execute function core.sync_node_trigger();
create trigger trust_levels_node after insert or delete or update of name, level on horsegpt.trust_levels
  for each row execute function core.sync_node_trigger();
create trigger turnout_groups_node after insert or delete or update of name, barn_id, place_id, animal_ids, created_by on horsegpt.turnout_groups
  for each row execute function core.sync_node_trigger();
create trigger upload_fields_node after insert or delete or update of label, upload_id, job_id, target_id, decided_by on horsegpt.upload_fields
  for each row execute function core.sync_node_trigger();
create trigger upload_links_node after insert or delete or update of upload_id, target_id on horsegpt.upload_links
  for each row execute function core.sync_node_trigger();
create trigger upload_log_node after delete on horsegpt.upload_log
  for each row execute function core.sync_node_trigger();
create trigger upload_shares_node after insert or delete or update of label, owner_id, upload_id, shared_with on horsegpt.upload_shares
  for each row execute function core.sync_node_trigger();
create trigger upload_tags_node after insert or delete or update of label, upload_id, target_id on horsegpt.upload_tags
  for each row execute function core.sync_node_trigger();
create trigger user_ai_context_node after insert or delete or update of user_id on horsegpt.user_ai_context
  for each row execute function core.sync_node_trigger();
create trigger user_scope_roles_node after insert or delete or update of user_id, role_id, scope_id on horsegpt.user_scope_roles
  for each row execute function core.sync_node_trigger();
create trigger user_shell_pins_node after insert or delete or update of user_id on horsegpt.user_shell_pins
  for each row execute function core.sync_node_trigger();
create trigger venue_map_pins_node after insert or delete or update of kind, label, event_id on horsegpt.venue_map_pins
  for each row execute function core.sync_node_trigger();
create trigger vetvault_access_grants_node after insert or delete or update of owner_id, animal_id, grantee_id on horsegpt.vetvault_access_grants
  for each row execute function core.sync_node_trigger();
create trigger vetvault_paid_toggles_node after insert or delete or update of owner_id, animal_id, grantee_id on horsegpt.vetvault_paid_toggles
  for each row execute function core.sync_node_trigger();
create trigger vetvault_records_node after insert or delete or update of kind, title, owner_id, animal_id on horsegpt.vetvault_records
  for each row execute function core.sync_node_trigger();
create trigger video_comments_node after insert or delete or update of training_log_id, author_id on horsegpt.video_comments
  for each row execute function core.sync_node_trigger();
create trigger video_shares_node after insert or delete or update of owner_id, training_log_id, coach_id on horsegpt.video_shares
  for each row execute function core.sync_node_trigger();
create trigger view_as_sessions_node after insert or delete or update of admin_user_id, member_user_id on horsegpt.view_as_sessions
  for each row execute function core.sync_node_trigger();
create trigger visibility_defaults_node after insert or delete or update of label, key on horsegpt.visibility_defaults
  for each row execute function core.sync_node_trigger();
create trigger volunteer_shifts_node after insert or delete or update of volunteer_id, event_id on horsegpt.volunteer_shifts
  for each row execute function core.sync_node_trigger();
create trigger waiver_forms_node after insert or delete or update of kind, title, profile_id, created_by on horsegpt.waiver_forms
  for each row execute function core.sync_node_trigger();
create trigger waiver_signatures_node after insert or delete or update of signer_user_id, form_id, profile_id on horsegpt.waiver_signatures
  for each row execute function core.sync_node_trigger();
create trigger watches_node after insert or delete or update of owner_id, animal_id, event_id, profile_id on horsegpt.watches
  for each row execute function core.sync_node_trigger();
create trigger web_searches_node after delete on horsegpt.web_searches
  for each row execute function core.sync_node_trigger();
create trigger web_sources_node after delete on horsegpt.web_sources
  for each row execute function core.sync_node_trigger();
create trigger webhook_events_node after delete on horsegpt.webhook_events
  for each row execute function core.sync_node_trigger();
create trigger wiki_dirty_node after delete on horsegpt.wiki_dirty
  for each row execute function core.sync_node_trigger();
create trigger wiki_merge_log_node after delete on horsegpt.wiki_merge_log
  for each row execute function core.sync_node_trigger();
create trigger wiki_stats_cache_node after delete on horsegpt.wiki_stats_cache
  for each row execute function core.sync_node_trigger();
create trigger wiki_stats_delta_node after delete on horsegpt.wiki_stats_delta
  for each row execute function core.sync_node_trigger();
create trigger wiki_subject_index_node after delete on horsegpt.wiki_subject_index
  for each row execute function core.sync_node_trigger();
create trigger yallsify_questions_node after insert or delete or update of asker_id, site_id on horsegpt.yallsify_questions
  for each row execute function core.sync_node_trigger();
create trigger yallsify_sites_node after insert or delete or update of title, owner_id, stallion_uuid on horsegpt.yallsify_sites
  for each row execute function core.sync_node_trigger();

-- Admin's look-up: by UUID, by name, or by table (its newest records). A giant list's row becomes a node here.
create function horsegpt.admin_find_nodes(p_query text, p_limit integer)
returns table (thing_uuid uuid, entity_type text, kind text, label text, home_table text, claim_status text)
language plpgsql security definer set search_path = '' as $$
declare v_query text := btrim(coalesce(p_query, '')); v_uuid uuid;
begin
  if not horsegpt.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  if v_query ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
    v_uuid := v_query::uuid;
    if not exists (select 1 from ident.things t where t.thing_uuid = v_uuid) then perform core.register_on_demand(v_uuid); end if;
  end if;
  return query
    select t.thing_uuid, t.entity_type, t.kind, t.label, t.home_table, t.claim_status from ident.things t
     where v_query <> '' and (t.thing_uuid = v_uuid or (v_uuid is null and (
             strpos(lower(t.label), lower(v_query)) > 0 or t.home_table = 'horsegpt.' || replace(lower(v_query), ' ', '_'))))
     order by t.created_at desc limit p_limit;
end $$;

create function horsegpt.admin_node_links(p_node uuid, p_limit integer)
returns table (edge_uuid uuid, relation text, other_uuid uuid, other_label text, other_kind text, other_table text, active boolean, since timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  return query
    select e.edge_uuid, case when e.from_uuid = p_node then e.relation_type else horsegpt.graph_inverse_relation(e.relation_type) end,
           t.thing_uuid, t.label, t.kind, t.home_table, e.is_active and (e.valid_to is null or e.valid_to > now()), e.valid_from
      from core.graph_edges e
      left join ident.things t on t.thing_uuid = case when e.from_uuid = p_node then e.to_uuid else e.from_uuid end
     where p_node in (e.from_uuid, e.to_uuid)
     order by 7 desc, e.valid_from desc limit p_limit;
end $$;
revoke all on function horsegpt.admin_find_nodes(text, integer) from public, anon;
revoke all on function horsegpt.admin_node_links(uuid, integer) from public, anon;
grant execute on function horsegpt.admin_find_nodes(text, integer) to authenticated;
grant execute on function horsegpt.admin_node_links(uuid, integer) to authenticated;
