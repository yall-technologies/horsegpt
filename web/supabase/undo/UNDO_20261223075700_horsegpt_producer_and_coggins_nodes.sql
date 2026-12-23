-- Undo for 20261223075700_horsegpt_producer_and_coggins_nodes.sql: puts the earlier functions back.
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

create or replace function horsegpt.graph_upsert_temporal_edge(
  p_from uuid, p_from_type text, p_relation text, p_to uuid, p_to_type text,
  p_provenance text, p_visibility text, p_confidence numeric
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_uid uuid := (select auth.uid()); v_admin boolean := horsegpt.is_admin(); v_provenance text;
begin
  if v_uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if not core.can_edit_thing(p_from) then
    raise exception 'Only the owner or an admin can link this record' using errcode = '42501';
  end if;
  if not v_admin and p_relation = 'owned_by' and p_to is distinct from v_uid then
    raise exception 'Use an ownership transfer to change the owner' using errcode = '42501';
  end if;
  v_provenance := coalesce(p_provenance, 'given');
  if not v_admin and v_provenance = 'verified' and p_relation <> 'owned_by' then v_provenance := 'given'; end if;
  select e.edge_uuid into v_id from core.graph_edges e
   where e.from_uuid = p_from and e.relation_type = p_relation and e.to_uuid = p_to
     and e.is_active and e.valid_to is null
   order by e.created_at desc limit 1;
  if v_id is not null then
    update core.graph_edges
       set provenance_kind = v_provenance, visibility_scope = coalesce(p_visibility, visibility_scope),
           confidence_score = coalesce(p_confidence, confidence_score)
     where edge_uuid = v_id;
    return v_id;
  end if;
  if p_relation in ('owned_by', 'trained_by', 'boarded_at', 'leased_by', 'ridden_by') then
    update core.graph_edges
       set valid_to = now(), is_active = false
     where from_uuid = p_from and relation_type = p_relation and is_active and valid_to is null;
  end if;
  insert into core.graph_edges (
    from_uuid, from_type, relation_type, to_uuid, to_type, provenance_kind, visibility_scope, confidence_score
  ) values (
    p_from, p_from_type, p_relation, p_to, p_to_type, v_provenance, coalesce(p_visibility, 'public'), coalesce(p_confidence, 1.0)
  )
  on conflict (from_uuid, relation_type, to_uuid, valid_from) do update set is_active = true, valid_to = null
  returning edge_uuid into v_id;
  return v_id;
end $$;

create or replace function horsegpt.graph_inverse_relation(p_relation text)
returns text language sql immutable set search_path = '' as $$
  select case p_relation
    when 'owned_by' then 'owns'
    when 'sired_by' then 'sire_of'
    when 'boarded_at' then 'boards'
    when 'trained_by' then 'trains'
    when 'competed_at' then 'competitor_at'
    when 'treated_by' then 'treats'
    when 'sponsored_by' then 'sponsors'
    when 'follows' then 'followed_by'
    else 'inverse_' || coalesce(p_relation, 'link')
  end;
$$;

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

drop function if exists core.producer_changed_trigger();
drop function if exists core.producer_of(uuid, uuid);
