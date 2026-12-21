-- Layer 8E: typed edge graph, sharing ledger, visibility RLS. Additive.
-- Undo: supabase/undo/UNDO_20261221120100_horsegpt_layer8e_graph_edges.sql

create table if not exists core.sharing_ledger (
  share_uuid uuid primary key default gen_random_uuid(),
  grantor_uuid uuid not null,
  grantee_uuid uuid not null,
  subject_uuid uuid not null,
  scope text not null default 'members',
  status text not null default 'active' check (status in ('active', 'revoked')),
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index if not exists idx_sharing_ledger_grantor on core.sharing_ledger (grantor_uuid, status);
create index if not exists idx_sharing_ledger_grantee on core.sharing_ledger (grantee_uuid, status);
create index if not exists idx_sharing_ledger_subject on core.sharing_ledger (subject_uuid, status);
alter table core.sharing_ledger enable row level security;
alter table core.sharing_ledger force row level security;
create policy sharing_ledger_party on core.sharing_ledger
  for select to authenticated
  using (
    horsegpt.is_admin()
    or grantor_uuid = (select auth.uid())
    or grantee_uuid = (select auth.uid())
  );
revoke all on core.sharing_ledger from public, anon, authenticated;
grant select on core.sharing_ledger to authenticated;

create table if not exists core.graph_edges (
  edge_uuid uuid primary key default gen_random_uuid(),
  from_uuid uuid not null,
  from_type text not null,
  relation_type text not null,
  to_uuid uuid not null,
  to_type text not null,
  valid_from timestamptz not null default now(),
  valid_to timestamptz,
  confidence_score numeric(5,4) not null default 1.0,
  provenance_kind text not null check (provenance_kind in ('given', 'linked', 'inferred', 'verified')),
  source_doc_uuid uuid,
  visibility_scope text not null default 'public'
    check (visibility_scope in ('public', 'members', 'team', 'owner_only', 'lockbox_server_only')),
  is_active boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_graph_edges_from on core.graph_edges (from_uuid, relation_type);
create index if not exists idx_graph_edges_to on core.graph_edges (to_uuid, relation_type);
create unique index if not exists graph_edges_idempotent_uidx
  on core.graph_edges (from_uuid, relation_type, to_uuid, valid_from);
alter table core.graph_edges enable row level security;
alter table core.graph_edges force row level security;

create or replace function core.edge_visible(
  p_from uuid, p_to uuid, p_scope text, p_from_type text, p_to_type text
) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_minor boolean := false;
  v_owner uuid;
begin
  if horsegpt.is_admin() then return true; end if;
  select coalesce(bool_or(t.is_minor), false) into v_minor
    from ident.things t where t.thing_uuid in (p_from, p_to);
  if v_minor and p_scope in ('public', 'members') then
    select t.owner_user_id into v_owner from ident.things t
     where t.thing_uuid in (p_from, p_to) and t.is_minor limit 1;
    if v_uid is null or v_owner is distinct from v_uid then return false; end if;
  end if;
  if p_scope = 'lockbox_server_only' then
    return exists (
      select 1 from horsegpt.vetvault_access_grants g
       where g.status = 'active'
         and (g.owner_id = v_uid or g.grantee_id = v_uid)
         and (g.animal_id = p_from or g.animal_id = p_to)
    );
  end if;
  if p_scope = 'public' then return true; end if;
  if v_uid is null then return false; end if;
  if p_scope = 'members' then return true; end if;
  if p_scope = 'owner_only' then
    return exists (
      select 1 from ident.things t
       where t.thing_uuid in (p_from, p_to) and t.owner_user_id = v_uid
    );
  end if;
  if p_scope = 'team' then
    return exists (
      select 1 from core.sharing_ledger s
       where s.status = 'active'
         and s.subject_uuid in (p_from, p_to)
         and (s.grantor_uuid = v_uid or s.grantee_uuid = v_uid)
    ) or exists (
      select 1 from ident.things t
       where t.thing_uuid in (p_from, p_to) and t.owner_user_id = v_uid
    );
  end if;
  return false;
end $$;

create policy graph_edges_read on core.graph_edges
  for select to anon, authenticated
  using (core.edge_visible(from_uuid, to_uuid, visibility_scope, from_type, to_type));
revoke all on core.graph_edges from public, anon, authenticated;
grant select on core.graph_edges to anon, authenticated;

create or replace view horsegpt.graph_edges
with (security_invoker = true) as
select edge_uuid, from_uuid, from_type, relation_type, to_uuid, to_type, valid_from, valid_to,
       confidence_score, provenance_kind, source_doc_uuid, visibility_scope, is_active, metadata, created_at
  from core.graph_edges;
create or replace view horsegpt.sharing_ledger
with (security_invoker = true) as
select share_uuid, grantor_uuid, grantee_uuid, subject_uuid, scope, status, created_at, revoked_at
  from core.sharing_ledger;
grant select on horsegpt.graph_edges to anon, authenticated;
grant select on horsegpt.sharing_ledger to authenticated;
