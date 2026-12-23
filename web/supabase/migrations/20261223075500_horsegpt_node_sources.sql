-- One set of records: every table that already holds member records gives each row its own place in the UUID register
-- (ident.things). What a table becomes (type, name, owner, who may see it) is a row in core.node_sources, not code.
-- Undo: web/supabase/undo/UNDO_20261223075500_horsegpt_node_sources.sql

create table core.node_sources (
  source_uuid uuid primary key default gen_random_uuid(),
  home_table text not null unique check (home_table ~ '^[a-z][a-z0-9_]*$'),
  id_column text not null default 'id',
  entity_type text not null,
  kind text not null,
  kind_column text,
  label_column text,
  owner_column text,
  owner_relation text not null default 'created_by',
  visibility_column text,
  default_visibility text not null default 'private' check (default_visibility in ('public', 'members', 'team', 'private')),
  open_match jsonb,
  enabled boolean not null default true,
  description text not null,
  updated_at timestamptz not null default now()
);
comment on table core.node_sources is 'Which tables become nodes in the UUID register, and how. open_match: rows that match are shown to members.';
alter table core.node_sources enable row level security;
alter table core.node_sources force row level security;
create policy node_sources_admin on core.node_sources for select to authenticated using ((select auth.uid()) is not null and (select horsegpt.is_admin()));
revoke all on core.node_sources from public, anon, authenticated;
grant select on core.node_sources to authenticated;

insert into core.node_sources
  (home_table, entity_type, kind, kind_column, label_column, owner_column, owner_relation, visibility_column, default_visibility, open_match, description)
values
  ('producer_applications', 'organization', 'producer', null, 'org_name', 'user_id', 'owned_by', null, 'private', '{"status":"approved"}', 'A producer has an ID from the day they apply, before they build a page'),
  ('providers', 'organization', 'provider', 'kind', 'name', 'created_by', 'saved_by', null, 'private', null, 'Vets, farriers, haulers and other businesses in a member''s contacts'),
  ('programs', 'organization', 'program', 'kind', 'name', null, 'created_by', null, 'members', null, 'Incentive and stallion programs'),
  ('unclaimed_events', 'event_show', 'event', null, 'event_name', null, 'created_by', null, 'private', '{"status":"unclaimed"}', 'Shows nobody has claimed yet'),
  ('classes', 'event_show', 'class', null, 'name', null, 'created_by', null, 'private', null, 'Classes at a show'),
  ('entries', 'entry_run_result', 'entry', null, null, 'entrant_id', 'entered_by', null, 'private', null, 'Show entries'),
  ('results', 'entry_run_result', 'result', null, null, 'recorded_by', 'recorded_by', null, 'private', null, 'Results at a show'),
  ('care_records', 'health_compliance_cert', 'care', 'kind', null, 'created_by', 'recorded_by', null, 'private', null, 'Care, vet, farrier, Coggins and vaccine records'),
  ('breedings', 'breeding_event', 'breeding', null, null, 'created_by', 'recorded_by', null, 'private', null, 'Breedings'),
  ('training_logs', 'task_schedule_trip', 'training', 'kind', null, 'rider_id', 'logged_by', null, 'private', null, 'Rides and training'),
  ('calendar_events', 'task_schedule_trip', 'calendar', 'kind', 'title', 'created_by', 'created_by', null, 'private', null, 'Calendar items and reminders'),
  ('trips', 'task_schedule_trip', 'trip', null, 'title', 'created_by', 'created_by', null, 'private', null, 'Hauling trips'),
  ('goals', 'task_schedule_trip', 'goal', null, null, 'user_id', 'created_by', null, 'private', null, 'Goals'),
  ('uploads', 'document_artifact', 'upload', null, 'title', 'owner_id', 'uploaded_by', null, 'private', null, 'Uploaded papers and files'),
  ('memberships', 'document_artifact', 'membership', null, 'association', 'owner_id', 'held_by', null, 'private', null, 'Association memberships'),
  ('learn_courses', 'document_artifact', 'course', null, 'title', 'author_id', 'created_by', null, 'private', '{"status":"published"}', 'Courses'),
  ('posts', 'post_media_content', 'post', null, null, 'author', 'posted_by', null, 'private', '{"audience":"everyone"}', 'Posts'),
  ('groups', 'organization', 'group', 'kind', 'name', 'owner_id', 'owned_by', 'visibility', 'private', null, 'Groups and clubs'),
  ('listings', 'listing_offer_order', 'listing', 'kind', 'title', 'seller_id', 'sold_by', null, 'private', '{"status":"active"}', 'Marketplace listings'),
  ('equipment', 'equipment_vehicle', 'equipment', 'kind', 'name', 'created_by', 'owned_by', null, 'private', null, 'Trailers, tack and equipment'),
  ('barn_places', 'place_venue', 'barn_place', 'kind', 'name', 'created_by', 'created_by', null, 'private', null, 'Stalls, paddocks and arenas'),
  ('expenses', 'financial_ledger_entry', 'expense', null, null, 'created_by', 'recorded_by', null, 'private', null, 'Expenses'),
  ('client_invoices', 'financial_ledger_entry', 'invoice', null, null, 'created_by', 'created_by', null, 'private', null, 'Barn invoices to clients');

