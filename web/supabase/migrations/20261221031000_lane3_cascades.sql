-- Lane 3 cascade RPCs: Coggins, registration papers, brand inspection. Temporal edge close.
-- Undo: supabase/undo/UNDO_20261221031000_lane3_cascades.sql

create table if not exists horsegpt.lane3_cascade_log (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  cascade_kind text not null check (cascade_kind in ('coggins', 'registration', 'brand')),
  animal_id uuid,
  targets text[] not null default '{}',
  status text not null default 'applied' check (status in ('applied', 'failed')),
  created_at timestamptz not null default now()
);
create index if not exists idx_lane3_cascade_log_owner on horsegpt.lane3_cascade_log (owner_id, cascade_kind);
alter table horsegpt.lane3_cascade_log enable row level security;
alter table horsegpt.lane3_cascade_log force row level security;
drop policy if exists lane3_cascade_log_own on horsegpt.lane3_cascade_log;
create policy lane3_cascade_log_own on horsegpt.lane3_cascade_log
  for all to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.lane3_cascade_log from public, anon;
grant select, insert, update, delete on horsegpt.lane3_cascade_log to authenticated;
create unique index if not exists lane3_cascade_log_once
  on horsegpt.lane3_cascade_log (owner_id, cascade_kind, animal_id);

create table if not exists horsegpt.lane3_cascade_events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  animal_id uuid not null,
  cascade_kind text not null check (cascade_kind in ('coggins', 'registration', 'brand')),
  app_key text not null,
  status text not null default 'emitted' check (status in ('emitted', 'failed')),
  created_at timestamptz not null default now(),
  unique (owner_id, cascade_kind, animal_id, app_key)
);
create index if not exists idx_lane3_cascade_events_owner on horsegpt.lane3_cascade_events (owner_id, cascade_kind);
alter table horsegpt.lane3_cascade_events enable row level security;
alter table horsegpt.lane3_cascade_events force row level security;
drop policy if exists lane3_cascade_events_own on horsegpt.lane3_cascade_events;
create policy lane3_cascade_events_own on horsegpt.lane3_cascade_events
  for all to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.lane3_cascade_events from public, anon;
grant select, insert, update, delete on horsegpt.lane3_cascade_events to authenticated;

