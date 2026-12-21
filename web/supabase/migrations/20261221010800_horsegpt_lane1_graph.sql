-- Lane 1 graph outbox, claim bridge cascade, UUID redirect resolution. Additive.
-- Undo: supabase/undo/UNDO_20261221010800_horsegpt_lane1_graph.sql

create table if not exists horsegpt.lane1_outbox (
  id uuid primary key default gen_random_uuid(),
  seq bigint not null default 0,
  dedupe_key text not null unique,
  event_name text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_lane1_outbox_seq on horsegpt.lane1_outbox (seq);
alter table horsegpt.lane1_outbox enable row level security;
alter table horsegpt.lane1_outbox force row level security;
drop policy if exists lane1_outbox_admin on horsegpt.lane1_outbox;
create policy lane1_outbox_admin on horsegpt.lane1_outbox
  for select to authenticated
  using (horsegpt.is_admin() and (select auth.uid()) is not null);
revoke all on horsegpt.lane1_outbox from public, anon, authenticated;
grant select on horsegpt.lane1_outbox to authenticated;

create or replace function horsegpt.lane1_outbox_seq()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.seq is null or new.seq = 0 then
    select coalesce(max(o.seq), 0) + 1 into new.seq from horsegpt.lane1_outbox o;
  end if;
  return new;
end $$;
drop trigger if exists lane1_outbox_seq on horsegpt.lane1_outbox;
create trigger lane1_outbox_seq before insert on horsegpt.lane1_outbox
  for each row execute function horsegpt.lane1_outbox_seq();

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
