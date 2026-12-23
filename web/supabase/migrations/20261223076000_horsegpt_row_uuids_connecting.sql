-- The connecting tables (a horse on a barn list, a vote, a saved show) were found only by two IDs together. Every row now
-- has its own UUID, so each can be a node. Added as empty columns and then filled, so no table is rewritten.
-- Undo: web/supabase/undo/UNDO_20261223076000_horsegpt_row_uuids_connecting.sql

alter table horsegpt.add_later add column if not exists row_uuid uuid;
alter table horsegpt.add_later alter column row_uuid set default gen_random_uuid();
update horsegpt.add_later set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists add_later_row_uuid_uidx on horsegpt.add_later (row_uuid);
alter table horsegpt.add_later alter column row_uuid set not null;

alter table horsegpt.admins add column if not exists row_uuid uuid;
alter table horsegpt.admins alter column row_uuid set default gen_random_uuid();
update horsegpt.admins set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists admins_row_uuid_uidx on horsegpt.admins (row_uuid);
alter table horsegpt.admins alter column row_uuid set not null;

alter table horsegpt.ai_preset_models add column if not exists row_uuid uuid;
alter table horsegpt.ai_preset_models alter column row_uuid set default gen_random_uuid();
update horsegpt.ai_preset_models set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists ai_preset_models_row_uuid_uidx on horsegpt.ai_preset_models (row_uuid);
alter table horsegpt.ai_preset_models alter column row_uuid set not null;

alter table horsegpt.animal_parentage add column if not exists row_uuid uuid;
alter table horsegpt.animal_parentage alter column row_uuid set default gen_random_uuid();
update horsegpt.animal_parentage set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists animal_parentage_row_uuid_uidx on horsegpt.animal_parentage (row_uuid);
alter table horsegpt.animal_parentage alter column row_uuid set not null;

alter table horsegpt.answer_test_results add column if not exists row_uuid uuid;
alter table horsegpt.answer_test_results alter column row_uuid set default gen_random_uuid();
update horsegpt.answer_test_results set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists answer_test_results_row_uuid_uidx on horsegpt.answer_test_results (row_uuid);
alter table horsegpt.answer_test_results alter column row_uuid set not null;

alter table horsegpt.area_suggestion_votes add column if not exists row_uuid uuid;
alter table horsegpt.area_suggestion_votes alter column row_uuid set default gen_random_uuid();
update horsegpt.area_suggestion_votes set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists area_suggestion_votes_row_uuid_uidx on horsegpt.area_suggestion_votes (row_uuid);
alter table horsegpt.area_suggestion_votes alter column row_uuid set not null;

alter table horsegpt.barn_horses add column if not exists row_uuid uuid;
alter table horsegpt.barn_horses alter column row_uuid set default gen_random_uuid();
update horsegpt.barn_horses set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists barn_horses_row_uuid_uidx on horsegpt.barn_horses (row_uuid);
alter table horsegpt.barn_horses alter column row_uuid set not null;

alter table horsegpt.billing_notices_sent add column if not exists row_uuid uuid;
alter table horsegpt.billing_notices_sent alter column row_uuid set default gen_random_uuid();
update horsegpt.billing_notices_sent set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists billing_notices_sent_row_uuid_uidx on horsegpt.billing_notices_sent (row_uuid);
alter table horsegpt.billing_notices_sent alter column row_uuid set not null;

alter table horsegpt.blocks add column if not exists row_uuid uuid;
alter table horsegpt.blocks alter column row_uuid set default gen_random_uuid();
update horsegpt.blocks set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists blocks_row_uuid_uidx on horsegpt.blocks (row_uuid);
alter table horsegpt.blocks alter column row_uuid set not null;

alter table horsegpt.calendar_event_animals add column if not exists row_uuid uuid;
alter table horsegpt.calendar_event_animals alter column row_uuid set default gen_random_uuid();
update horsegpt.calendar_event_animals set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists calendar_event_animals_row_uuid_uidx on horsegpt.calendar_event_animals (row_uuid);
alter table horsegpt.calendar_event_animals alter column row_uuid set not null;

