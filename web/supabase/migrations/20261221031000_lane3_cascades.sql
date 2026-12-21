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
  insert into horsegpt.vetvault_records (owner_id, animal_id, kind, title, body, status)
  values (v_uid, p_animal, 'coggins', 'Coggins cascade', 'EIA papers filed to VetVault', 'active');
  insert into ident.things (thing_uuid, entity_type, kind, home_table, home_key, claim_status, owner_user_id)
  values (v_cert, 'health_compliance_cert', 'coggins', 'horsegpt.vetvault_records', v_cert::text, 'claimed', v_uid)
  on conflict (thing_uuid) do nothing;
  insert into core.graph_edges (from_uuid, from_type, relation_type, to_uuid, to_type, provenance_kind, visibility_scope)
  values (v_cert, 'health_compliance_cert', 'certifies', p_animal, 'animal', 'given', 'members');
  insert into horsegpt.daysheet_staff_reminders (owner_id, animal_id, title, channel, status)
  values (v_uid, p_animal, 'Coggins filed', 'push', 'queued');
  insert into horsegpt.barnboss_outbox (owner_id, client_key, payload_json, status)
  values (v_uid, 'coggins-' || p_animal::text, jsonb_build_object('animal', p_animal, 'kind', 'coggins'), 'queued');
  insert into horsegpt.haulroute_trips (owner_id, title, status)
  values (v_uid, 'Coggins haul hold', 'planned');
  insert into horsegpt.ranchsky_notes (owner_id, barn_label, note, status)
  values (v_uid, 'barn', 'Coggins cascade reached RanchSky', 'active');
  insert into horsegpt.lane3_cascade_log (owner_id, cascade_kind, animal_id, targets)
  values (v_uid, 'coggins', p_animal, v_targets);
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
  insert into horsegpt.stablebook_profiles (owner_id, animal_id, registered_name, barn_name, registry_locked, status)
  select v_uid, a.id, a.name, a.barn_name, true, 'active' from horsegpt.animals a where a.id = p_animal;
  insert into horsegpt.papertrail_upload_fields (owner_id, animal_id, field_key, page, box, quote, status)
  values (v_uid, p_animal, 'registered_name', 1, 'name', 'Registration papers', 'mapped');
  insert into ident.things (thing_uuid, entity_type, kind, home_table, home_key, claim_status, owner_user_id)
  values (v_doc, 'document_artifact', 'registration', 'horsegpt.papertrail_upload_fields', v_doc::text, 'claimed', v_uid)
  on conflict (thing_uuid) do nothing;
  insert into core.graph_edges (from_uuid, from_type, relation_type, to_uuid, to_type, provenance_kind, visibility_scope)
  values (v_doc, 'document_artifact', 'documents', p_animal, 'animal', 'given', 'members');
  insert into horsegpt.stallionrow_breedings (owner_id, stallion_id, mare_id, status)
  values (v_uid, p_animal, p_animal, 'bred');
  insert into horsegpt.herdbook_animals (owner_id, animal_id, herd_label, status)
  values (v_uid, p_animal, 'registration herd', 'active');
  insert into horsegpt.brandbook_marks (owner_id, animal_id, brand_label, status)
  values (v_uid, p_animal, 'registration mark', 'recorded');
  insert into horsegpt.lane3_cascade_log (owner_id, cascade_kind, animal_id, targets)
  values (v_uid, 'registration', p_animal, v_targets);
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
  update horsegpt.brandbook_marks
     set status = 'inspected', inspected_on = current_date
   where animal_id = p_animal and owner_id = v_uid;
  insert into horsegpt.haulroute_trips (owner_id, title, status)
  values (v_uid, 'Brand inspection haul', 'planned')
  returning id into v_trip;
  insert into horsegpt.haulroute_roster (owner_id, trip_id, animal_id, feed_notes, pickup_notes, status)
  values (v_uid, v_trip, p_animal, 'Brand papers travel with the horse', 'Inspection pickup', 'listed');
  insert into horsegpt.haul_trip_shares (trip_id, user_id, share_kind, status)
  values (v_trip, v_uid, 'roster', 'active');
  insert into core.graph_edges (from_uuid, from_type, relation_type, to_uuid, to_type, provenance_kind, visibility_scope)
  values (v_trip, 'task_schedule_trip', 'hauled', p_animal, 'animal', 'given', 'members');
  insert into horsegpt.lane3_cascade_log (owner_id, cascade_kind, animal_id, targets)
  values (v_uid, 'brand', p_animal, v_targets);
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
