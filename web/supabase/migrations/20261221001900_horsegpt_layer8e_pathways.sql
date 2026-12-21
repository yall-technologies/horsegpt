-- Layer 8E: pathway switchboard, UUID redirects, event DLQ. Additive.
-- Undo: supabase/undo/UNDO_20261221001900_horsegpt_layer8e_pathways.sql

create table if not exists core.graph_pathways (
  pathway_uuid uuid primary key default gen_random_uuid(),
  pathway_key text unique not null,
  source_app text not null,
  source_event text not null,
  source_node_type text not null,
  target_app text not null,
  target_node_type text not null,
  relation_type text not null,
  enabled boolean not null default false,
  min_confidence numeric(5,4) not null default 0.95,
  privacy_gate text not null default 'members',
  description text not null,
  updated_at timestamptz not null default now()
);
create index if not exists idx_graph_pathways_enabled on core.graph_pathways (enabled, source_app);
alter table core.graph_pathways enable row level security;
alter table core.graph_pathways force row level security;
create policy graph_pathways_read on core.graph_pathways
  for select to authenticated
  using (horsegpt.is_admin() or (select auth.uid()) is not null);
revoke all on core.graph_pathways from public, anon, authenticated;
grant select on core.graph_pathways to authenticated;

insert into core.graph_pathways
  (pathway_key, source_app, source_event, source_node_type, target_app, target_node_type, relation_type, enabled, description)
