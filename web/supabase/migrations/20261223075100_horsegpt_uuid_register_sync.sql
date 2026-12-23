-- Every horse, page, event, member and show entry gets its row in the universal UUID register (ident.things), now and
-- on every later change, with owner, home and producer links kept in core.graph_edges. The register keeps the same
-- privacy as the record: private records and minors show only to their owner and admins.
-- Undo: web/supabase/undo/UNDO_20261223075100_horsegpt_uuid_register_sync.sql

alter table ident.things add column if not exists label text;
alter table ident.things add column if not exists visibility text not null default 'public'
  check (visibility in ('public', 'members', 'team', 'private'));

-- Signed-out visitors get a rule of their own: the shared one calls the admin check, which they may not run, so every
-- public look-up of a record or an old address failed for them.
alter policy things_read on ident.things to authenticated
  using (
    horsegpt.is_admin()
    or owner_user_id = (select auth.uid())
    or (not is_minor and visibility in ('public', 'members'))
  );
create policy things_read_public on ident.things
  for select to anon
  using (not is_minor and visibility = 'public' and claim_status = 'claimed');

alter policy slug_history_public_read on core.slug_history to authenticated;
create policy slug_history_read_public on core.slug_history
  for select to anon
  using (exists (select 1 from ident.things t where t.thing_uuid = slug_history.thing_uuid));

create or replace view horsegpt.things
with (security_invoker = true) as
select thing_uuid, entity_type, claim_status, owner_user_id, is_minor, home_table, home_key, created_at, label
  from ident.things;

create or replace function core.set_single_edge(
  p_from uuid, p_from_type text, p_relation text, p_to uuid, p_to_type text, p_scope text
) returns void language plpgsql security definer set search_path = '' as $$
begin
  update core.graph_edges set valid_to = now(), is_active = false
   where from_uuid = p_from and relation_type = p_relation and is_active and valid_to is null
     and to_uuid is distinct from p_to;
  if p_to is null then return; end if;
  update core.graph_edges set visibility_scope = p_scope
   where from_uuid = p_from and relation_type = p_relation and to_uuid = p_to and is_active and valid_to is null;
  if found then return; end if;
  insert into core.graph_edges (from_uuid, from_type, relation_type, to_uuid, to_type, provenance_kind, visibility_scope)
  values (p_from, p_from_type, p_relation, p_to, p_to_type, 'given', p_scope)
  on conflict (from_uuid, relation_type, to_uuid, valid_from)
    do update set is_active = true, valid_to = null, visibility_scope = excluded.visibility_scope;
end $$;

