-- PR 061: Bidirectional social graph traversal, Post-as-Page, tagged entity wall fan-out,
-- and 4 P0 Minor / TCPA 10DLC compliance fixes. Additive only.
-- Undo: web/supabase/undo/UNDO_20261223030200_horsegpt_bidirectional_graph_and_compliance.sql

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

-- 1. Bidirectional graph traversal RPC (walks BOTH outgoing from_uuid AND incoming to_uuid edges)
create or replace function horsegpt.graph_traverse_bidirectional(
  p_root_uuid uuid, p_max_depth integer default 2, p_edge_types text[] default null
) returns table (
  edge_uuid uuid, from_uuid uuid, to_uuid uuid, connected_uuid uuid,
  direction text, relation_type text, inverse_relation text, hop integer
) language plpgsql stable security definer set search_path = '' as $$
declare
  v_root uuid := horsegpt.graph_resolve_uuid(p_root_uuid);
  v_depth integer := least(greatest(coalesce(p_max_depth, 2), 1), horsegpt.setting_int('graph_max_hops', 6));
  v_limit integer := horsegpt.setting_int('graph_page_size', 20) * 5;
begin
  return query
  with recursive walk as (
    select
      e.edge_uuid, e.from_uuid, e.to_uuid,
      case when e.from_uuid = v_root then e.to_uuid else e.from_uuid end as connected_uuid,
      case when e.from_uuid = v_root then 'outgoing'::text else 'incoming'::text end as direction,
      e.relation_type,
      case when e.from_uuid = v_root then e.relation_type else horsegpt.graph_inverse_relation(e.relation_type) end as inverse_relation,
      1 as hop,
      array[v_root, case when e.from_uuid = v_root then e.to_uuid else e.from_uuid end] as path
    from core.graph_edges e
    where (e.from_uuid = v_root or e.to_uuid = v_root)
      and e.is_active = true and (e.valid_to is null or e.valid_to > now())
      and (p_edge_types is null or e.relation_type = any (p_edge_types))
      and core.edge_visible(e.from_uuid, e.to_uuid, e.visibility_scope, e.from_type, e.to_type)
    union all
    select
      e.edge_uuid, e.from_uuid, e.to_uuid,
      case when e.from_uuid = w.connected_uuid then e.to_uuid else e.from_uuid end as connected_uuid,
      case when e.from_uuid = w.connected_uuid then 'outgoing'::text else 'incoming'::text end as direction,
      e.relation_type,
      case when e.from_uuid = w.connected_uuid then e.relation_type else horsegpt.graph_inverse_relation(e.relation_type) end as inverse_relation,
      w.hop + 1 as hop,
      w.path || (case when e.from_uuid = w.connected_uuid then e.to_uuid else e.from_uuid end) as path
    from walk w
    join core.graph_edges e
      on (e.from_uuid = w.connected_uuid or e.to_uuid = w.connected_uuid)
     and e.is_active = true and (e.valid_to is null or e.valid_to > now())
    where w.hop < v_depth
      and (p_edge_types is null or e.relation_type = any (p_edge_types))
      and core.edge_visible(e.from_uuid, e.to_uuid, e.visibility_scope, e.from_type, e.to_type)
      and not ((case when e.from_uuid = w.connected_uuid then e.to_uuid else e.from_uuid end) = any (w.path))
  )
  select w.edge_uuid, w.from_uuid, w.to_uuid, w.connected_uuid, w.direction, w.relation_type, w.inverse_relation, w.hop
    from walk w
   order by w.hop asc, w.edge_uuid asc
   limit v_limit;
end $$;

-- 2. Post-as-Page & Tagged Entity Wall Fan-Out columns + indexes on horsegpt.corral_posts
alter table horsegpt.corral_posts add column if not exists posted_as_thing_uuid uuid;
alter table horsegpt.corral_posts add column if not exists posted_as_kind text;
alter table horsegpt.corral_posts add column if not exists tagged_entity_uuids uuid[] not null default '{}'::uuid[];

create index if not exists idx_corral_posts_posted_as
  on horsegpt.corral_posts (posted_as_thing_uuid, created_at desc) where posted_as_thing_uuid is not null;
create index if not exists idx_corral_posts_tagged_entities
  on horsegpt.corral_posts using gin (tagged_entity_uuids);