values
  ('my_horses_owned_by', 'my-horses', 'joined', 'animal', 'accounts-signin', 'person', 'owned_by', true, 'Day-1 horse ownership edge'),
  ('my_horses_ridden_by', 'my-horses', 'joined', 'animal', 'accounts-signin', 'person', 'ridden_by', true, 'Day-1 rider edge'),
  ('breeding_sire', 'breeding-stallions', 'joined', 'animal', 'breeding-stallions', 'animal', 'sired_by', true, 'Day-1 sire pedigree edge'),
  ('breeding_dam', 'breeding-stallions', 'joined', 'animal', 'breeding-stallions', 'animal', 'dam_of', true, 'Day-1 dam pedigree edge'),
  ('events_entry', 'events-entries', 'joined', 'entry_run_result', 'events-entries', 'event_show', 'entered_in', true, 'Day-1 ShowDay entry edge'),
  ('barn_boarded_at', 'barn-manager', 'joined', 'animal', 'barn-manager', 'place_venue', 'boarded_at', true, 'Day-1 boarding edge'),
  ('health_cert', 'horse-health', 'joined', 'health_compliance_cert', 'my-horses', 'animal', 'certifies', true, 'Day-1 health cert edge'),
  ('invite_claim', 'invites-affiliates', 'invite_accepted', 'person', 'accounts-signin', 'person', 'invited', true, 'Day-1 invite claim edge'),
  ('directory_org', 'directory-services', 'joined', 'organization', 'accounts-signin', 'person', 'claimed_by', true, 'Day-1 business claim edge'),
  ('results_run', 'results-standings', 'joined', 'entry_run_result', 'my-horses', 'animal', 'ran_as', true, 'Day-1 result edge'),
  ('cattle_herd', 'cattle-stock', 'joined', 'herd_or_lot', 'cattle-stock', 'animal', 'member_of', false, 'Dormant herd membership'),
  ('travel_trip', 'travel-hauling', 'joined', 'task_schedule_trip', 'my-horses', 'animal', 'hauled', false, 'Dormant haul trip edge'),
  ('market_listing', 'marketplace', 'joined', 'listing_offer_order', 'my-horses', 'animal', 'lists', false, 'Dormant listing edge'),
  ('money_ledger', 'money', 'sale_paid', 'financial_ledger_entry', 'accounts-signin', 'person', 'posted_by', false, 'Dormant ledger edge'),
  ('social_post', 'social-feed', 'joined', 'post_media_content', 'accounts-signin', 'person', 'posted_by', false, 'Dormant social post edge'),
  ('messages_thread', 'messages', 'joined', 'person', 'accounts-signin', 'person', 'messaged', false, 'Dormant message edge'),
  ('learn_course', 'learn', 'joined', 'document_artifact', 'accounts-signin', 'person', 'enrolled', false, 'Dormant learn edge'),
  ('racing_fan', 'racing-fan', 'joined', 'event_show', 'accounts-signin', 'person', 'follows', false, 'Dormant racing fan edge'),
  ('tools_device', 'tools', 'joined', 'device_sensor', 'barn-manager', 'place_venue', 'installed_at', false, 'Dormant device edge'),
  ('uploads_doc', 'uploads-documents', 'joined', 'document_artifact', 'my-horses', 'animal', 'documents', false, 'Dormant paper trail edge'),
  ('video_run', 'video-ai', 'joined', 'entry_run_result', 'my-horses', 'animal', 'filmed', false, 'Dormant video edge'),
  ('producer_office', 'producer-office', 'joined', 'event_show', 'organization', 'organization', 'produced_by', false, 'Dormant producer edge'),
  ('riding_train', 'riding-training', 'joined', 'animal', 'accounts-signin', 'person', 'trained_by', false, 'Dormant training edge'),
  ('today_task', 'today-reminders', 'joined', 'task_schedule_trip', 'my-horses', 'animal', 'due_for', false, 'Dormant daysheet edge'),
  ('plans_sub', 'plans-billing', 'sale_paid', 'crm_subscription_consent', 'accounts-signin', 'person', 'subscribed', false, 'Dormant billing edge'),
  ('trust_case', 'trust-safety', 'joined', 'person', 'accounts-signin', 'person', 'reported', false, 'Dormant safety edge'),
  ('app_store_pin', 'app-store', 'joined', 'person', 'app-shell', 'person', 'pinned', false, 'Dormant store pin edge'),
  ('app_shell_nav', 'app-shell', 'joined', 'person', 'accounts-signin', 'person', 'session_of', false, 'Dormant shell edge'),
  ('admin_studio', 'admin-studio', 'joined', 'person', 'admin-support', 'person', 'audited_by', false, 'Dormant studio edge'),
  ('admin_support', 'admin-support', 'joined', 'person', 'accounts-signin', 'person', 'supported', false, 'Dormant support edge'),
  ('chat_ai_tool', 'chat-ai', 'joined', 'person', 'my-horses', 'animal', 'asked_about', false, 'Dormant chat edge'),
  ('accounts_household', 'accounts-signin', 'joined', 'household_family', 'accounts-signin', 'person', 'member_of', false, 'Dormant household edge'),
  ('affiliate_node', 'invites-affiliates', 'invite_sent', 'affiliate_node', 'accounts-signin', 'person', 'referred', false, 'Dormant affiliate edge'),
  ('team_role', 'barn-manager', 'joined', 'team_role', 'organization', 'organization', 'holds_role', false, 'Dormant team role edge'),
  ('place_parcel', 'barn-manager', 'joined', 'land_parcel_paddock', 'place_venue', 'place_venue', 'part_of', false, 'Dormant paddock edge'),
  ('equipment', 'barn-manager', 'joined', 'equipment_vehicle', 'place_venue', 'place_venue', 'kept_at', false, 'Dormant equipment edge'),
  ('genetic_record', 'breeding-stallions', 'joined', 'identity_genetic_record', 'animal', 'animal', 'records', false, 'Dormant genetic edge'),
  ('breeding_event', 'breeding-stallions', 'joined', 'breeding_event', 'animal', 'animal', 'bred', false, 'Dormant breeding event edge'),
  ('contract_waiver', 'events-entries', 'joined', 'contract_legal_waiver', 'person', 'person', 'signed_by', false, 'Dormant waiver edge'),
  ('smart_link', 'invites-affiliates', 'invite_opened', 'smart_link_campaign', 'person', 'person', 'touched', false, 'Dormant smart link edge'),
  ('crm_consent', 'admin-support', 'joined', 'crm_subscription_consent', 'person', 'person', 'consented', false, 'Dormant CRM consent edge'),
  ('test_tooling', 'test-tooling', 'joined', 'document_artifact', 'admin-studio', 'person', 'tested_by', false, 'Dormant test edge'),
  ('insurance_future', 'plans-billing', 'joined', 'contract_legal_waiver', 'animal', 'animal', 'insured', false, 'Dormant insurance pathway'),
  ('jobs_future', 'directory-services', 'joined', 'listing_offer_order', 'person', 'person', 'hired', false, 'Dormant jobs pathway'),
  ('wiki_future', 'learn', 'joined', 'document_artifact', 'animal', 'animal', 'describes', false, 'Dormant wiki pathway'),
  ('search_future', 'app-shell', 'joined', 'person', 'animal', 'animal', 'searched', false, 'Dormant search pathway'),
  ('sponsors_future', 'marketplace', 'joined', 'organization', 'event_show', 'event_show', 'sponsors', false, 'Dormant sponsor pathway'),
  ('auctions_future', 'marketplace', 'joined', 'listing_offer_order', 'animal', 'animal', 'auctioned', false, 'Dormant auction pathway'),
  ('incentives_future', 'breeding-stallions', 'joined', 'organization', 'animal', 'animal', 'enrolled_in', false, 'Dormant incentive pathway')
on conflict (pathway_key) do nothing;

create table if not exists core.uuid_redirects (
  old_uuid uuid primary key,
  canonical_uuid uuid not null,
  action text not null check (action in ('merged', 'split')),
  snapshot jsonb not null default '{}'::jsonb,
  actor_uuid uuid,
  created_at timestamptz not null default now()
);
create index if not exists idx_uuid_redirects_canonical on core.uuid_redirects (canonical_uuid);
alter table core.uuid_redirects enable row level security;
alter table core.uuid_redirects force row level security;
create policy uuid_redirects_read on core.uuid_redirects
  for select to authenticated
  using (horsegpt.is_admin() or (select auth.uid()) is not null);
revoke all on core.uuid_redirects from public, anon, authenticated;
grant select on core.uuid_redirects to authenticated;

