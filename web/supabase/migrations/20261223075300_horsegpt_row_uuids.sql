-- Every row gets its own UUID: adds row_uuid to the 37 small tables whose key is a word or a number.
-- The existing keys keep working, no table is rewritten, and new rows get their UUID by default.
-- Undo: web/supabase/undo/UNDO_20261223075300_horsegpt_row_uuids.sql

create or replace function horsegpt.stamp_updated_by()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- Giving a row its UUID is not an edit: keep who changed it last, and when.
  if tg_op = 'UPDATE' and to_jsonb(new) ->> 'row_uuid' is distinct from to_jsonb(old) ->> 'row_uuid' then return new; end if;
  new.updated_at := now();
  new.updated_by := (select auth.uid());
  return new;
end $$;

alter table horsegpt.research_log add column if not exists row_uuid uuid;
alter table horsegpt.research_log alter column row_uuid set default gen_random_uuid();
update horsegpt.research_log set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists research_log_row_uuid_uidx on horsegpt.research_log (row_uuid);
alter table horsegpt.research_log alter column row_uuid set not null;

alter table horsegpt.ai_usage add column if not exists row_uuid uuid;
alter table horsegpt.ai_usage alter column row_uuid set default gen_random_uuid();
update horsegpt.ai_usage set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists ai_usage_row_uuid_uidx on horsegpt.ai_usage (row_uuid);
alter table horsegpt.ai_usage alter column row_uuid set not null;

alter table horsegpt.plan_features add column if not exists row_uuid uuid;
alter table horsegpt.plan_features alter column row_uuid set default gen_random_uuid();
update horsegpt.plan_features set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists plan_features_row_uuid_uidx on horsegpt.plan_features (row_uuid);
alter table horsegpt.plan_features alter column row_uuid set not null;

alter table horsegpt.answer_test_questions add column if not exists row_uuid uuid;
alter table horsegpt.answer_test_questions alter column row_uuid set default gen_random_uuid();
update horsegpt.answer_test_questions set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists answer_test_questions_row_uuid_uidx on horsegpt.answer_test_questions (row_uuid);
alter table horsegpt.answer_test_questions alter column row_uuid set not null;

alter table horsegpt.feature_flags add column if not exists row_uuid uuid;
alter table horsegpt.feature_flags alter column row_uuid set default gen_random_uuid();
update horsegpt.feature_flags set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists feature_flags_row_uuid_uidx on horsegpt.feature_flags (row_uuid);
alter table horsegpt.feature_flags alter column row_uuid set not null;

alter table horsegpt.system_settings add column if not exists row_uuid uuid;
alter table horsegpt.system_settings alter column row_uuid set default gen_random_uuid();
update horsegpt.system_settings set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists system_settings_row_uuid_uidx on horsegpt.system_settings (row_uuid);
alter table horsegpt.system_settings alter column row_uuid set not null;

alter table horsegpt.care_record_kinds add column if not exists row_uuid uuid;
alter table horsegpt.care_record_kinds alter column row_uuid set default gen_random_uuid();
update horsegpt.care_record_kinds set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists care_record_kinds_row_uuid_uidx on horsegpt.care_record_kinds (row_uuid);
alter table horsegpt.care_record_kinds alter column row_uuid set not null;

alter table horsegpt.features add column if not exists row_uuid uuid;
alter table horsegpt.features alter column row_uuid set default gen_random_uuid();
update horsegpt.features set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists features_row_uuid_uidx on horsegpt.features (row_uuid);
alter table horsegpt.features alter column row_uuid set not null;

alter table horsegpt_lockbox.rate_hits add column if not exists row_uuid uuid;
alter table horsegpt_lockbox.rate_hits alter column row_uuid set default gen_random_uuid();
update horsegpt_lockbox.rate_hits set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists rate_hits_row_uuid_uidx on horsegpt_lockbox.rate_hits (row_uuid);
alter table horsegpt_lockbox.rate_hits alter column row_uuid set not null;

alter table horsegpt.feature_switches add column if not exists row_uuid uuid;
alter table horsegpt.feature_switches alter column row_uuid set default gen_random_uuid();
update horsegpt.feature_switches set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists feature_switches_row_uuid_uidx on horsegpt.feature_switches (row_uuid);
alter table horsegpt.feature_switches alter column row_uuid set not null;

alter table horsegpt.wiki_dirty add column if not exists row_uuid uuid;
alter table horsegpt.wiki_dirty alter column row_uuid set default gen_random_uuid();
update horsegpt.wiki_dirty set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists wiki_dirty_row_uuid_uidx on horsegpt.wiki_dirty (row_uuid);
alter table horsegpt.wiki_dirty alter column row_uuid set not null;