create or replace function core.register_node(p_table text, p_row jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare s core.node_sources; v_uuid uuid; v_owner uuid; v_visibility text;
begin
  select * into s from core.node_sources n where n.home_table = p_table and n.enabled;
  if not found then return null; end if;
  v_uuid := (p_row ->> s.id_column)::uuid;
  v_owner := (p_row ->> s.owner_column)::uuid;
  v_visibility := case
    when p_row ->> 'hidden_at' is not null then 'private'
    when s.open_match is not null then case when p_row @> s.open_match then 'members' else s.default_visibility end
    when s.visibility_column is not null then
      case when p_row ->> s.visibility_column in ('public', 'members', 'team') then p_row ->> s.visibility_column else 'private' end
    else s.default_visibility end;
  insert into ident.things as t
    (thing_uuid, entity_type, kind, home_table, home_key, claim_status, owner_user_id, is_minor, label, visibility)
  values (v_uuid, s.entity_type, coalesce(p_row ->> s.kind_column, s.kind), 'horsegpt.' || p_table, v_uuid::text,
          case when v_owner is null then 'unclaimed' else 'claimed' end, v_owner,
          v_owner is not null and coalesce(horsegpt.is_minor_account(v_owner), false), p_row ->> s.label_column, v_visibility)
  on conflict (thing_uuid) do update set
    entity_type = excluded.entity_type, kind = excluded.kind, home_table = excluded.home_table, claim_status = excluded.claim_status,
    owner_user_id = excluded.owner_user_id, is_minor = excluded.is_minor, label = excluded.label, visibility = excluded.visibility;
  perform core.set_single_edge(v_uuid, s.entity_type, s.owner_relation, v_owner, 'person',
    case v_visibility when 'private' then 'owner_only' when 'team' then 'team' else 'members' end);
  return v_uuid;
end $$;
revoke all on function core.register_node(text, jsonb) from public, anon, authenticated;

-- A link kept by one column (one owner, one home) closes only its own earlier link, never a co-owner's.
create or replace function core.set_single_edge(
  p_from uuid, p_from_type text, p_relation text, p_to uuid, p_to_type text, p_scope text
) returns void language plpgsql security definer set search_path = '' as $$
begin
  update core.graph_edges set valid_to = now(), is_active = false
   where from_uuid = p_from and relation_type = p_relation and is_active and valid_to is null
     and to_uuid is distinct from p_to and not (metadata ? 'link_key');
  if p_to is null then return; end if;
  update core.graph_edges set visibility_scope = p_scope
   where from_uuid = p_from and relation_type = p_relation and to_uuid = p_to and is_active and valid_to is null;
  if found then return; end if;
  insert into core.graph_edges (from_uuid, from_type, relation_type, to_uuid, to_type, provenance_kind, visibility_scope)
  values (p_from, p_from_type, p_relation, p_to, p_to_type, 'given', p_scope)
  on conflict (from_uuid, relation_type, to_uuid, valid_from)
    do update set is_active = true, valid_to = null, visibility_scope = excluded.visibility_scope;
end $$;