create or replace function horsegpt.lane3_emit_cascade(p_owner uuid, p_animal uuid, p_kind text, p_apps text[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into horsegpt.lane3_cascade_events (owner_id, animal_id, cascade_kind, app_key)
  select p_owner, p_animal, p_kind, app from unnest(p_apps) as app
  on conflict (owner_id, cascade_kind, animal_id, app_key) do nothing;
end $$;
revoke all on function horsegpt.lane3_emit_cascade(uuid, uuid, text, text[]) from public, anon, authenticated;

create or replace function horsegpt.lane3_close_temporal(p_from uuid, p_relation text)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_n integer; v_uid uuid := (select auth.uid()); v_role text := coalesce(auth.role(), '');
begin
  if v_role <> 'service_role' then
    if v_uid is null then
      raise exception 'Sign in first' using errcode = '42501';
    end if;
    if not exists (
      select 1 from horsegpt.animals a where a.id = p_from and a.owner_id = v_uid
    ) and not exists (
      select 1 from ident.things t where t.thing_uuid = p_from and t.owner_user_id = v_uid
    ) then
      raise exception 'Only the owner can close this edge' using errcode = '42501';
    end if;
  end if;
  if p_relation not in ('owned_by', 'boarded_at', 'leased_by') then
    raise exception 'Relation stays open' using errcode = '22023';
  end if;
  update core.graph_edges e
     set valid_to = now(), is_active = false
   where e.from_uuid = p_from and e.relation_type = p_relation and e.is_active = true and e.valid_to is null
     and core.edge_visible(e.from_uuid, e.to_uuid, e.visibility_scope, e.from_type, e.to_type);
  get diagnostics v_n = row_count;
  return v_n;
end $$;

create or replace function horsegpt.lane3_coggins_cascade(p_animal uuid)
returns text[] language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
  v_targets text[] := array['vetvault','stablebook','showday','showoffice','haulroute','barnboss','stallionrow','tradingpost','daysheet','ranchsky'];
  v_cert uuid := gen_random_uuid();
begin
  if v_uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if not exists (select 1 from horsegpt.animals a where a.id = p_animal and a.owner_id = v_uid) then
    raise exception 'Only the owner can cascade a Coggins' using errcode = '42501';
  end if;
  if exists (
    select 1 from horsegpt.lane3_cascade_log
     where owner_id = v_uid and cascade_kind = 'coggins' and animal_id = p_animal
  ) then
    return v_targets;
  end if;
  insert into horsegpt.vetvault_records (owner_id, animal_id, kind, title, body, status)
  select v_uid, p_animal, 'coggins', 'Coggins cascade', 'EIA papers filed to VetVault', 'active'
   where not exists (
     select 1 from horsegpt.vetvault_records r
      where r.owner_id = v_uid and r.animal_id = p_animal and r.kind = 'coggins' and r.title = 'Coggins cascade'
   );
  insert into ident.things (thing_uuid, entity_type, kind, home_table, home_key, claim_status, owner_user_id)
  values (v_cert, 'health_compliance_cert', 'coggins', 'horsegpt.vetvault_records', v_cert::text, 'claimed', v_uid)
  on conflict (thing_uuid) do nothing;
  insert into core.graph_edges (from_uuid, from_type, relation_type, to_uuid, to_type, provenance_kind, visibility_scope)
  select v_cert, 'health_compliance_cert', 'certifies', p_animal, 'animal', 'given', 'members'
   where not exists (
     select 1 from core.graph_edges e
      where e.relation_type = 'certifies' and e.to_uuid = p_animal and e.is_active and e.valid_to is null
   );
  insert into horsegpt.stablebook_profiles (owner_id, animal_id, registered_name, barn_name, status)
  select v_uid, a.id, a.name, a.barn_name, 'active' from horsegpt.animals a
   where a.id = p_animal
     and not exists (select 1 from horsegpt.stablebook_profiles p where p.owner_id = v_uid and p.animal_id = p_animal);
  insert into horsegpt.daysheet_staff_reminders (owner_id, animal_id, title, channel, status)
  select v_uid, p_animal, 'Coggins filed', 'push', 'queued'
   where not exists (
     select 1 from horsegpt.daysheet_staff_reminders d
      where d.owner_id = v_uid and d.animal_id = p_animal and d.title = 'Coggins filed'
   );
  insert into horsegpt.barnboss_outbox (owner_id, client_key, payload_json, status)
  select v_uid, 'coggins-' || p_animal::text, jsonb_build_object('animal', p_animal, 'kind', 'coggins'), 'queued'
   where not exists (
     select 1 from horsegpt.barnboss_outbox o where o.owner_id = v_uid and o.client_key = 'coggins-' || p_animal::text
   );
  insert into horsegpt.haulroute_trips (owner_id, title, status)
  select v_uid, 'Coggins haul hold ' || p_animal::text, 'planned'
   where not exists (
     select 1 from horsegpt.haulroute_trips t
      where t.owner_id = v_uid and t.title = 'Coggins haul hold ' || p_animal::text
   );
  insert into horsegpt.ranchsky_notes (owner_id, barn_label, note, status)
  select v_uid, 'barn', 'Coggins cascade reached RanchSky', 'active'
   where not exists (
     select 1 from horsegpt.ranchsky_notes n where n.owner_id = v_uid and n.note = 'Coggins cascade reached RanchSky'
   );
  insert into horsegpt.stallionrow_public_pages (owner_id, stallion_id, public_slug, summary, status)
  select v_uid, p_animal, 'coggins-' || p_animal::text, 'Coggins papers on file', 'listed'
   where not exists (
     select 1 from horsegpt.stallionrow_public_pages s where s.public_slug = 'coggins-' || p_animal::text
   );
  perform horsegpt.lane3_emit_cascade(v_uid, p_animal, 'coggins', v_targets);
  insert into horsegpt.lane3_cascade_log (owner_id, cascade_kind, animal_id, targets)
  values (v_uid, 'coggins', p_animal, v_targets)
  on conflict (owner_id, cascade_kind, animal_id) do nothing;
  return v_targets;
end $$;

create or replace function horsegpt.lane3_registration_cascade(p_animal uuid)
returns text[] language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
  v_targets text[] := array['stablebook','papertrail','stallionrow','herdbook','brandbook'];
  v_doc uuid := gen_random_uuid();
begin
  if v_uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if not exists (select 1 from horsegpt.animals a where a.id = p_animal and a.owner_id = v_uid) then
    raise exception 'Only the owner can cascade registration papers' using errcode = '42501';
  end if;
  if exists (
    select 1 from horsegpt.lane3_cascade_log
     where owner_id = v_uid and cascade_kind = 'registration' and animal_id = p_animal
  ) then
    return v_targets;
  end if;
  insert into horsegpt.stablebook_profiles (owner_id, animal_id, registered_name, barn_name, registry_locked, status)
  select v_uid, a.id, a.name, a.barn_name, true, 'active' from horsegpt.animals a
   where a.id = p_animal
     and not exists (select 1 from horsegpt.stablebook_profiles p where p.owner_id = v_uid and p.animal_id = p_animal);
  insert into horsegpt.papertrail_upload_fields (owner_id, animal_id, field_key, page, box, quote, status)
  select v_uid, p_animal, 'registered_name', 1, 'name', a.name, 'mapped'
    from horsegpt.animals a
   where a.id = p_animal
     and not exists (
       select 1 from horsegpt.papertrail_upload_fields f
        where f.owner_id = v_uid and f.animal_id = p_animal and f.field_key = 'registered_name'
     );
  insert into ident.things (thing_uuid, entity_type, kind, home_table, home_key, claim_status, owner_user_id)
  values (v_doc, 'document_artifact', 'registration', 'horsegpt.papertrail_upload_fields', v_doc::text, 'claimed', v_uid)
  on conflict (thing_uuid) do nothing;
  insert into core.graph_edges (from_uuid, from_type, relation_type, to_uuid, to_type, provenance_kind, visibility_scope)
  select v_doc, 'document_artifact', 'documents', p_animal, 'animal', 'given', 'members'
   where not exists (
     select 1 from core.graph_edges e
      where e.relation_type = 'documents' and e.to_uuid = p_animal and e.is_active and e.valid_to is null
   );
  insert into horsegpt.stallionrow_public_pages (owner_id, stallion_id, public_slug, summary, status)
  select v_uid, p_animal, 'reg-' || p_animal::text, a.name, 'listed'
    from horsegpt.animals a
   where a.id = p_animal
     and not exists (select 1 from horsegpt.stallionrow_public_pages s where s.public_slug = 'reg-' || p_animal::text);
  insert into horsegpt.herdbook_animals (owner_id, animal_id, herd_label, status)
  select v_uid, p_animal, a.name, 'active' from horsegpt.animals a
   where a.id = p_animal
     and not exists (select 1 from horsegpt.herdbook_animals h where h.owner_id = v_uid and h.animal_id = p_animal);
  insert into horsegpt.brandbook_marks (owner_id, animal_id, brand_label, status)
  select v_uid, p_animal, coalesce(a.name, 'Mark'), 'recorded'
    from horsegpt.animals a
   where a.id = p_animal
     and not exists (
       select 1 from horsegpt.brandbook_marks b where b.owner_id = v_uid and b.animal_id = p_animal
     );
  update horsegpt.brandbook_marks
     set status = 'recorded'
   where owner_id = v_uid and animal_id = p_animal and status = 'recorded';
  perform horsegpt.lane3_emit_cascade(v_uid, p_animal, 'registration', v_targets);
  insert into horsegpt.lane3_cascade_log (owner_id, cascade_kind, animal_id, targets)
  values (v_uid, 'registration', p_animal, v_targets)
  on conflict (owner_id, cascade_kind, animal_id) do nothing;
  return v_targets;
end $$;

create or replace function horsegpt.lane3_brand_cascade(p_animal uuid)
returns text[] language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
  v_targets text[] := array['haulroute','tradingpost'];
  v_trip uuid;
begin
  if v_uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if not exists (select 1 from horsegpt.animals a where a.id = p_animal and a.owner_id = v_uid) then
    raise exception 'Only the owner can cascade a brand inspection' using errcode = '42501';
  end if;
  if exists (
    select 1 from horsegpt.lane3_cascade_log
     where owner_id = v_uid and cascade_kind = 'brand' and animal_id = p_animal
  ) then
    return v_targets;
  end if;
  update horsegpt.brandbook_marks
     set status = 'inspected', inspected_on = current_date
   where animal_id = p_animal and owner_id = v_uid;
  select t.id into v_trip from horsegpt.haulroute_trips t
   where t.owner_id = v_uid and t.title = 'Brand inspection haul' limit 1;
  if v_trip is null then
    insert into horsegpt.haulroute_trips (owner_id, title, status)
    values (v_uid, 'Brand inspection haul', 'planned')
    returning id into v_trip;
  end if;
  insert into horsegpt.haulroute_roster (owner_id, trip_id, animal_id, feed_notes, pickup_notes, status)
  select v_uid, v_trip, p_animal, 'Brand papers travel with the horse', 'Inspection pickup', 'listed'
   where not exists (
     select 1 from horsegpt.haulroute_roster r where r.trip_id = v_trip and r.animal_id = p_animal
   );
  insert into horsegpt.haul_trip_shares (trip_id, user_id, share_kind, status)
  select v_trip, v_uid, 'roster', 'active'
   where not exists (
     select 1 from horsegpt.haul_trip_shares s where s.trip_id = v_trip and s.user_id = v_uid and s.share_kind = 'roster'
   );
  insert into core.graph_edges (from_uuid, from_type, relation_type, to_uuid, to_type, provenance_kind, visibility_scope)
  select v_trip, 'task_schedule_trip', 'hauled', p_animal, 'animal', 'given', 'members'
   where not exists (
     select 1 from core.graph_edges e
      where e.from_uuid = v_trip and e.relation_type = 'hauled' and e.to_uuid = p_animal and e.is_active
   );
  perform horsegpt.lane3_emit_cascade(v_uid, p_animal, 'brand', v_targets);
  insert into horsegpt.lane3_cascade_log (owner_id, cascade_kind, animal_id, targets)
  values (v_uid, 'brand', p_animal, v_targets)
  on conflict (owner_id, cascade_kind, animal_id) do nothing;
  return v_targets;
end $$;

revoke all on function horsegpt.lane3_close_temporal(uuid, text) from public, anon;
revoke all on function horsegpt.lane3_coggins_cascade(uuid) from public, anon;
revoke all on function horsegpt.lane3_registration_cascade(uuid) from public, anon;
revoke all on function horsegpt.lane3_brand_cascade(uuid) from public, anon;
grant execute on function horsegpt.lane3_close_temporal(uuid, text) to authenticated, service_role;
grant execute on function horsegpt.lane3_coggins_cascade(uuid) to authenticated;
grant execute on function horsegpt.lane3_registration_cascade(uuid) to authenticated;
grant execute on function horsegpt.lane3_brand_cascade(uuid) to authenticated;
