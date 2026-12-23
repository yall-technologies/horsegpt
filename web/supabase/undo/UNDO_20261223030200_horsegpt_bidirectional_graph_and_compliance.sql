-- Undo for 20261223030200_horsegpt_bidirectional_graph_and_compliance.sql

-- 1. Put back the three functions this change replaced, exactly as they were before it.
--    This runs first: the new lane1_broadcast_open calls lane1_broadcast_open_in_tz, dropped below.
--    create or replace keeps the existing grants.

-- From 20261221011200_horsegpt_lane1_security_fix.sql
create or replace function horsegpt.lane1_follow_entity(
  p_target uuid, p_kind text, p_owner uuid, p_subscribe boolean
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_id uuid; v_limit integer; v_count integer;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  v_limit := horsegpt.setting_int('follow_daily_limit', 200);
  select count(*) into v_count from horsegpt.crm_follows f
   where f.follower_id = v_uid and f.created_at >= now() - interval '1 day';
  if v_count >= v_limit then raise exception 'Follow limit reached' using errcode = '54000'; end if;
  insert into horsegpt.crm_follows (follower_id, target_uuid, target_kind, owner_crm_id, follow_state)
  values (
    v_uid, horsegpt.graph_resolve_uuid(p_target), p_kind, p_owner,
    case when p_subscribe then 'follow_and_subscribe' else 'follow_only' end
  )
  on conflict (follower_id, target_uuid) do update
    set follow_state = excluded.follow_state
  returning id into v_id;
  return v_id;
end $$;

-- From 20261221011100_horsegpt_lane1_gate1.sql
create or replace function horsegpt.crm_audience_contact(p_subscription uuid)
returns table(email text, phone text)
language plpgsql stable security definer set search_path = '' as $$
declare v_user uuid; v_business uuid;
begin
  select s.user_id, s.business_id into v_user, v_business
    from horsegpt.crm_subscriptions s where s.id = p_subscription;
  if v_user is null then return; end if;
  if not horsegpt.lane1_crm_contact_allowed(v_user, v_business) then
    return query select null::text, null::text;
    return;
  end if;
  if not (horsegpt.is_admin() or exists (
    select 1 from horsegpt.business_team_roles r
     where r.user_id = (select auth.uid()) and r.business_id = v_business and r.status = 'active'
  )) then
    raise exception 'Only a business team member can read CRM contact' using errcode = '42501';
  end if;
  return query select u.email::text, u.phone::text from auth.users u where u.id = v_user;
end $$;

create or replace function horsegpt.lane1_broadcast_open(p_business uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare v_hour integer; v_start integer; v_end integer; v_cap integer; v_sent integer;
begin
  v_hour := extract(hour from now())::integer;
  v_start := 21;
  v_end := 8;
  v_cap := horsegpt.setting_int('follow_daily_limit', 200);
  if v_start > v_end then
    if v_hour >= v_start or v_hour < v_end then return false; end if;
  elsif v_hour >= v_start and v_hour < v_end then
    return false;
  end if;
  select count(*) into v_sent from horsegpt.crm_broadcasts b
   where b.business_id = p_business and b.created_at >= now() - interval '1 day';
  return v_sent < v_cap;
end $$;

-- 2. Remove what this change added.
drop function if exists horsegpt.lane1_broadcast_open_in_tz(uuid, text);
drop function if exists horsegpt.corral_create_post_as_page(text, text, text, uuid, uuid, text, uuid[]);
drop function if exists horsegpt.graph_traverse_bidirectional(uuid, integer, text[]);
drop function if exists horsegpt.graph_inverse_relation(text);

drop index if exists horsegpt.idx_corral_posts_tagged_entities;
drop index if exists horsegpt.idx_corral_posts_posted_as;

alter table horsegpt.corral_posts drop column if exists tagged_entity_uuids;
alter table horsegpt.corral_posts drop column if exists posted_as_kind;
alter table horsegpt.corral_posts drop column if exists posted_as_thing_uuid;