alter table horsegpt_lockbox.question_log add column if not exists row_uuid uuid;
alter table horsegpt_lockbox.question_log alter column row_uuid set default gen_random_uuid();
update horsegpt_lockbox.question_log set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists question_log_row_uuid_uidx on horsegpt_lockbox.question_log (row_uuid);
alter table horsegpt_lockbox.question_log alter column row_uuid set not null;

alter table horsegpt.plans add column if not exists row_uuid uuid;
alter table horsegpt.plans alter column row_uuid set default gen_random_uuid();
update horsegpt.plans set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists plans_row_uuid_uidx on horsegpt.plans (row_uuid);
alter table horsegpt.plans alter column row_uuid set not null;

alter table horsegpt.prompts add column if not exists row_uuid uuid;
alter table horsegpt.prompts alter column row_uuid set default gen_random_uuid();
update horsegpt.prompts set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists prompts_row_uuid_uidx on horsegpt.prompts (row_uuid);
alter table horsegpt.prompts alter column row_uuid set not null;

alter table horsegpt.record_types add column if not exists row_uuid uuid;
alter table horsegpt.record_types alter column row_uuid set default gen_random_uuid();
update horsegpt.record_types set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists record_types_row_uuid_uidx on horsegpt.record_types (row_uuid);
alter table horsegpt.record_types alter column row_uuid set not null;

alter table horsegpt.refresh_rules add column if not exists row_uuid uuid;
alter table horsegpt.refresh_rules alter column row_uuid set default gen_random_uuid();
update horsegpt.refresh_rules set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists refresh_rules_row_uuid_uidx on horsegpt.refresh_rules (row_uuid);
alter table horsegpt.refresh_rules alter column row_uuid set not null;

alter table horsegpt.setup_lists add column if not exists row_uuid uuid;
alter table horsegpt.setup_lists alter column row_uuid set default gen_random_uuid();
update horsegpt.setup_lists set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists setup_lists_row_uuid_uidx on horsegpt.setup_lists (row_uuid);
alter table horsegpt.setup_lists alter column row_uuid set not null;

alter table horsegpt.setup_questions add column if not exists row_uuid uuid;
alter table horsegpt.setup_questions alter column row_uuid set default gen_random_uuid();
update horsegpt.setup_questions set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists setup_questions_row_uuid_uidx on horsegpt.setup_questions (row_uuid);
alter table horsegpt.setup_questions alter column row_uuid set not null;

alter table horsegpt.trust_levels add column if not exists row_uuid uuid;
alter table horsegpt.trust_levels alter column row_uuid set default gen_random_uuid();
update horsegpt.trust_levels set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists trust_levels_row_uuid_uidx on horsegpt.trust_levels (row_uuid);
alter table horsegpt.trust_levels alter column row_uuid set not null;

alter table horsegpt.upload_log add column if not exists row_uuid uuid;
alter table horsegpt.upload_log alter column row_uuid set default gen_random_uuid();
update horsegpt.upload_log set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists upload_log_row_uuid_uidx on horsegpt.upload_log (row_uuid);
alter table horsegpt.upload_log alter column row_uuid set not null;

alter table horsegpt.visibility_defaults add column if not exists row_uuid uuid;
alter table horsegpt.visibility_defaults alter column row_uuid set default gen_random_uuid();
update horsegpt.visibility_defaults set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists visibility_defaults_row_uuid_uidx on horsegpt.visibility_defaults (row_uuid);
alter table horsegpt.visibility_defaults alter column row_uuid set not null;

alter table horsegpt.wiki_merge_log add column if not exists row_uuid uuid;
alter table horsegpt.wiki_merge_log alter column row_uuid set default gen_random_uuid();
update horsegpt.wiki_merge_log set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists wiki_merge_log_row_uuid_uidx on horsegpt.wiki_merge_log (row_uuid);
alter table horsegpt.wiki_merge_log alter column row_uuid set not null;

alter table horsegpt.wiki_stats_cache add column if not exists row_uuid uuid;
alter table horsegpt.wiki_stats_cache alter column row_uuid set default gen_random_uuid();
update horsegpt.wiki_stats_cache set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists wiki_stats_cache_row_uuid_uidx on horsegpt.wiki_stats_cache (row_uuid);
alter table horsegpt.wiki_stats_cache alter column row_uuid set not null;

alter table horsegpt.wiki_stats_delta add column if not exists row_uuid uuid;
alter table horsegpt.wiki_stats_delta alter column row_uuid set default gen_random_uuid();
update horsegpt.wiki_stats_delta set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists wiki_stats_delta_row_uuid_uidx on horsegpt.wiki_stats_delta (row_uuid);
alter table horsegpt.wiki_stats_delta alter column row_uuid set not null;