alter table horsegpt.care_notification_prefs add column if not exists row_uuid uuid;
alter table horsegpt.care_notification_prefs alter column row_uuid set default gen_random_uuid();
update horsegpt.care_notification_prefs set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists care_notification_prefs_row_uuid_uidx on horsegpt.care_notification_prefs (row_uuid);
alter table horsegpt.care_notification_prefs alter column row_uuid set not null;

alter table horsegpt.chat_stops add column if not exists row_uuid uuid;
alter table horsegpt.chat_stops alter column row_uuid set default gen_random_uuid();
update horsegpt.chat_stops set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists chat_stops_row_uuid_uidx on horsegpt.chat_stops (row_uuid);
alter table horsegpt.chat_stops alter column row_uuid set not null;

alter table horsegpt.contact_optouts add column if not exists row_uuid uuid;
alter table horsegpt.contact_optouts alter column row_uuid set default gen_random_uuid();
update horsegpt.contact_optouts set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists contact_optouts_row_uuid_uidx on horsegpt.contact_optouts (row_uuid);
alter table horsegpt.contact_optouts alter column row_uuid set not null;

alter table horsegpt.delegates add column if not exists row_uuid uuid;
alter table horsegpt.delegates alter column row_uuid set default gen_random_uuid();
update horsegpt.delegates set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists delegates_row_uuid_uidx on horsegpt.delegates (row_uuid);
alter table horsegpt.delegates alter column row_uuid set not null;

alter table horsegpt.event_rsvps add column if not exists row_uuid uuid;
alter table horsegpt.event_rsvps alter column row_uuid set default gen_random_uuid();
update horsegpt.event_rsvps set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists event_rsvps_row_uuid_uidx on horsegpt.event_rsvps (row_uuid);
alter table horsegpt.event_rsvps alter column row_uuid set not null;

alter table horsegpt.event_saves add column if not exists row_uuid uuid;
alter table horsegpt.event_saves alter column row_uuid set default gen_random_uuid();
update horsegpt.event_saves set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists event_saves_row_uuid_uidx on horsegpt.event_saves (row_uuid);
alter table horsegpt.event_saves alter column row_uuid set not null;

alter table horsegpt.event_staff add column if not exists row_uuid uuid;
alter table horsegpt.event_staff alter column row_uuid set default gen_random_uuid();
update horsegpt.event_staff set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists event_staff_row_uuid_uidx on horsegpt.event_staff (row_uuid);
alter table horsegpt.event_staff alter column row_uuid set not null;

alter table horsegpt.event_visit_info add column if not exists row_uuid uuid;
alter table horsegpt.event_visit_info alter column row_uuid set default gen_random_uuid();
update horsegpt.event_visit_info set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists event_visit_info_row_uuid_uidx on horsegpt.event_visit_info (row_uuid);
alter table horsegpt.event_visit_info alter column row_uuid set not null;

alter table horsegpt.expense_splits add column if not exists row_uuid uuid;
alter table horsegpt.expense_splits alter column row_uuid set default gen_random_uuid();
update horsegpt.expense_splits set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists expense_splits_row_uuid_uidx on horsegpt.expense_splits (row_uuid);
alter table horsegpt.expense_splits alter column row_uuid set not null;

alter table horsegpt.fact_votes add column if not exists row_uuid uuid;
alter table horsegpt.fact_votes alter column row_uuid set default gen_random_uuid();
update horsegpt.fact_votes set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists fact_votes_row_uuid_uidx on horsegpt.fact_votes (row_uuid);
alter table horsegpt.fact_votes alter column row_uuid set not null;

