-- PR 059: Canonical entity slugs, 301 slug history, and horsepages_publish distinct entity UUID fix.
-- Additive only (passes SYNC-1 db_apply guard: no DROP, TRUNCATE, CREATE EXTENSION, or non-horsegpt set_config).
-- Undo: web/supabase/undo/UNDO_20261223030100_horsegpt_canonical_slugs_and_page_uuid.sql

create schema if not exists core;
create schema if not exists ident;

create table if not exists core.slug_history (
  id uuid primary key default gen_random_uuid(),
  thing_uuid uuid not null,
  namespace text not null check (namespace in ('person', 'horse', 'page', 'event')),
  slug text not null check (
    char_length(slug) between 1 and 80
    and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    and slug not in (
      'admin', 'api', 'studio', 'login', 'sign-in', 'join', 'claim',
      'settings', 'feed', 'corral', 'pay', 'wallet', 'id', 'h', 'p', 'e', 'u', 'apps', 'chat', 'ai'
    )
  ),
  is_current boolean not null default false,
  created_at timestamptz not null default now()
);

create unique index if not exists idx_slug_history_namespace_slug
  on core.slug_history (namespace, slug);
create unique index if not exists idx_slug_history_current_thing
  on core.slug_history (namespace, thing_uuid) where is_current = true;
create index if not exists idx_slug_history_thing_uuid
  on core.slug_history (thing_uuid, created_at desc);

alter table core.slug_history enable row level security;
alter table core.slug_history force row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'core' and tablename = 'slug_history' and policyname = 'slug_history_public_read') then
    create policy slug_history_public_read on core.slug_history
      for select to anon, authenticated
      using (
        horsegpt.is_admin()
        or (select auth.uid()) is not null
        or exists (select 1 from ident.things t where t.thing_uuid = core.slug_history.thing_uuid and t.claim_status in ('claimed', 'unclaimed'))
      );
  end if;

  if not exists (select 1 from pg_policies where schemaname = 'core' and tablename = 'slug_history' and policyname = 'slug_history_owner_write') then
    create policy slug_history_owner_write on core.slug_history
      for insert to authenticated
      with check (
        horsegpt.is_admin()
        or exists (select 1 from ident.things t where t.thing_uuid = core.slug_history.thing_uuid and t.owner_user_id = (select auth.uid()))
      );
  end if;

  if not exists (select 1 from pg_policies where schemaname = 'core' and tablename = 'slug_history' and policyname = 'slug_history_owner_update') then
    create policy slug_history_owner_update on core.slug_history
      for update to authenticated
      using (
        horsegpt.is_admin()
        or exists (select 1 from ident.things t where t.thing_uuid = core.slug_history.thing_uuid and t.owner_user_id = (select auth.uid()))
      )
      with check (
        horsegpt.is_admin()
        or exists (select 1 from ident.things t where t.thing_uuid = core.slug_history.thing_uuid and t.owner_user_id = (select auth.uid()))
      );
  end if;
end $$;

revoke all on core.slug_history from public, anon, authenticated;
grant select on core.slug_history to anon, authenticated;
grant insert, update on core.slug_history to authenticated;

create or replace function horsegpt.resolve_canonical_slug(p_namespace text, p_slug text)
returns table (thing_uuid uuid, canonical_slug text, redirect_needed boolean, merged_into uuid)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_norm text;
  v_hit core.slug_history%rowtype;
  v_resolved_uuid uuid;
  v_merged_into uuid;
  v_current_slug text;
begin
  if p_namespace not in ('person', 'horse', 'page', 'event') then return; end if;
  v_norm := regexp_replace(regexp_replace(lower(btrim(coalesce(p_slug, ''))), '[^a-z0-9]+', '-', 'g'), '(^-+|-+$)', '', 'g');
  if v_norm = '' then return; end if;

  select sh.* into v_hit from core.slug_history sh
   where sh.namespace = p_namespace and sh.slug = v_norm limit 1;
  if not found then return; end if;

  with recursive chain (u, merged_to, depth) as (
    select t.thing_uuid, t.merged_into, 0 from ident.things t where t.thing_uuid = v_hit.thing_uuid
    union all
    select t2.thing_uuid, t2.merged_into, c.depth + 1
      from chain c join ident.things t2 on t2.thing_uuid = c.merged_to
     where c.merged_to is not null and c.depth < 10
  )
  select c.u, case when c.u <> v_hit.thing_uuid then c.u else null end
    into v_resolved_uuid, v_merged_into
    from chain c order by c.depth desc limit 1;

  v_resolved_uuid := coalesce(v_resolved_uuid, v_hit.thing_uuid);

  select sh.slug into v_current_slug from core.slug_history sh
   where sh.namespace = p_namespace and sh.thing_uuid = v_resolved_uuid and sh.is_current = true
   order by sh.created_at desc limit 1;
  v_current_slug := coalesce(v_current_slug, v_hit.slug);

  return query
  select
    v_resolved_uuid as thing_uuid,
    v_current_slug as canonical_slug,
    (not v_hit.is_current or v_merged_into is not null or v_current_slug <> v_norm or v_norm <> btrim(coalesce(p_slug, ''))) as redirect_needed,
    v_merged_into as merged_into;
