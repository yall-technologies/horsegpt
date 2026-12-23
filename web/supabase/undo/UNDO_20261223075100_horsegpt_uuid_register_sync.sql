-- Undo for 20261223075100_horsegpt_uuid_register_sync.sql: stops the sync, removes what it added, restores the rules.
drop trigger if exists animals_register on horsegpt.animals;
drop trigger if exists profiles_register on horsegpt.profiles;
drop trigger if exists events_register on horsegpt.events;
drop trigger if exists accounts_register on horsegpt.accounts;
drop trigger if exists lane2_entries_register on horsegpt.lane2_entries;
delete from core.graph_edges e using ident.things t
 where e.from_uuid = t.thing_uuid and t.home_key = t.thing_uuid::text and e.provenance_kind = 'given'
   and e.relation_type in ('owned_by', 'boarded_at', 'produced_by')
   and t.home_table in ('horsegpt.animals', 'horsegpt.profiles', 'horsegpt.events', 'horsegpt.lane2_entries');
delete from ident.things where home_key = thing_uuid::text
   and home_table in ('horsegpt.animals', 'horsegpt.profiles', 'horsegpt.events', 'horsegpt.accounts', 'horsegpt.lane2_entries');
drop function if exists core.register_home_trigger();
drop function if exists core.register_home(text, jsonb);
drop function if exists core.set_single_edge(uuid, text, text, uuid, text, text);

create or replace function horsegpt.graph_health_check()
returns table (
  tables_missing_uuid integer, orphan_edges integer, id_number_unsynced integer, stale_tables integer, drift integer
) language plpgsql stable security definer set search_path = '' as $$
declare
  v_missing integer := 0;
  v_orphan integer := 0;
  v_unsynced integer := 0;
  v_stale integer := 0;
  v_alert integer;
begin
  if not horsegpt.is_admin() and (select auth.uid()) is not null then
    raise exception 'Only an admin can do that' using errcode = '42501';
  end if;
  select count(*) into v_orphan
    from core.graph_edges e
   where not exists (select 1 from ident.things t where t.thing_uuid = e.from_uuid)
      or not exists (select 1 from ident.things t where t.thing_uuid = e.to_uuid);
  select count(*) into v_unsynced
    from core.field_values v
    join core.field_definitions d on d.id = v.field_id
   where d.field_type = 'id_number'
     and nullif(btrim(v.value_text), '') is not null
     and not exists (
       select 1 from ident.source_ids s
        where s.thing_uuid = v.entity_uuid and s.source_key = btrim(v.value_text)
     );
  v_alert := horsegpt.setting_int('graph_health_alert_drift', 1);
  if (v_missing + v_orphan + v_unsynced + v_stale) >= v_alert then
    insert into core.event_dlq (dedupe_key, payload, error, status)
    values (
      'graph-health-' || to_char(now(), 'YYYYMMDD'),
      jsonb_build_object('orphan_edges', v_orphan, 'id_number_unsynced', v_unsynced),
      'graph health drift',
      'open'
    )
    on conflict (dedupe_key) do nothing;
  end if;
  return query select v_missing, v_orphan, v_unsynced, v_stale, (v_missing + v_orphan + v_unsynced + v_stale);
end $$;

drop policy if exists things_read_public on ident.things;
drop policy if exists slug_history_read_public on core.slug_history;
alter policy slug_history_public_read on core.slug_history to anon, authenticated;
alter policy things_read on ident.things to anon, authenticated
  using (
    horsegpt.is_admin()
    or (select auth.uid()) is not null
    or claim_status = 'claimed'
  );
drop view if exists horsegpt.things;
create view horsegpt.things
with (security_invoker = true) as
select thing_uuid, entity_type, claim_status, owner_user_id, is_minor, home_table, home_key, created_at
  from ident.things;
revoke all on horsegpt.things from public, anon, authenticated;
grant select on horsegpt.things to anon, authenticated;
alter table ident.things drop column if exists visibility;
alter table ident.things drop column if exists label;
