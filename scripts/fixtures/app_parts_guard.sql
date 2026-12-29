-- Made-up database files for scripts/app_parts_guard_test.py, split at each "== name". Never run anywhere.
== download_head
create or replace function horsegpt.my_data_export() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'horses', coalesce((select 1), '[]'),
    'posts', coalesce((select 1), '[]'))
== with_race_picks
  || horsegpt.racing_my_data()
== race_picks_in_a_comment
  -- || horsegpt.racing_my_data() reads horsegpt_lockbox.app_parts
== end
$$;
== racing
create or replace function horsegpt.racing_my_data() returns jsonb language sql stable security definer set search_path = '' as $$
select jsonb_build_object(
    'race_picks', 1,
    'race_points', 2)
$$;
== list
create table if not exists horsegpt_lockbox.app_parts (id uuid primary key);
create or replace function horsegpt.shared_my_data() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'horses', coalesce((select 1), '[]'),
    'posts', coalesce((select 1), '[]'))
$$;
create or replace function horsegpt.shared_horse_lines(p_animal uuid) returns table (place int) language sql stable as $$
  select 0, 'animal_photos', x.id from a x
  union all select 1, 'results', x.id from b x
$$;
insert into horsegpt_lockbox.app_parts (kind, app, fn, place) values
  ('export', 'shared', 'shared_my_data', 0),
  ('export', 'race_picks', 'racing_my_data', 3),
  ('horse_lines', 'shared', 'shared_horse_lines', 0);
== reads_the_list
create or replace function horsegpt.my_data_export() returns jsonb language sql stable as $$ select 1 from horsegpt_lockbox.app_parts $$;
== barn_part
create or replace function horsegpt.barn_my_data() returns jsonb language sql stable security definer set search_path = '' as $$
select jsonb_build_object(
    'barn_jobs', 1)
$$;
insert into horsegpt_lockbox.app_parts (kind, app, fn, place) values ('export', 'barn', 'barn_my_data', 11);
== short_lines
create or replace function horsegpt.horse_merge_lines(p uuid) returns table (place int) language sql stable as $$ select 0, 'results', x.id from b x $$;
== drops
drop function if exists horsegpt.barn_old(), horsegpt.horse_merge_busy(uuid);
== renames
alter function horsegpt.my_data_export() rename to old_export;
== rights_only
alter function horsegpt.my_data_export() owner to postgres;
revoke all on function horsegpt.my_data_export() from public;
== quoted_capitals
CREATE OR REPLACE FUNCTION "horsegpt"."my_data_export"() RETURNS jsonb LANGUAGE sql AS $BODY$ SELECT '{}'::jsonb $BODY$;
