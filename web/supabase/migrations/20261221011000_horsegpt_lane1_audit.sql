-- Lane 1 audit fixes for databases that already recorded earlier Lane 1 versions.
-- Undo: supabase/undo/UNDO_20261221011000_horsegpt_lane1_audit.sql

alter table horsegpt.corral_posts add column if not exists visibility text not null default 'members';
drop policy if exists corral_posts_read on horsegpt.corral_posts;
create policy corral_posts_read on horsegpt.corral_posts
  for select to anon, authenticated
  using (
    horsegpt.is_admin()
    or author_id = (select auth.uid())
    or visibility = 'public'
    or (visibility = 'members' and (select auth.uid()) is not null)
  );
create or replace function horsegpt.corral_feed(p_limit integer)
returns setof horsegpt.corral_posts
language sql stable security definer set search_path = '' as $$
  select p.* from horsegpt.corral_posts p
   where p.visibility = 'public'
      or p.author_id = (select auth.uid())
      or (p.visibility = 'members' and (select auth.uid()) is not null)
   order by p.created_at desc
   limit least(coalesce(p_limit, horsegpt.setting_int('feed_page_size', 20)), horsegpt.setting_int('feed_page_size', 20));
$$;

create or replace function horsegpt.lane1_horse_score(p_animal uuid)
returns integer language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_first text; v_last text; v_auto integer;
  v_name text; v_barn text; v_sire text;
begin
  if v_uid is null then return 0; end if;
  v_auto := horsegpt.setting_int('match_auto_link_min', 95);
  select a.first_name, a.last_name into v_first, v_last from horsegpt.accounts a where a.user_id = v_uid;
  select a.name, a.barn_name, a.sire into v_name, v_barn, v_sire from horsegpt.animals a where a.id = p_animal;
  if exists (select 1 from horsegpt.lane1_name_memory m where m.member_id = v_uid and m.animal_id = p_animal) then
    return v_auto;
  end if;
  if v_last is not null and lower(coalesce(v_barn, '')) like '%' || lower(v_last) || '%' then return 88; end if;
  if v_last is not null and lower(coalesce(v_name, '')) like '%' || lower(v_last) || '%' then return 80; end if;
  if v_first is not null and lower(coalesce(v_sire, '')) like '%' || lower(v_first) || '%' then return 70; end if;
  return 0;
end $$;

create or replace function horsegpt.lane1_token_matches(p_token text, p_entity uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from horsegpt.smart_links s
     where p_token is not null and length(btrim(p_token)) > 0
       and s.token_hash = encode(sha256(convert_to(btrim(p_token), 'UTF8')), 'hex')
       and s.expires_at > now()
       and (
         s.target_entity_uuid = p_entity
         or exists (
           select 1 from ident.things t
            where t.thing_uuid = s.target_entity_uuid
              and t.home_table = 'horsegpt.animals' and t.home_key = p_entity::text
         )
       )
  );
$$;

