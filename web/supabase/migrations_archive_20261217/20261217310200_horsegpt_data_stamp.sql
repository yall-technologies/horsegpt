-- Speed (Dec 16 load test): care_records (Today, 14% of DB time) and my_horses (12%) are asked on most pages and
-- run row security on every row. data_stamp() is a number that changes whenever a horse, tie, breeding, barn horse,
-- care record, expense, share, barn member or block changes anywhere, so the app can keep a member's answer while nothing changed (max 60 s).
-- UNDO: drop trigger <t>_data_bump on horsegpt.<t> for each table below;
--       drop function horsegpt.data_stamp(), horsegpt._data_bump(); drop sequence horsegpt.data_change_seq;
create sequence if not exists horsegpt.data_change_seq;
revoke all on sequence horsegpt.data_change_seq from public, anon, authenticated;

create or replace function horsegpt._data_bump()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  perform nextval('horsegpt.data_change_seq');
  return null;
end $function$;
revoke all on function horsegpt._data_bump() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['care_records', 'expenses', 'animals', 'animal_ties', 'breedings', 'barn_horses', 'barn_members', 'horse_shares', 'blocks'] loop
    if to_regclass('horsegpt.' || t) is not null then
      execute format('drop trigger if exists %I on horsegpt.%I', t || '_data_bump', t);
      execute format('create trigger %I after insert or update or delete on horsegpt.%I for each statement execute function horsegpt._data_bump()', t || '_data_bump', t);
    end if;
  end loop;
end $$;

create or replace function horsegpt.data_stamp()
returns bigint
language sql
stable security definer
set search_path to ''
as $function$
  select case when is_called then last_value else 0 end from horsegpt.data_change_seq;
$function$;
revoke all on function horsegpt.data_stamp() from public, anon;
grant execute on function horsegpt.data_stamp() to authenticated, service_role;
