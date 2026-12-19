-- Dec 19 2026, inspector High finding on PR 26: row_filter must be data, never SQL. quality.py now reads it
-- as JSON (scripts/loaders/pipeline/row_filter.py: allow-listed ops, real columns, named sets) and refuses
-- anything else. This rewrites the one existing rule (Equipe rider_name) to that JSON form and refuses
-- non-JSON values from now on. Undo: UNDO_20261219_pipeline_quality_row_filter_json.sql.
create table if not exists pipeline.bak_20261219_row_filter as
  select source_slug, field, row_filter from pipeline.quality_rules where row_filter is not null;
update pipeline.quality_rules
   set row_filter = '[{"op":"not_match","column":"class_name","value":"standings"},'
                    '{"op":"not_in_set","column":"start_id","set":"equipe_team_starts"}]'
 where source_slug = 'equipe_online' and field = 'rider_name' and row_filter is not null;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'quality_rules_row_filter_json') then
    alter table pipeline.quality_rules add constraint quality_rules_row_filter_json
      check (row_filter is null or jsonb_typeof(row_filter::jsonb) = 'array');
  end if;
end $$;
comment on column pipeline.quality_rules.row_filter is
  'JSON list of allow-listed conditions (see scripts/loaders/pipeline/row_filter.py); null = all rows. Never SQL.';
-- The time limit for one quality count (quality.py reads it; at least 1 second, so it can't switch the limit off).
insert into pipeline.settings (key, value, note)
values ('quality_check_timeout_s', 120, 'seconds one quality-rule count may run before it is recorded as failed')
on conflict (key) do nothing;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'settings_quality_timeout_min') then
    alter table pipeline.settings add constraint settings_quality_timeout_min
      check (key <> 'quality_check_timeout_s' or value >= 1);
  end if;
end $$;