drop function if exists horsegpt.lane1_claim_horse(uuid, text);
create or replace function horsegpt.lane1_claim_horse(p_animal uuid, p_barn_name text, p_token text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_sex text; v_status text; v_owner uuid; v_auto integer; v_score integer;
  v_token_ok boolean;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_animal is null then raise exception 'Horse is required' using errcode = '22023'; end if;
  v_auto := horsegpt.setting_int('match_auto_link_min', 95);
  select a.sex, coalesce(a.claim_status, 'unclaimed'), a.owner_id into v_sex, v_status, v_owner
    from horsegpt.animals a where a.id = p_animal;
  if v_status is null then raise exception 'Horse not found' using errcode = '22023'; end if;
  v_score := horsegpt.lane1_horse_score(p_animal);
  v_token_ok := horsegpt.lane1_token_matches(p_token, p_animal);
  if v_status = 'claimed' and v_owner is distinct from v_uid then
    insert into horsegpt.lane1_admin_claim_queue (member_id, animal_id, reason, score)
    values (v_uid, p_animal, 'contested', v_score);
    return 'queued_contested';
  end if;
  if v_status not in ('unclaimed', 'pending_verification') and v_owner is distinct from v_uid then
    insert into horsegpt.lane1_admin_claim_queue (member_id, animal_id, reason, score)
    values (v_uid, p_animal, 'contested', v_score);
    return 'queued_contested';
  end if;
  if v_sex = 'stallion' then
    insert into horsegpt.lane1_admin_claim_queue (member_id, animal_id, reason, score)
    values (v_uid, p_animal, 'stallion', v_score);
    update horsegpt.animals set claim_status = 'pending_verification' where id = p_animal and claim_status = 'unclaimed';
    return 'queued_stallion';
  end if;
  if exists (
    select 1 from horsegpt.lane1_admin_claim_queue q
     where q.animal_id = p_animal and q.status = 'open' and q.member_id <> v_uid
  ) or v_status = 'disputed' then
    insert into horsegpt.lane1_admin_claim_queue (member_id, animal_id, reason, score)
    values (v_uid, p_animal, 'contested', v_score);
    update horsegpt.animals set claim_status = 'disputed' where id = p_animal and claim_status <> 'claimed';
    return 'queued_contested';
  end if;
  if not v_token_ok and v_score < v_auto then
    insert into horsegpt.lane1_admin_claim_queue (member_id, animal_id, reason, score)
    values (v_uid, p_animal, 'probabilistic', v_score);
    update horsegpt.animals set claim_status = 'pending_verification' where id = p_animal and claim_status = 'unclaimed';
    return 'queued_review';
  end if;
  update horsegpt.animals set owner_id = v_uid, claim_status = 'claimed'
   where id = p_animal and coalesce(claim_status, 'unclaimed') in ('unclaimed', 'pending_verification');
  if not found then
    insert into horsegpt.lane1_admin_claim_queue (member_id, animal_id, reason, score)
    values (v_uid, p_animal, 'contested', v_score);
    return 'queued_contested';
  end if;
  update ident.things set claim_status = 'claimed', owner_user_id = v_uid
   where home_table = 'horsegpt.animals' and home_key = p_animal::text;
  if nullif(btrim(coalesce(p_barn_name, '')), '') is not null then
    insert into horsegpt.lane1_name_memory (member_id, barn_name, animal_id)
    values (v_uid, lower(btrim(p_barn_name)), p_animal)
    on conflict (member_id, barn_name) do nothing;
  end if;
  perform horsegpt.graph_upsert_temporal_edge(
    p_animal, 'animal', 'owned_by', v_uid, 'person', 'verified', 'members', 1.0
  );
  return 'claimed';
end $$;

revoke all on function horsegpt.lane1_matched_horses() from public, anon;
revoke all on function horsegpt.lane1_horse_score(uuid) from public, anon, authenticated;
revoke all on function horsegpt.lane1_token_matches(text, uuid) from public, anon, authenticated;
revoke all on function horsegpt.lane1_claim_horse(uuid, text, text) from public, anon;
grant execute on function horsegpt.lane1_matched_horses() to authenticated;
grant execute on function horsegpt.lane1_claim_horse(uuid, text, text) to authenticated;

create or replace function horsegpt.lane1_emit(p_event text, p_dedupe text, p_payload jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_uid uuid := (select auth.uid()); v_actor text;
begin
  if p_event not in ('member.profile_claimed', 'followed', 'posted', 'messaged') then
    raise exception 'Event kind is not allowed' using errcode = '22023';
  end if;
  v_actor := coalesce(p_payload->>'member_id', p_payload->>'actor_id');
  if v_uid is not null and v_actor is distinct from v_uid::text then
    raise exception 'Actor must match the signed-in member' using errcode = '42501';
  end if;
  insert into horsegpt.lane1_outbox (dedupe_key, event_name, payload)
  values (p_dedupe, p_event, coalesce(p_payload, '{}'::jsonb))
  on conflict (dedupe_key) do nothing
  returning id into v_id;
  return v_id;
end $$;

drop function if exists horsegpt.lane1_claim_bridge(uuid, uuid, text, text);
create or replace function horsegpt.lane1_claim_bridge(
  p_entity uuid, p_inviter uuid, p_intent text, p_campaign text, p_token text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid()); v_id uuid; v_resolved uuid;
  v_status text; v_owner uuid; v_token_ok boolean;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  v_resolved := horsegpt.graph_resolve_uuid(p_entity);
  select t.claim_status, t.owner_user_id into v_status, v_owner from ident.things t where t.thing_uuid = v_resolved;
  v_token_ok := horsegpt.lane1_token_matches(p_token, v_resolved) or horsegpt.lane1_token_matches(p_token, p_entity);
  if v_status = 'claimed' and v_owner is distinct from v_uid then
    raise exception 'This profile is already claimed' using errcode = '42501';
  end if;
  if not v_token_ok then
    if exists (
      select 1 from ident.things t
       where t.thing_uuid = v_resolved and t.home_table = 'horsegpt.animals'
         and horsegpt.lane1_horse_score(t.home_key::uuid) >= horsegpt.setting_int('match_auto_link_min', 95)
    ) then
      null;
    else
      raise exception 'A signed claim link or a verified match is required' using errcode = '42501';
    end if;
  end if;
  if coalesce(v_status, 'unclaimed') not in ('unclaimed', 'pending_verification') then
    raise exception 'This profile is not open to claim' using errcode = '42501';
  end if;
  if exists (
    select 1 from ident.things t
    join horsegpt.animals a on a.id::text = t.home_key
     where t.thing_uuid = v_resolved and t.home_table = 'horsegpt.animals' and a.sex = 'stallion'
  ) then
    raise exception 'Stallion claims go to the admin review queue' using errcode = '42501';
  end if;
  v_id := horsegpt.promote_ident_to_yalls_id(
    v_uid, v_resolved, p_inviter, null, null, null, null, p_intent, p_campaign
  );
  update ident.things
     set claim_status = 'claimed', owner_user_id = v_uid
   where thing_uuid = v_resolved and coalesce(claim_status, 'unclaimed') in ('unclaimed', 'pending_verification');
  perform horsegpt.lane1_emit(
    'member.profile_claimed',
    'claim-' || v_uid::text || '-' || v_resolved::text,
    jsonb_build_object('member_id', v_uid, 'entity_uuid', v_resolved, 'intent', p_intent)
  );
  return v_id;
end $$;

create or replace function horsegpt.lane1_resolve_profile(p_uuid uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select horsegpt.graph_resolve_uuid(p_uuid);
$$;

revoke all on function horsegpt.lane1_outbox_seq() from public, anon, authenticated;
revoke all on function horsegpt.lane1_emit(text, text, jsonb) from public, anon, authenticated;
revoke all on function horsegpt.lane1_claim_bridge(uuid, uuid, text, text, text) from public, anon;
revoke all on function horsegpt.lane1_resolve_profile(uuid) from public;
grant execute on function horsegpt.lane1_emit(text, text, jsonb) to service_role;
grant execute on function horsegpt.lane1_claim_bridge(uuid, uuid, text, text, text) to authenticated;
grant execute on function horsegpt.lane1_resolve_profile(uuid) to anon, authenticated;