alter table horsegpt.fan_scores add column if not exists row_uuid uuid;
alter table horsegpt.fan_scores alter column row_uuid set default gen_random_uuid();
update horsegpt.fan_scores set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists fan_scores_row_uuid_uidx on horsegpt.fan_scores (row_uuid);
alter table horsegpt.fan_scores alter column row_uuid set not null;

alter table horsegpt.field_privacy add column if not exists row_uuid uuid;
alter table horsegpt.field_privacy alter column row_uuid set default gen_random_uuid();
update horsegpt.field_privacy set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists field_privacy_row_uuid_uidx on horsegpt.field_privacy (row_uuid);
alter table horsegpt.field_privacy alter column row_uuid set not null;

alter table horsegpt.group_members add column if not exists row_uuid uuid;
alter table horsegpt.group_members alter column row_uuid set default gen_random_uuid();
update horsegpt.group_members set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists group_members_row_uuid_uidx on horsegpt.group_members (row_uuid);
alter table horsegpt.group_members alter column row_uuid set not null;

alter table horsegpt.horse_field_settings add column if not exists row_uuid uuid;
alter table horsegpt.horse_field_settings alter column row_uuid set default gen_random_uuid();
update horsegpt.horse_field_settings set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists horse_field_settings_row_uuid_uidx on horsegpt.horse_field_settings (row_uuid);
alter table horsegpt.horse_field_settings alter column row_uuid set not null;

alter table horsegpt.horse_limits add column if not exists row_uuid uuid;
alter table horsegpt.horse_limits alter column row_uuid set default gen_random_uuid();
update horsegpt.horse_limits set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists horse_limits_row_uuid_uidx on horsegpt.horse_limits (row_uuid);
alter table horsegpt.horse_limits alter column row_uuid set not null;

alter table horsegpt.horse_shares add column if not exists row_uuid uuid;
alter table horsegpt.horse_shares alter column row_uuid set default gen_random_uuid();
update horsegpt.horse_shares set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists horse_shares_row_uuid_uidx on horsegpt.horse_shares (row_uuid);
alter table horsegpt.horse_shares alter column row_uuid set not null;

alter table horsegpt.invite_share_links add column if not exists row_uuid uuid;
alter table horsegpt.invite_share_links alter column row_uuid set default gen_random_uuid();
update horsegpt.invite_share_links set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists invite_share_links_row_uuid_uidx on horsegpt.invite_share_links (row_uuid);
alter table horsegpt.invite_share_links alter column row_uuid set not null;

alter table horsegpt.inviter_rollups add column if not exists row_uuid uuid;
alter table horsegpt.inviter_rollups alter column row_uuid set default gen_random_uuid();
update horsegpt.inviter_rollups set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists inviter_rollups_row_uuid_uidx on horsegpt.inviter_rollups (row_uuid);
alter table horsegpt.inviter_rollups alter column row_uuid set not null;

alter table horsegpt.job_contacts add column if not exists row_uuid uuid;
alter table horsegpt.job_contacts alter column row_uuid set default gen_random_uuid();
update horsegpt.job_contacts set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists job_contacts_row_uuid_uidx on horsegpt.job_contacts (row_uuid);
alter table horsegpt.job_contacts alter column row_uuid set not null;

alter table horsegpt.job_reports add column if not exists row_uuid uuid;
alter table horsegpt.job_reports alter column row_uuid set default gen_random_uuid();
update horsegpt.job_reports set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists job_reports_row_uuid_uidx on horsegpt.job_reports (row_uuid);
alter table horsegpt.job_reports alter column row_uuid set not null;

alter table horsegpt.known_fact_sources add column if not exists row_uuid uuid;
alter table horsegpt.known_fact_sources alter column row_uuid set default gen_random_uuid();
update horsegpt.known_fact_sources set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists known_fact_sources_row_uuid_uidx on horsegpt.known_fact_sources (row_uuid);
alter table horsegpt.known_fact_sources alter column row_uuid set not null;

