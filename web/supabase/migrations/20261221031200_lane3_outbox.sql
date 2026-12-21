-- Lane 3 cross-lane handoff: canonical outbox plus graph edges for every cascade target.
-- Undo: supabase/undo/UNDO_20261221031200_lane3_outbox.sql

create table if not exists core.outbox_events (
  event_uuid uuid primary key default gen_random_uuid(),
  actor_uuid uuid not null,
  aggregate_uuid uuid not null,
  aggregate_type text not null default 'animal',
  target_app text not null,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed')),
  created_at timestamptz not null default now(),
  unique (actor_uuid, aggregate_uuid, target_app, event_type)
);
create index if not exists idx_outbox_events_actor on core.outbox_events (actor_uuid, status);
create index if not exists idx_outbox_events_aggregate on core.outbox_events (aggregate_uuid, target_app);
alter table core.outbox_events enable row level security;
alter table core.outbox_events force row level security;
drop policy if exists outbox_events_actor on core.outbox_events;
create policy outbox_events_actor on core.outbox_events
  for select to authenticated
  using (actor_uuid = (select auth.uid()) or horsegpt.is_admin());
revoke all on core.outbox_events from public, anon, authenticated;
grant select on core.outbox_events to authenticated;

create or replace function horsegpt.lane3_emit_cascade(p_owner uuid, p_animal uuid, p_kind text, p_apps text[])
returns void language plpgsql security definer set search_path = '' as $$
declare v_app text; v_to uuid; v_type text;
begin
  insert into horsegpt.lane3_cascade_events (owner_id, animal_id, cascade_kind, app_key)
  select p_owner, p_animal, p_kind, app from unnest(p_apps) as app
  on conflict (owner_id, cascade_kind, animal_id, app_key) do nothing;
  foreach v_app in array p_apps loop
    v_to := md5(p_animal::text || ':' || p_kind || ':' || v_app)::uuid;
    v_type := case
      when v_app in ('showday', 'showoffice') then 'event_show'
      when v_app = 'tradingpost' then 'listing_offer_order'
      when v_app = 'vetvault' then 'health_compliance_cert'
      when v_app = 'papertrail' then 'document_artifact'
      when v_app in ('haulroute', 'daysheet') then 'task_schedule_trip'
      when v_app = 'brandbook' then 'identity_genetic_record'
      when v_app = 'herdbook' then 'herd_or_lot'
      when v_app in ('barnboss', 'ranchsky') then 'place_venue'
      else 'animal'
    end;
    insert into ident.things (thing_uuid, entity_type, kind, home_table, home_key, claim_status, owner_user_id)
    values (v_to, v_type, v_app, 'horsegpt.lane3_cascade_events', v_to::text, 'claimed', p_owner)
    on conflict (thing_uuid) do nothing;
    insert into core.graph_edges (from_uuid, from_type, relation_type, to_uuid, to_type, provenance_kind, visibility_scope, metadata)
    select p_animal, 'animal', 'handed_off', v_to, v_type, 'given', 'members',
           jsonb_build_object('target_app', v_app, 'cascade_kind', p_kind)
     where not exists (
       select 1 from core.graph_edges e
        where e.from_uuid = p_animal and e.relation_type = 'handed_off' and e.to_uuid = v_to and e.is_active
     );
    insert into core.outbox_events (actor_uuid, aggregate_uuid, aggregate_type, target_app, event_type, payload)
    select p_owner, p_animal, 'animal', v_app, 'lane3.' || p_kind,
           jsonb_build_object('animal', p_animal, 'cascade', p_kind, 'target', v_app)
     where not exists (
       select 1 from core.outbox_events o
        where o.actor_uuid = p_owner and o.aggregate_uuid = p_animal
          and o.target_app = v_app and o.event_type = 'lane3.' || p_kind
     );
  end loop;
end $$;
revoke all on function horsegpt.lane3_emit_cascade(uuid, uuid, text, text[]) from public, anon, authenticated;