create or replace function horsegpt.corral_create_post_as_page(
  p_body text, p_media_kind text default 'none', p_media_path text default null, p_group uuid default null,
  p_posted_as_thing_uuid uuid default null, p_posted_as_kind text default null,
  p_tagged_entity_uuids uuid[] default '{}'::uuid[]
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid; v_uid uuid := (select auth.uid()); v_page uuid; v_tag uuid; v_allowed boolean := false;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_posted_as_thing_uuid is not null then
    v_page := horsegpt.graph_resolve_uuid(p_posted_as_thing_uuid);
    select (
      horsegpt.is_admin()
      or exists (select 1 from ident.things t where t.thing_uuid = v_page and t.owner_user_id = v_uid)
      or exists (select 1 from horsegpt.business_team_roles r
                  where r.user_id = v_uid and r.business_id = v_page and r.status = 'active')
    ) into v_allowed;
    if not v_allowed then raise exception 'Not authorized to post as this page' using errcode = '42501'; end if;
  end if;
  insert into horsegpt.corral_posts (
    author_id, group_id, body, media_kind, media_path, posted_as_thing_uuid, posted_as_kind, tagged_entity_uuids
  ) values (
    v_uid, p_group, btrim(p_body), coalesce(p_media_kind, 'none'), p_media_path,
    v_page, nullif(btrim(coalesce(p_posted_as_kind, '')), ''), coalesce(p_tagged_entity_uuids, '{}'::uuid[])
  ) returning id into v_id;
  insert into ident.things (entity_type, kind, home_table, home_key, claim_status, owner_user_id)
  values ('post_media_content', 'post', 'horsegpt.corral_posts', v_id::text, 'claimed', v_uid)
  on conflict (home_table, home_key) do nothing;
  if p_tagged_entity_uuids is not null then
    foreach v_tag in array p_tagged_entity_uuids loop
      if v_tag is not null then
        insert into core.graph_edges (
          from_uuid, from_type, relation_type, to_uuid, to_type, provenance_kind, visibility_scope, confidence_score
        ) values (
          v_id, 'post_media_content', 'tagged_in', horsegpt.graph_resolve_uuid(v_tag), 'entity', 'given', 'public', 1.0
        ) on conflict (from_uuid, relation_type, to_uuid, valid_from) do nothing;
      end if;
    end loop;
  end if;
  return v_id;
end $$;

-- 3. P0 Compliance Fixes (1-3): minor guard, crm_who_has_me audit record, core.graph_edges follows edge
create or replace function horsegpt.lane1_follow_entity(
  p_target uuid, p_kind text, p_owner uuid, p_subscribe boolean
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid()); v_id uuid; v_limit integer; v_count integer;
  v_resolved_target uuid; v_is_minor boolean := false; v_effective_subscribe boolean;
  v_business uuid; v_follower_thing uuid;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  v_limit := horsegpt.setting_int('follow_daily_limit', 200);
  select count(*) into v_count from horsegpt.crm_follows f
   where f.follower_id = v_uid and f.created_at >= now() - interval '1 day';
  if v_count >= v_limit then raise exception 'Follow limit reached' using errcode = '54000'; end if;

  v_resolved_target := horsegpt.graph_resolve_uuid(p_target);
  select coalesce(bool_or(t.is_minor), false) into v_is_minor from ident.things t
   where (t.owner_user_id = v_uid and t.entity_type = 'person') or t.thing_uuid = v_uid;
  v_effective_subscribe := coalesce(p_subscribe, false) and (not v_is_minor);

  insert into horsegpt.crm_follows (follower_id, target_uuid, target_kind, owner_crm_id, follow_state)
  values (
    v_uid, v_resolved_target, p_kind, p_owner,
    case when v_effective_subscribe then 'follow_and_subscribe' else 'follow_only' end
  )
  on conflict (follower_id, target_uuid) do update
    set follow_state = excluded.follow_state,
        owner_crm_id = coalesce(excluded.owner_crm_id, horsegpt.crm_follows.owner_crm_id)
  returning id into v_id;

  v_business := coalesce(p_owner, v_resolved_target);
  insert into horsegpt.crm_who_has_me (member_id, business_id, opted_out)
  values (v_uid, v_business, not v_effective_subscribe)
  on conflict (member_id, business_id) do update set opted_out = excluded.opted_out;

  select t.thing_uuid into v_follower_thing from ident.things t
   where t.owner_user_id = v_uid and t.entity_type = 'person' order by t.created_at asc limit 1;
  v_follower_thing := coalesce(v_follower_thing, v_uid);

  insert into core.graph_edges (
    from_uuid, from_type, relation_type, to_uuid, to_type, provenance_kind, visibility_scope, confidence_score
  ) values (
    v_follower_thing, 'person', 'follows', v_resolved_target, coalesce(p_kind, 'person'), 'given', 'public', 1.0
  ) on conflict (from_uuid, relation_type, to_uuid, valid_from) do nothing;
  return v_id;
end $$;

create or replace function horsegpt.crm_audience_contact(p_subscription uuid)
returns table(email text, phone text)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid; v_business uuid; v_is_minor boolean := false; v_opted_out boolean := false;
begin
  select s.user_id, s.business_id into v_user, v_business
    from horsegpt.crm_subscriptions s where s.id = p_subscription;
  if v_user is null then return; end if;
  select coalesce(bool_or(t.is_minor), false) into v_is_minor from ident.things t
   where (t.owner_user_id = v_user and t.entity_type = 'person') or t.thing_uuid = v_user;
  if v_is_minor then return query select null::text, null::text; return; end if;
  select coalesce(w.opted_out, false) into v_opted_out from horsegpt.crm_who_has_me w
   where w.member_id = v_user and w.business_id = v_business;
  if v_opted_out or not horsegpt.lane1_crm_contact_allowed(v_user, v_business) then
    return query select null::text, null::text; return;
  end if;
  if not (horsegpt.is_admin() or exists (
    select 1 from horsegpt.business_team_roles r
     where r.user_id = (select auth.uid()) and r.business_id = v_business and r.status = 'active'
  )) then raise exception 'Only a business team member can read CRM contact' using errcode = '42501'; end if;
  return query select u.email::text, u.phone::text from auth.users u where u.id = v_user;
end $$;

-- 4. P0 Compliance Fix 4: DB-driven quiet hours evaluated in recipient's local timezone
create or replace function horsegpt.lane1_broadcast_open_in_tz(p_business uuid, p_recipient_tz text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz text := coalesce(nullif(btrim(p_recipient_tz), ''), 'America/Denver');
  v_hour integer; v_start integer; v_end integer; v_cap integer; v_sent integer;
begin
  begin
    v_hour := extract(hour from (now() at time zone v_tz))::integer;
  exception when invalid_parameter_value then
    v_hour := extract(hour from (now() at time zone 'America/Denver'))::integer;
  end;
  v_start := horsegpt.setting_int('sms_quiet_start_hour', 21);
  v_end := horsegpt.setting_int('sms_quiet_end_hour', 8);
  v_cap := horsegpt.setting_int('crm_broadcast_daily_cap', horsegpt.setting_int('follow_daily_limit', 200));
  if v_start > v_end then
    if v_hour >= v_start or v_hour < v_end then return false; end if;
  elsif v_hour >= v_start and v_hour < v_end then
    return false;
  end if;
  select count(*) into v_sent from horsegpt.crm_broadcasts b
   where b.business_id = p_business and b.created_at >= now() - interval '1 day';
  return v_sent < v_cap;
end $$;

create or replace function horsegpt.lane1_broadcast_open(p_business uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare v_tz text := 'America/Denver';
begin
  select coalesce(nullif(btrim(s.value #>> '{}'), ''), 'America/Denver') into v_tz
    from horsegpt.system_settings s where s.key = 'default_sms_timezone' limit 1;
  return horsegpt.lane1_broadcast_open_in_tz(p_business, coalesce(v_tz, 'America/Denver'));
end $$;

revoke all on function horsegpt.graph_inverse_relation(text) from public;
grant execute on function horsegpt.graph_inverse_relation(text) to anon, authenticated;
revoke all on function horsegpt.graph_traverse_bidirectional(uuid, integer, text[]) from public;
grant execute on function horsegpt.graph_traverse_bidirectional(uuid, integer, text[]) to anon, authenticated;
revoke all on function horsegpt.corral_create_post_as_page(text, text, text, uuid, uuid, text, uuid[]) from public, anon;
grant execute on function horsegpt.corral_create_post_as_page(text, text, text, uuid, uuid, text, uuid[]) to authenticated;
revoke all on function horsegpt.lane1_broadcast_open_in_tz(uuid, text) from public, anon;
grant execute on function horsegpt.lane1_broadcast_open_in_tz(uuid, text) to authenticated;