alter table horsegpt.learn_creator_plans add column if not exists row_uuid uuid;
alter table horsegpt.learn_creator_plans alter column row_uuid set default gen_random_uuid();
update horsegpt.learn_creator_plans set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists learn_creator_plans_row_uuid_uidx on horsegpt.learn_creator_plans (row_uuid);
alter table horsegpt.learn_creator_plans alter column row_uuid set not null;

alter table horsegpt.learn_prices add column if not exists row_uuid uuid;
alter table horsegpt.learn_prices alter column row_uuid set default gen_random_uuid();
update horsegpt.learn_prices set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists learn_prices_row_uuid_uidx on horsegpt.learn_prices (row_uuid);
alter table horsegpt.learn_prices alter column row_uuid set not null;

alter table horsegpt.learn_progress add column if not exists row_uuid uuid;
alter table horsegpt.learn_progress alter column row_uuid set default gen_random_uuid();
update horsegpt.learn_progress set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists learn_progress_row_uuid_uidx on horsegpt.learn_progress (row_uuid);
alter table horsegpt.learn_progress alter column row_uuid set not null;

alter table horsegpt.listing_saves add column if not exists row_uuid uuid;
alter table horsegpt.listing_saves alter column row_uuid set default gen_random_uuid();
update horsegpt.listing_saves set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists listing_saves_row_uuid_uidx on horsegpt.listing_saves (row_uuid);
alter table horsegpt.listing_saves alter column row_uuid set not null;

alter table horsegpt.meet_choices add column if not exists row_uuid uuid;
alter table horsegpt.meet_choices alter column row_uuid set default gen_random_uuid();
update horsegpt.meet_choices set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists meet_choices_row_uuid_uidx on horsegpt.meet_choices (row_uuid);
alter table horsegpt.meet_choices alter column row_uuid set not null;

alter table horsegpt.meet_profiles add column if not exists row_uuid uuid;
alter table horsegpt.meet_profiles alter column row_uuid set default gen_random_uuid();
update horsegpt.meet_profiles set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists meet_profiles_row_uuid_uidx on horsegpt.meet_profiles (row_uuid);
alter table horsegpt.meet_profiles alter column row_uuid set not null;

alter table horsegpt.member_settings add column if not exists row_uuid uuid;
alter table horsegpt.member_settings alter column row_uuid set default gen_random_uuid();
update horsegpt.member_settings set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists member_settings_row_uuid_uidx on horsegpt.member_settings (row_uuid);
alter table horsegpt.member_settings alter column row_uuid set not null;

alter table horsegpt.mutes add column if not exists row_uuid uuid;
alter table horsegpt.mutes alter column row_uuid set default gen_random_uuid();
update horsegpt.mutes set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists mutes_row_uuid_uidx on horsegpt.mutes (row_uuid);
alter table horsegpt.mutes alter column row_uuid set not null;

alter table horsegpt.news_follows add column if not exists row_uuid uuid;
alter table horsegpt.news_follows alter column row_uuid set default gen_random_uuid();
update horsegpt.news_follows set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists news_follows_row_uuid_uidx on horsegpt.news_follows (row_uuid);
alter table horsegpt.news_follows alter column row_uuid set not null;

alter table horsegpt.notification_prefs add column if not exists row_uuid uuid;
alter table horsegpt.notification_prefs alter column row_uuid set default gen_random_uuid();
update horsegpt.notification_prefs set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists notification_prefs_row_uuid_uidx on horsegpt.notification_prefs (row_uuid);
alter table horsegpt.notification_prefs alter column row_uuid set not null;

alter table horsegpt.org_members add column if not exists row_uuid uuid;
alter table horsegpt.org_members alter column row_uuid set default gen_random_uuid();
update horsegpt.org_members set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists org_members_row_uuid_uidx on horsegpt.org_members (row_uuid);
alter table horsegpt.org_members alter column row_uuid set not null;