end $$;

revoke all on function horsegpt.resolve_canonical_slug(text, text) from public;
grant execute on function horsegpt.resolve_canonical_slug(text, text) to anon, authenticated;

create or replace function horsegpt.resolve_uuid_permalink(p_uuid uuid)
returns table (thing_uuid uuid, namespace text, canonical_slug text, merged_into uuid)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_resolved_uuid uuid;
  v_merged_into uuid;
  v_entity_type text;
  v_namespace text;
  v_slug text;
begin
  if p_uuid is null then return; end if;

  with recursive chain (u, etype, merged_to, depth) as (
    select t.thing_uuid, t.entity_type, t.merged_into, 0 from ident.things t where t.thing_uuid = p_uuid
    union all
    select t2.thing_uuid, t2.entity_type, t2.merged_into, c.depth + 1
      from chain c join ident.things t2 on t2.thing_uuid = c.merged_to
     where c.merged_to is not null and c.depth < 10
  )
  select c.u, c.etype, case when c.u <> p_uuid then c.u else null end
    into v_resolved_uuid, v_entity_type, v_merged_into
    from chain c order by c.depth desc limit 1;

  if v_resolved_uuid is null then return; end if;

  select sh.namespace, sh.slug into v_namespace, v_slug from core.slug_history sh
   where sh.thing_uuid = v_resolved_uuid and sh.is_current = true
   order by sh.created_at desc limit 1;

  if v_namespace is null then
    v_namespace := case v_entity_type
      when 'person' then 'person'
      when 'animal' then 'horse'
      when 'herd_or_lot' then 'horse'
      when 'event_show' then 'event'
      else 'page'
    end;
  end if;

  return query
  select v_resolved_uuid as thing_uuid, v_namespace as namespace, coalesce(v_slug, v_resolved_uuid::text) as canonical_slug, v_merged_into as merged_into;
end $$;

revoke all on function horsegpt.resolve_uuid_permalink(uuid) from public;
grant execute on function horsegpt.resolve_uuid_permalink(uuid) to anon, authenticated;

-- Fix GAP-05: horsepages_publish must mint a distinct ident.things.thing_uuid instead of reusing auth.uid().
create or replace function horsegpt.horsepages_publish(p_title text, p_kind text, p_town text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid := gen_random_uuid();
  v_thing_uuid uuid := gen_random_uuid();
  v_kind text := coalesce(nullif(btrim(p_kind), ''), 'business');
  v_entity_type text;
  v_namespace text;
  v_base_slug text;
  v_final_slug text;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;

  v_entity_type := case v_kind when 'horse' then 'animal' when 'person' then 'person' else 'organization' end;
  v_namespace := case v_kind when 'horse' then 'horse' when 'person' then 'person' else 'page' end;

  insert into ident.things (thing_uuid, entity_type, kind, home_table, home_key, claim_status, owner_user_id)
  values (v_thing_uuid, v_entity_type, v_kind, 'horsegpt.horsepages_listings', v_id::text, 'claimed', v_uid);

  insert into horsegpt.horsepages_listings (id, owner_id, entity_uuid, title, kind, claim_status, town)
  values (v_id, v_uid, v_thing_uuid, btrim(p_title), v_kind, 'claimed', nullif(btrim(coalesce(p_town, '')), ''));

  v_base_slug := left(regexp_replace(regexp_replace(lower(btrim(p_title)), '[^a-z0-9]+', '-', 'g'), '(^-+|-+$)', '', 'g'), 68);
  if v_base_slug = '' or v_base_slug in (
    'admin', 'api', 'studio', 'login', 'sign-in', 'join', 'claim',
    'settings', 'feed', 'corral', 'pay', 'wallet', 'id', 'h', 'p', 'e', 'u', 'apps', 'chat', 'ai'
  ) then
    v_base_slug := 'page-' || left(replace(v_thing_uuid::text, '-', ''), 8);
  end if;

  v_final_slug := v_base_slug;
  if exists (select 1 from core.slug_history sh where sh.namespace = v_namespace and sh.slug = v_final_slug) then
    v_final_slug := left(v_base_slug, 71) || '-' || left(replace(v_thing_uuid::text, '-', ''), 6);
  end if;

  insert into core.slug_history (thing_uuid, namespace, slug, is_current)
  values (v_thing_uuid, v_namespace, v_final_slug, true)
  on conflict (namespace, slug) do nothing;

  return v_id;
end $$;

revoke all on function horsegpt.horsepages_publish(text, text, text) from public, anon;
grant execute on function horsegpt.horsepages_publish(text, text, text) to authenticated;