create or replace function core.register_home(p_table text, p_row jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uuid uuid := coalesce(p_row ->> 'id', p_row ->> 'user_id')::uuid;
  v_owner uuid := coalesce(p_row ->> 'owner_id', p_row ->> 'rider_id', p_row ->> 'user_id')::uuid;
  v_page_kind text := p_row ->> 'kind';
  v_type text; v_kind text; v_label text; v_claim text; v_visibility text; v_minor boolean; v_scope text;
begin
  v_label := coalesce(p_row ->> 'name', p_row ->> 'class_label');
  v_visibility := coalesce(p_row ->> 'visibility', 'members');
  v_claim := case coalesce(p_row ->> 'claim_status', 'claimed')
    when 'pending' then 'pending_verification' when 'verified' then 'claimed' else coalesce(p_row ->> 'claim_status', 'claimed') end;
  v_minor := coalesce((p_row ->> 'is_minor')::boolean, false);
  case p_table
    when 'animals' then v_type := 'animal'; v_kind := coalesce(p_row ->> 'species', 'horse');
    when 'profiles' then
      v_kind := v_page_kind;
      if p_row ->> 'audience' = 'public' and v_visibility = 'members' and horsegpt.public_owner_ok(v_owner) then
        v_visibility := 'public';
      end if;
      v_type := case when v_page_kind = 'event' then 'event_show'
                     when v_page_kind in ('rider', 'trainer', 'fan', 'person') then 'person' else 'organization' end;
    when 'events' then
      v_type := 'event_show'; v_kind := 'event';
      v_claim := case when v_owner is null then 'unclaimed' else 'claimed' end;
      v_visibility := case when p_row ->> 'status' = 'draft' then 'private'
                           when (p_row ->> 'show_public')::boolean then 'public' else 'members' end;
    when 'accounts' then
      v_type := 'person'; v_kind := 'member'; v_label := null; v_minor := horsegpt.is_minor_account(v_uuid);
      v_visibility := case when p_row ->> 'status' = 'active' then 'members' else 'private' end;
    when 'lane2_entries' then v_type := 'entry_run_result'; v_kind := 'entry'; v_visibility := 'private';
    else raise exception 'No register rule for %', p_table;
  end case;
  if p_row ->> 'hidden_at' is not null then v_visibility := 'private'; end if;
  insert into ident.things as t
    (thing_uuid, entity_type, kind, home_table, home_key, claim_status, owner_user_id, is_minor, label, visibility)
  values (v_uuid, v_type, v_kind, 'horsegpt.' || p_table, v_uuid::text, v_claim, v_owner, v_minor, v_label, v_visibility)
  on conflict (thing_uuid) do update set
    entity_type = excluded.entity_type, kind = excluded.kind, home_table = excluded.home_table,
    owner_user_id = excluded.owner_user_id, is_minor = excluded.is_minor,
    label = excluded.label, visibility = excluded.visibility,
    claim_status = case when t.claim_status = 'disputed' and excluded.claim_status = 'claimed'
                         and t.owner_user_id is not distinct from excluded.owner_user_id
                        then 'disputed' else excluded.claim_status end;
  if p_table = 'accounts' then return; end if;
  v_scope := case v_visibility when 'private' then 'owner_only' when 'team' then 'team' else 'members' end;
  perform core.set_single_edge(v_uuid, v_type, 'owned_by', v_owner, 'person', v_scope);
  if p_table = 'animals' then
    perform core.set_single_edge(v_uuid, v_type, 'boarded_at', (p_row ->> 'lives_at_profile_id')::uuid, 'organization', v_scope);
  elsif p_table = 'events' then
    perform core.set_single_edge(v_uuid, v_type, 'produced_by', (p_row ->> 'producer_profile_id')::uuid, 'organization', v_scope);
  end if;
end $$;

-- A register problem never blocks the member's own save: it lands in the admin's error queue instead.
create or replace function core.register_home_trigger()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_row jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end; v_uuid uuid;
begin
  v_uuid := (v_row ->> tg_argv[0])::uuid;
  if tg_op = 'DELETE' then
    delete from core.field_values where entity_uuid = v_uuid;
    delete from ident.source_ids where thing_uuid = v_uuid;
    delete from core.graph_edges where from_uuid = v_uuid or to_uuid = v_uuid;
    delete from ident.things where thing_uuid = v_uuid;
  else
    perform core.register_home(tg_table_name, v_row);
  end if;
  return null;
exception when others then
  insert into core.event_dlq (dedupe_key, payload, error)
  values ('register-' || tg_table_name || '-' || v_uuid || '-' || txid_current(),
          jsonb_build_object('table', tg_table_name, 'uuid', v_uuid, 'op', tg_op), sqlerrm)
  on conflict (dedupe_key) do nothing;
  return null;
end $$;

revoke all on function core.set_single_edge(uuid, text, text, uuid, text, text) from public, anon, authenticated;
revoke all on function core.register_home(text, jsonb) from public, anon, authenticated;
revoke all on function core.register_home_trigger() from public, anon, authenticated;

create trigger animals_register
  after insert or delete or update of name, owner_id, claim_status, visibility, hidden_at, species, lives_at_profile_id on horsegpt.animals
  for each row execute function core.register_home_trigger('id');
create trigger profiles_register
  after insert or delete or update of name, owner_id, claim_status, visibility, audience, hidden_at, kind, is_minor on horsegpt.profiles
  for each row execute function core.register_home_trigger('id');
create trigger events_register
  after insert or delete or update of name, owner_id, status, show_public, hidden_at, producer_profile_id on horsegpt.events
  for each row execute function core.register_home_trigger('id');
create trigger accounts_register
  after insert or delete or update of status, adult_on on horsegpt.accounts
  for each row execute function core.register_home_trigger('user_id');
create trigger lane2_entries_register
  after insert or delete or update of rider_id, class_label on horsegpt.lane2_entries
  for each row execute function core.register_home_trigger('id');

select core.register_home('accounts', to_jsonb(r)) from horsegpt.accounts r;
select core.register_home('profiles', to_jsonb(r)) from horsegpt.profiles r;
select core.register_home('events', to_jsonb(r)) from horsegpt.events r;
select core.register_home('animals', to_jsonb(r)) from horsegpt.animals r;
select core.register_home('lane2_entries', to_jsonb(r)) from horsegpt.lane2_entries r;

create or replace function horsegpt.graph_health_check()
returns table (
  tables_missing_uuid integer, orphan_edges integer, id_number_unsynced integer, stale_tables integer, drift integer
) language plpgsql volatile security definer set search_path = '' as $$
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
  select (select count(*) from horsegpt.animals a where not exists (select 1 from ident.things t where t.thing_uuid = a.id))
       + (select count(*) from horsegpt.profiles p where not exists (select 1 from ident.things t where t.thing_uuid = p.id))
       + (select count(*) from horsegpt.events e where not exists (select 1 from ident.things t where t.thing_uuid = e.id))
       + (select count(*) from horsegpt.accounts c where not exists (select 1 from ident.things t where t.thing_uuid = c.user_id))
    into v_stale;
  select count(*) into v_missing
    from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
   where n.nspname in ('horsegpt', 'horsegpt_lockbox', 'core', 'ident') and c.relkind in ('r', 'p')
     and not exists (
       select 1 from pg_catalog.pg_attribute a
         join pg_catalog.pg_index i on i.indrelid = c.oid and i.indisunique and a.attnum = any (i.indkey)
        where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
          and a.atttypid = 'pg_catalog.uuid'::pg_catalog.regtype
     );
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
      jsonb_build_object('tables_missing_uuid', v_missing, 'records_not_registered', v_stale, 'orphan_edges', v_orphan, 'id_number_unsynced', v_unsynced),
      'graph health drift',
      'open'
    )
    on conflict (dedupe_key) do nothing;
  end if;
  return query select v_missing, v_orphan, v_unsynced, v_stale, (v_missing + v_orphan + v_unsynced + v_stale);
end $$;