alter table horsegpt.ownership_change_lines add column if not exists row_uuid uuid;
alter table horsegpt.ownership_change_lines alter column row_uuid set default gen_random_uuid();
update horsegpt.ownership_change_lines set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists ownership_change_lines_row_uuid_uidx on horsegpt.ownership_change_lines (row_uuid);
alter table horsegpt.ownership_change_lines alter column row_uuid set not null;

alter table horsegpt.plan_grants add column if not exists row_uuid uuid;
alter table horsegpt.plan_grants alter column row_uuid set default gen_random_uuid();
update horsegpt.plan_grants set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists plan_grants_row_uuid_uidx on horsegpt.plan_grants (row_uuid);
alter table horsegpt.plan_grants alter column row_uuid set not null;

alter table horsegpt.post_reactions add column if not exists row_uuid uuid;
alter table horsegpt.post_reactions alter column row_uuid set default gen_random_uuid();
update horsegpt.post_reactions set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists post_reactions_row_uuid_uidx on horsegpt.post_reactions (row_uuid);
alter table horsegpt.post_reactions alter column row_uuid set not null;

alter table horsegpt.post_tags add column if not exists row_uuid uuid;
alter table horsegpt.post_tags alter column row_uuid set default gen_random_uuid();
update horsegpt.post_tags set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists post_tags_row_uuid_uidx on horsegpt.post_tags (row_uuid);
alter table horsegpt.post_tags alter column row_uuid set not null;

alter table horsegpt.provider_horses add column if not exists row_uuid uuid;
alter table horsegpt.provider_horses alter column row_uuid set default gen_random_uuid();
update horsegpt.provider_horses set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists provider_horses_row_uuid_uidx on horsegpt.provider_horses (row_uuid);
alter table horsegpt.provider_horses alter column row_uuid set not null;

alter table horsegpt.racing_partnerships add column if not exists row_uuid uuid;
alter table horsegpt.racing_partnerships alter column row_uuid set default gen_random_uuid();
update horsegpt.racing_partnerships set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists racing_partnerships_row_uuid_uidx on horsegpt.racing_partnerships (row_uuid);
alter table horsegpt.racing_partnerships alter column row_uuid set not null;

alter table horsegpt.record_reputation add column if not exists row_uuid uuid;
alter table horsegpt.record_reputation alter column row_uuid set default gen_random_uuid();
update horsegpt.record_reputation set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists record_reputation_row_uuid_uidx on horsegpt.record_reputation (row_uuid);
alter table horsegpt.record_reputation alter column row_uuid set not null;

alter table horsegpt.record_votes add column if not exists row_uuid uuid;
alter table horsegpt.record_votes alter column row_uuid set default gen_random_uuid();
update horsegpt.record_votes set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists record_votes_row_uuid_uidx on horsegpt.record_votes (row_uuid);
alter table horsegpt.record_votes alter column row_uuid set not null;

alter table horsegpt.setup_answers add column if not exists row_uuid uuid;
alter table horsegpt.setup_answers alter column row_uuid set default gen_random_uuid();
update horsegpt.setup_answers set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists setup_answers_row_uuid_uidx on horsegpt.setup_answers (row_uuid);
alter table horsegpt.setup_answers alter column row_uuid set not null;

alter table horsegpt.setup_progress add column if not exists row_uuid uuid;
alter table horsegpt.setup_progress alter column row_uuid set default gen_random_uuid();
update horsegpt.setup_progress set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists setup_progress_row_uuid_uidx on horsegpt.setup_progress (row_uuid);
alter table horsegpt.setup_progress alter column row_uuid set not null;

alter table horsegpt.stallion_details add column if not exists row_uuid uuid;
alter table horsegpt.stallion_details alter column row_uuid set default gen_random_uuid();
update horsegpt.stallion_details set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists stallion_details_row_uuid_uidx on horsegpt.stallion_details (row_uuid);
alter table horsegpt.stallion_details alter column row_uuid set not null;
