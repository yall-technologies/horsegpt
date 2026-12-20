-- Undo for migrations/20261220090000_horsegpt_security_load_hardening.sql
-- Restores the three rewritten helpers and drops the indexes this change added.
-- Grant tightening (PUBLIC/anon revoke, search_path) stays: putting PUBLIC execute back would reopen the hole.

create or replace function horsegpt.calendar_stamp() returns bigint
language sql stable security definer set search_path = '' as $$
  select case when is_called then last_value else 0 end from horsegpt.calendar_change_seq;
$$;
revoke all on function horsegpt.calendar_stamp() from public, anon;
grant execute on function horsegpt.calendar_stamp() to authenticated, service_role;

create or replace function horsegpt.data_stamp() returns bigint
language sql stable security definer set search_path = '' as $$
  select case when is_called then last_value else 0 end from horsegpt.data_change_seq;
$$;
revoke all on function horsegpt.data_stamp() from public, anon;
grant execute on function horsegpt.data_stamp() to authenticated, service_role;

create or replace function horsegpt.sport_result_counts()
returns table(discipline_id text, reviewed bigint, waiting bigint)
language sql stable security definer set search_path = '' as $$
  select u.discipline_id,
         count(*) filter (where u.status = 'approved'),
         count(*) filter (where u.status in ('pending', 'disputed'))
  from horsegpt.sport_result_uploads u
  group by u.discipline_id;
$$;
revoke all on function horsegpt.sport_result_counts() from public, anon;
grant execute on function horsegpt.sport_result_counts() to authenticated;

drop index if exists horsegpt.care_records_animal_kind_on_idx;
drop index if exists horsegpt.care_records_kind_on_idx;

do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'horsegpt_read' and table_name = 'businesses') then
    execute 'drop index if exists horsegpt_read.businesses_group_idx';
    execute 'drop index if exists horsegpt_read.businesses_closed_idx';
    execute 'drop index if exists horsegpt_read.businesses_city_trgm_idx';
  end if;
end $$;
