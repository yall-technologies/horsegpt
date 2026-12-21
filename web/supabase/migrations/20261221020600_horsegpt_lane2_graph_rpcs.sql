-- Lane 2 graph consumers: Coggins readiness, gate QR, Equi-Stat cascade, temporal edges. Additive.
-- Undo: supabase/undo/UNDO_20261221020600_horsegpt_lane2_graph_rpcs.sql

create or replace function horsegpt.lane2_rule_int(p_key text)
returns integer language sql stable security definer set search_path = '' as $$
  select r.rule_int from horsegpt.lane2_rules r
   where r.rule_key = p_key and r.status = 'active' and (select auth.uid()) is not null;
$$;

create or replace function horsegpt.lane2_coggins_ready(p_horse uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then return false; end if;
  return exists (
    select 1 from core.graph_edges e
     where e.to_uuid = p_horse
       and e.from_type = 'health_compliance_cert'
       and e.relation_type = 'certifies'
       and e.is_active
       and (e.valid_to is null or e.valid_to > now())
       and core.edge_visible(e.from_uuid, e.to_uuid, e.visibility_scope, e.from_type, e.to_type)
  );
end $$;

create or replace function horsegpt.lane2_active_edge(p_horse uuid, p_relation text)
returns uuid language sql stable security definer set search_path = '' as $$
  select e.to_uuid from core.graph_edges e
   where e.from_uuid = p_horse
     and e.relation_type = p_relation
     and e.is_active
     and e.valid_to is null
     and (select auth.uid()) is not null
     and core.edge_visible(e.from_uuid, e.to_uuid, e.visibility_scope, e.from_type, e.to_type)
   order by e.valid_from desc
   limit 1;
$$;

create table if not exists horsegpt.lane2_claim_invites (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null,
  kind text not null check (kind in ('show', 'producer', 'pro')),
  target_id uuid not null,
  issued_at timestamptz not null default now()
);
create index if not exists idx_lane2_claim_invites_actor on horsegpt.lane2_claim_invites (actor_id, issued_at);
alter table horsegpt.lane2_claim_invites enable row level security;
alter table horsegpt.lane2_claim_invites force row level security;
drop policy if exists lane2_claim_invites_own on horsegpt.lane2_claim_invites;
create policy lane2_claim_invites_own on horsegpt.lane2_claim_invites
  for select to authenticated using (actor_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_claim_invites_insert on horsegpt.lane2_claim_invites;
create policy lane2_claim_invites_insert on horsegpt.lane2_claim_invites
  for insert to authenticated with check (actor_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.lane2_claim_invites from public, anon, authenticated;
grant select, insert on horsegpt.lane2_claim_invites to authenticated;

create or replace function horsegpt.lane2_claim_invite(p_kind text, p_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_token text;
  v_owner uuid;
  v_status text;
  v_uid uuid := (select auth.uid());
  v_used integer;
  v_max integer;
begin
  if v_uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if p_kind = 'show' then
    select s.claim_token, s.owner_id, s.claim_status into v_token, v_owner, v_status
      from horsegpt.lane2_shows s where s.id = p_id;
  elsif p_kind = 'producer' then
    select p.claim_token, p.owner_id, p.claim_status into v_token, v_owner, v_status
      from horsegpt.lane2_unclaimed_producers p where p.id = p_id;
  elsif p_kind = 'pro' then
    select c.claim_token, c.pro_id, c.claim_status into v_token, v_owner, v_status
      from horsegpt.lane2_pro_clients c where c.id = p_id;
  else
    return null;
  end if;
  if v_status is distinct from 'unclaimed' or v_token is null then
    return null;
  end if;
  if v_owner is distinct from v_uid and not horsegpt.is_admin() then
    v_max := coalesce(horsegpt.lane2_rule_int('claim_invite_hour_max'), 5);
    select count(*) into v_used from horsegpt.lane2_claim_invites i
     where i.actor_id = v_uid and i.issued_at > now() - interval '1 hour';
    if v_used >= v_max then
      return null;
    end if;
  end if;
  insert into horsegpt.lane2_claim_invites (actor_id, kind, target_id)
  values (v_uid, p_kind, p_id);
  return v_token;
end $$;

create or replace function horsegpt.lane2_equistat_cascade(
  p_member uuid, p_horse uuid, p_show_title text, p_producer_label text,
  p_result_on date, p_place integer, p_money_cents integer, p_round text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_show uuid;
  v_event uuid;
  v_prod uuid;
  v_upload uuid;
  v_token text;
  v_source text;
begin
  if (select auth.uid()) is null or (select auth.uid()) <> p_member then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  v_source := p_show_title || '|' || p_result_on::text || '|' || p_producer_label;
  select s.id, s.event_uuid, s.producer_uuid into v_show, v_event, v_prod
    from horsegpt.lane2_shows s where s.source_key = v_source;
  if v_show is null then
    v_event := gen_random_uuid();
    v_prod := gen_random_uuid();
    v_token := replace(gen_random_uuid()::text, '-', '');
    insert into ident.things (thing_uuid, entity_type, kind, home_table, home_key, claim_status)
    values (v_event, 'event_show', 'event', 'horsegpt.lane2_shows', v_event::text, 'unclaimed');
    insert into ident.things (thing_uuid, entity_type, kind, home_table, home_key, claim_status)
    values (v_prod, 'organization', 'producer', 'horsegpt.lane2_unclaimed_producers', v_prod::text, 'unclaimed');
    insert into horsegpt.lane2_shows (event_uuid, producer_uuid, title, starts_on, claim_status, claim_token, source_key, owner_id)
    values (v_event, v_prod, p_show_title, p_result_on, 'unclaimed', v_token, v_source, p_member)
    returning id into v_show;
    insert into horsegpt.lane2_unclaimed_producers (producer_uuid, show_id, label, claim_token, owner_id)
    values (v_prod, v_show, p_producer_label, v_token, p_member);
  end if;
  select u.id into v_upload from horsegpt.lane2_member_uploads u
   where u.member_id = p_member and u.horse_uuid = p_horse and u.show_id = v_show and u.source_kind = 'equi_stat'
   limit 1;
  if v_upload is null then
    insert into horsegpt.lane2_member_uploads (member_id, source_kind, horse_uuid, show_id, payload_json, status)
    values (p_member, 'equi_stat', p_horse, v_show, jsonb_build_object('place', p_place, 'money_cents', p_money_cents), 'cascaded')
    returning id into v_upload;
    insert into horsegpt.match_candidates (left_kind, left_id, right_kind, right_id, score, status)
    values ('event', v_event, 'upload', v_upload, horsegpt.setting_int('match_auto_link_min', 95), 'pending');
    insert into horsegpt.lane2_result_verify (horse_uuid, member_id, trust_layer)
    values (p_horse, p_member, 'member_upload');
  end if;
  insert into horsegpt.lane2_money_once (horse_uuid, result_on, show_label, round_label, place, money_cents, source_kind, owner_id)
  values (p_horse, p_result_on, p_show_title, coalesce(p_round, ''), p_place, p_money_cents, 'equi_stat', p_member)
  on conflict (horse_uuid, result_on, show_label, round_label, place, money_cents) do nothing;
  return v_upload;
end $$;

revoke all on function horsegpt.lane2_rule_int(text) from public, anon;
revoke all on function horsegpt.lane2_coggins_ready(uuid) from public, anon;
revoke all on function horsegpt.lane2_active_edge(uuid, text) from public, anon;
revoke all on function horsegpt.lane2_claim_invite(text, uuid) from public, anon;
revoke all on function horsegpt.lane2_equistat_cascade(uuid, uuid, text, text, date, integer, integer, text) from public, anon;
grant execute on function horsegpt.lane2_rule_int(text) to authenticated;
grant execute on function horsegpt.lane2_coggins_ready(uuid) to authenticated;
grant execute on function horsegpt.lane2_active_edge(uuid, text) to authenticated;
grant execute on function horsegpt.lane2_claim_invite(text, uuid) to authenticated;
grant execute on function horsegpt.lane2_equistat_cascade(uuid, uuid, text, text, date, integer, integer, text) to authenticated;