alter table horsegpt_lockbox.guardian_views add column if not exists row_uuid uuid;
alter table horsegpt_lockbox.guardian_views alter column row_uuid set default gen_random_uuid();
update horsegpt_lockbox.guardian_views set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists guardian_views_row_uuid_uidx on horsegpt_lockbox.guardian_views (row_uuid);
alter table horsegpt_lockbox.guardian_views alter column row_uuid set not null;

alter table horsegpt.ai_helpers add column if not exists row_uuid uuid;
alter table horsegpt.ai_helpers alter column row_uuid set default gen_random_uuid();
update horsegpt.ai_helpers set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists ai_helpers_row_uuid_uidx on horsegpt.ai_helpers (row_uuid);
alter table horsegpt.ai_helpers alter column row_uuid set not null;

alter table horsegpt_lockbox.stripe_events add column if not exists row_uuid uuid;
alter table horsegpt_lockbox.stripe_events alter column row_uuid set default gen_random_uuid();
update horsegpt_lockbox.stripe_events set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists stripe_events_row_uuid_uidx on horsegpt_lockbox.stripe_events (row_uuid);
alter table horsegpt_lockbox.stripe_events alter column row_uuid set not null;

alter table horsegpt.ai_jobs add column if not exists row_uuid uuid;
alter table horsegpt.ai_jobs alter column row_uuid set default gen_random_uuid();
update horsegpt.ai_jobs set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists ai_jobs_row_uuid_uidx on horsegpt.ai_jobs (row_uuid);
alter table horsegpt.ai_jobs alter column row_uuid set not null;

alter table horsegpt.ai_presets add column if not exists row_uuid uuid;
alter table horsegpt.ai_presets alter column row_uuid set default gen_random_uuid();
update horsegpt.ai_presets set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists ai_presets_row_uuid_uidx on horsegpt.ai_presets (row_uuid);
alter table horsegpt.ai_presets alter column row_uuid set not null;

alter table horsegpt.area_helpers add column if not exists row_uuid uuid;
alter table horsegpt.area_helpers alter column row_uuid set default gen_random_uuid();
update horsegpt.area_helpers set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists area_helpers_row_uuid_uidx on horsegpt.area_helpers (row_uuid);
alter table horsegpt.area_helpers alter column row_uuid set not null;

alter table horsegpt.handles add column if not exists row_uuid uuid;
alter table horsegpt.handles alter column row_uuid set default gen_random_uuid();
update horsegpt.handles set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists handles_row_uuid_uidx on horsegpt.handles (row_uuid);
alter table horsegpt.handles alter column row_uuid set not null;

alter table horsegpt.helper_questions add column if not exists row_uuid uuid;
alter table horsegpt.helper_questions alter column row_uuid set default gen_random_uuid();
update horsegpt.helper_questions set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists helper_questions_row_uuid_uidx on horsegpt.helper_questions (row_uuid);
alter table horsegpt.helper_questions alter column row_uuid set not null;

alter table horsegpt.horse_revisions add column if not exists row_uuid uuid;
alter table horsegpt.horse_revisions alter column row_uuid set default gen_random_uuid();
update horsegpt.horse_revisions set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists horse_revisions_row_uuid_uidx on horsegpt.horse_revisions (row_uuid);
alter table horsegpt.horse_revisions alter column row_uuid set not null;

alter table horsegpt.management_areas add column if not exists row_uuid uuid;
alter table horsegpt.management_areas alter column row_uuid set default gen_random_uuid();
update horsegpt.management_areas set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists management_areas_row_uuid_uidx on horsegpt.management_areas (row_uuid);
alter table horsegpt.management_areas alter column row_uuid set not null;

alter table horsegpt.page_revisions add column if not exists row_uuid uuid;
alter table horsegpt.page_revisions alter column row_uuid set default gen_random_uuid();
update horsegpt.page_revisions set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists page_revisions_row_uuid_uidx on horsegpt.page_revisions (row_uuid);
alter table horsegpt.page_revisions alter column row_uuid set not null;

alter table horsegpt.phone_countries add column if not exists row_uuid uuid;
alter table horsegpt.phone_countries alter column row_uuid set default gen_random_uuid();
update horsegpt.phone_countries set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists phone_countries_row_uuid_uidx on horsegpt.phone_countries (row_uuid);
alter table horsegpt.phone_countries alter column row_uuid set not null;

alter table horsegpt.plan_limits add column if not exists row_uuid uuid;
alter table horsegpt.plan_limits alter column row_uuid set default gen_random_uuid();
update horsegpt.plan_limits set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists plan_limits_row_uuid_uidx on horsegpt.plan_limits (row_uuid);
alter table horsegpt.plan_limits alter column row_uuid set not null;