create table if not exists core.event_dlq (
  dlq_uuid uuid primary key default gen_random_uuid(),
  seq bigint not null default 0,
  dedupe_key text not null unique,
  payload jsonb not null default '{}'::jsonb,
  error text,
  status text not null default 'open' check (status in ('open', 'replayed', 'dismissed')),
  created_at timestamptz not null default now()
);
create index if not exists idx_event_dlq_status on core.event_dlq (status, created_at desc);
alter table core.event_dlq enable row level security;
alter table core.event_dlq force row level security;
create policy event_dlq_admin on core.event_dlq
  for select to authenticated using (horsegpt.is_admin() and (select auth.uid()) is not null);
revoke all on core.event_dlq from public, anon, authenticated;
grant select on core.event_dlq to authenticated;

create or replace function core.event_dlq_seq()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.seq is null or new.seq = 0 then
    select coalesce(max(d.seq), 0) + 1 into new.seq from core.event_dlq d;
  end if;
  return new;
end $$;
create trigger event_dlq_seq before insert on core.event_dlq
  for each row execute function core.event_dlq_seq();

create or replace function horsegpt.graph_resolve_uuid(p_uuid uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select coalesce((select r.canonical_uuid from core.uuid_redirects r where r.old_uuid = p_uuid), p_uuid);
$$;

create or replace function horsegpt.graph_merge_uuid(p_old uuid, p_canonical uuid, p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can do that' using errcode = '42501'; end if;
  insert into core.uuid_redirects (old_uuid, canonical_uuid, action, snapshot, actor_uuid)
  values (p_old, p_canonical, 'merged', jsonb_build_object('reason', p_reason), (select auth.uid()))
  on conflict (old_uuid) do nothing;
  perform horsegpt.audit_write('graph.merge', 'uuid_redirect', p_old::text, null,
    jsonb_build_object('canonical', p_canonical), coalesce(p_reason, 'merge'));
  return p_canonical;
end $$;

create or replace function horsegpt.graph_undo_redirect(p_old uuid, p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can do that' using errcode = '42501'; end if;
  update core.uuid_redirects set canonical_uuid = p_old, action = 'split' where old_uuid = p_old;
  perform horsegpt.audit_write('graph.unmerge', 'uuid_redirect', p_old::text, null,
    jsonb_build_object('restored', p_old), coalesce(p_reason, 'undo'));
  return p_old;
end $$;

create or replace function horsegpt.graph_toggle_pathway(p_key text, p_enabled boolean, p_reason text)
returns text language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can do that' using errcode = '42501'; end if;
  update core.graph_pathways set enabled = p_enabled, updated_at = now() where pathway_key = p_key;
  perform horsegpt.audit_write('graph.pathway', 'graph_pathway', p_key, null,
    jsonb_build_object('enabled', p_enabled), coalesce(p_reason, 'toggle'));
  return p_key;
end $$;

create or replace function horsegpt.graph_replay_dlq(p_id uuid, p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can do that' using errcode = '42501'; end if;
  update core.event_dlq set status = 'replayed' where dlq_uuid = p_id;
  perform horsegpt.audit_write('graph.dlq_replay', 'event_dlq', p_id::text, null,
    jsonb_build_object('status', 'replayed'), coalesce(p_reason, 'replay'));
  return p_id;
end $$;

create or replace view horsegpt.graph_pathways with (security_invoker = true) as
  select pathway_uuid, pathway_key, source_app, source_event, source_node_type, target_app, target_node_type,
         relation_type, enabled, min_confidence, privacy_gate, description, updated_at
    from core.graph_pathways;
create or replace view horsegpt.uuid_redirects with (security_invoker = true) as
  select old_uuid, canonical_uuid, action, snapshot, actor_uuid, created_at from core.uuid_redirects;
create or replace view horsegpt.event_dlq with (security_invoker = true) as
  select dlq_uuid, seq, dedupe_key, payload, error, status, created_at from core.event_dlq;
grant select on horsegpt.graph_pathways to authenticated;
grant select on horsegpt.uuid_redirects to authenticated;
grant select on horsegpt.event_dlq to authenticated;

revoke all on function horsegpt.graph_resolve_uuid(uuid) from public;
revoke all on function horsegpt.graph_merge_uuid(uuid, uuid, text) from public, anon;
revoke all on function horsegpt.graph_undo_redirect(uuid, text) from public, anon;
revoke all on function horsegpt.graph_toggle_pathway(text, boolean, text) from public, anon;
revoke all on function horsegpt.graph_replay_dlq(uuid, text) from public, anon;
grant execute on function horsegpt.graph_resolve_uuid(uuid) to anon, authenticated;
grant execute on function horsegpt.graph_merge_uuid(uuid, uuid, text) to authenticated;
grant execute on function horsegpt.graph_undo_redirect(uuid, text) to authenticated;
grant execute on function horsegpt.graph_toggle_pathway(text, boolean, text) to authenticated;
grant execute on function horsegpt.graph_replay_dlq(uuid, text) to authenticated;
