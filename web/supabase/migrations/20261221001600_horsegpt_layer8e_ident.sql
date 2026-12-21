-- Layer 8E: universal ident.things UUID ontology (24 entity types). No raw PII.
-- Additive. Undo: supabase/undo/UNDO_20261221001600_horsegpt_layer8e_ident.sql

create schema if not exists ident;
create schema if not exists core;
grant usage on schema ident to authenticated, anon, service_role;
grant usage on schema core to authenticated, anon, service_role;

create table if not exists ident.things (
  thing_uuid uuid primary key default gen_random_uuid(),
  entity_type text not null default 'animal',
  kind text,
  home_table text not null default 'ident.things',
  home_key text not null default '',
  claim_status text not null default 'unclaimed',
  owner_user_id uuid,
  is_minor boolean not null default false,
  merged_into uuid,
  created_at timestamptz not null default now()
);

alter table ident.things add column if not exists entity_type text;
alter table ident.things add column if not exists claim_status text not null default 'unclaimed';
alter table ident.things add column if not exists owner_user_id uuid;
alter table ident.things add column if not exists is_minor boolean not null default false;

update ident.things set entity_type = case kind
  when 'horse' then 'animal'
  when 'person' then 'person'
  when 'business' then 'organization'
  when 'event' then 'event_show'
  when 'place' then 'place_venue'
  when 'product' then 'listing_offer_order'
  when 'producer' then 'organization'
  when 'registry' then 'organization'
  else coalesce(entity_type, 'animal')
end
where entity_type is null or entity_type = '';

alter table ident.things alter column entity_type set default 'animal';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'things_entity_type_check') then
    alter table ident.things add constraint things_entity_type_check check (entity_type in (
      'person', 'organization', 'team_role', 'household_family', 'affiliate_node', 'animal',
      'herd_or_lot', 'breeding_event', 'identity_genetic_record', 'place_venue', 'land_parcel_paddock',
      'equipment_vehicle', 'device_sensor', 'document_artifact', 'health_compliance_cert',
      'contract_legal_waiver', 'event_show', 'entry_run_result', 'post_media_content',
      'task_schedule_trip', 'listing_offer_order', 'financial_ledger_entry', 'smart_link_campaign',
      'crm_subscription_consent'
    ));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'things_claim_status_check') then
    alter table ident.things add constraint things_claim_status_check
      check (claim_status in ('unclaimed', 'pending_verification', 'claimed', 'disputed'));
  end if;
end $$;

create unique index if not exists things_home_uidx on ident.things (home_table, home_key);
create index if not exists idx_things_entity_type on ident.things (entity_type);
create index if not exists idx_things_owner on ident.things (owner_user_id);
alter table ident.things enable row level security;
alter table ident.things force row level security;
create policy things_read on ident.things
  for select to anon, authenticated
  using (
    horsegpt.is_admin()
    or (select auth.uid()) is not null
    or claim_status = 'claimed'
  );
revoke all on ident.things from public, anon, authenticated;
grant select on ident.things to anon, authenticated;

create table if not exists ident.source_ids (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  system text not null,
  source_key text not null,
  thing_uuid uuid not null,
  key_type text not null default 'id',
  method text not null default 'metafield',
  score numeric not null default 1,
  created_at timestamptz not null default now()
);
alter table ident.source_ids add column if not exists id uuid default gen_random_uuid();
create unique index if not exists source_ids_natural_uidx
  on ident.source_ids (kind, system, source_key, thing_uuid);
create index if not exists idx_source_ids_thing on ident.source_ids (thing_uuid);
alter table ident.source_ids enable row level security;
alter table ident.source_ids force row level security;
create policy source_ids_read on ident.source_ids
  for select to authenticated
  using (horsegpt.is_admin() or (select auth.uid()) is not null);
revoke all on ident.source_ids from public, anon, authenticated;
grant select on ident.source_ids to authenticated;

create or replace view horsegpt.things
with (security_invoker = true) as
select thing_uuid, entity_type, claim_status, owner_user_id, is_minor, home_table, home_key, created_at
  from ident.things;
grant select on horsegpt.things to anon, authenticated;
