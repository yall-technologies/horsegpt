-- Undo for 20261223075300_horsegpt_row_uuids.sql.
alter table horsegpt.plan_limits drop column if exists row_uuid;
alter table horsegpt.phone_countries drop column if exists row_uuid;
alter table horsegpt.page_revisions drop column if exists row_uuid;
alter table horsegpt.management_areas drop column if exists row_uuid;
alter table horsegpt.horse_revisions drop column if exists row_uuid;
alter table horsegpt.helper_questions drop column if exists row_uuid;
alter table horsegpt.handles drop column if exists row_uuid;
alter table horsegpt.area_helpers drop column if exists row_uuid;
alter table horsegpt.ai_presets drop column if exists row_uuid;
alter table horsegpt.ai_jobs drop column if exists row_uuid;
alter table horsegpt_lockbox.stripe_events drop column if exists row_uuid;
alter table horsegpt.ai_helpers drop column if exists row_uuid;
alter table horsegpt_lockbox.guardian_views drop column if exists row_uuid;
alter table horsegpt.wiki_stats_delta drop column if exists row_uuid;
alter table horsegpt.wiki_stats_cache drop column if exists row_uuid;
alter table horsegpt.wiki_merge_log drop column if exists row_uuid;
alter table horsegpt.visibility_defaults drop column if exists row_uuid;
alter table horsegpt.upload_log drop column if exists row_uuid;
alter table horsegpt.trust_levels drop column if exists row_uuid;
alter table horsegpt.setup_questions drop column if exists row_uuid;
alter table horsegpt.setup_lists drop column if exists row_uuid;
alter table horsegpt.refresh_rules drop column if exists row_uuid;
alter table horsegpt.record_types drop column if exists row_uuid;
alter table horsegpt.prompts drop column if exists row_uuid;
alter table horsegpt.plans drop column if exists row_uuid;
alter table horsegpt_lockbox.question_log drop column if exists row_uuid;
alter table horsegpt.wiki_dirty drop column if exists row_uuid;
alter table horsegpt.feature_switches drop column if exists row_uuid;
alter table horsegpt_lockbox.rate_hits drop column if exists row_uuid;
alter table horsegpt.features drop column if exists row_uuid;
alter table horsegpt.care_record_kinds drop column if exists row_uuid;
alter table horsegpt.system_settings drop column if exists row_uuid;
alter table horsegpt.feature_flags drop column if exists row_uuid;
alter table horsegpt.answer_test_questions drop column if exists row_uuid;
alter table horsegpt.plan_features drop column if exists row_uuid;
alter table horsegpt.ai_usage drop column if exists row_uuid;
alter table horsegpt.research_log drop column if exists row_uuid;

create or replace function horsegpt.stamp_updated_by()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  new.updated_by := (select auth.uid());
  return new;
end $$;
