-- Layer 8E: dynamic metafields and id_number sync into ident.source_ids. Additive.
-- Undo: supabase/undo/UNDO_20261221120400_horsegpt_layer8e_metafields.sql

create table if not exists core.field_definitions (
  id uuid primary key default gen_random_uuid(),
  target_entity_type text not null,
  scope_org_uuid uuid,
  field_key text not null,
  label text not null,
  field_type text not null check (field_type in ('id_number', 'text', 'number', 'date', 'select', 'boolean', 'url')),
  validation_regex text,
  options_json jsonb not null default '[]'::jsonb,
  visibility_scope text not null default 'public',
  required_for_entry boolean not null default false,
  searchable boolean not null default true,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index if not exists field_definitions_key_uidx
  on core.field_definitions (target_entity_type, field_key, coalesce(scope_org_uuid, '00000000-0000-0000-0000-000000000000'::uuid));
create index if not exists idx_field_definitions_target on core.field_definitions (target_entity_type, active);
alter table core.field_definitions enable row level security;
alter table core.field_definitions force row level security;
create policy field_definitions_read on core.field_definitions
  for select to anon, authenticated
  using (
    active and (
      visibility_scope = 'public'
      or horsegpt.is_admin()
      or (select auth.uid()) is not null
    )
  );
revoke all on core.field_definitions from public, anon, authenticated;
grant select on core.field_definitions to anon, authenticated;

create table if not exists core.field_values (
  id uuid primary key default gen_random_uuid(),
  entity_uuid uuid not null,
  field_id uuid not null references core.field_definitions(id),
  value_text text,
  value_json jsonb,
  verified boolean not null default false,
  source_doc_uuid uuid,
  updated_at timestamptz not null default now()
);
create unique index if not exists field_values_entity_field_uidx on core.field_values (entity_uuid, field_id);
create index if not exists idx_field_values_entity on core.field_values (entity_uuid);
create index if not exists idx_field_values_text on core.field_values (value_text);
create index if not exists idx_field_values_json on core.field_values using gin (value_json);
alter table core.field_values enable row level security;
alter table core.field_values force row level security;
create policy field_values_read on core.field_values
  for select to anon, authenticated
  using (
    exists (
      select 1 from core.field_definitions d
       where d.id = field_id
         and (
           d.visibility_scope = 'public'
           or horsegpt.is_admin()
           or ((select auth.uid()) is not null and d.visibility_scope in ('members', 'team'))
           or (
             d.visibility_scope = 'owner_only'
             and exists (select 1 from ident.things t where t.thing_uuid = entity_uuid and t.owner_user_id = (select auth.uid()))
           )
         )
    )
  );
revoke all on core.field_values from public, anon, authenticated;
grant select on core.field_values to anon, authenticated;

create or replace function core.sync_id_number()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_def core.field_definitions%rowtype; v_kind text;
begin
  select * into v_def from core.field_definitions d where d.id = new.field_id;
  if v_def.field_type = 'id_number' and nullif(btrim(new.value_text), '') is not null then
    select t.entity_type into v_kind from ident.things t where t.thing_uuid = new.entity_uuid;
    insert into ident.source_ids (kind, system, source_key, thing_uuid, key_type, method, score)
    values (coalesce(v_kind, 'animal'), v_def.field_key, btrim(new.value_text), new.entity_uuid, 'id', 'metafield', 1)
    on conflict (kind, system, source_key, thing_uuid) do nothing;
  end if;
  return new;
end $$;
create trigger field_values_sync_id
  after insert or update on core.field_values
  for each row execute function core.sync_id_number();

create or replace function horsegpt.field_definition_save(
  p_entity text, p_key text, p_label text, p_type text, p_scope text, p_org uuid, p_reason text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if (select auth.uid()) is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.is_admin() and p_org is null then
    raise exception 'Only an admin can add a global field' using errcode = '42501';
  end if;
  insert into core.field_definitions (target_entity_type, scope_org_uuid, field_key, label, field_type, visibility_scope)
  values (p_entity, p_org, p_key, p_label, p_type, coalesce(p_scope, 'public'))
  returning id into v_id;
  perform horsegpt.audit_write('field.define', 'field_definition', v_id::text, null,
    jsonb_build_object('key', p_key, 'entity', p_entity), coalesce(p_reason, 'save field'));
  return v_id;
end $$;

create or replace function horsegpt.field_value_save(
  p_entity uuid, p_field uuid, p_value text, p_reason text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if (select auth.uid()) is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  insert into core.field_values (entity_uuid, field_id, value_text)
  values (p_entity, p_field, p_value)
  on conflict (entity_uuid, field_id) do update set value_text = excluded.value_text, updated_at = now()
  returning id into v_id;
  perform horsegpt.audit_write('field.value', 'field_value', v_id::text, null,
    jsonb_build_object('entity', p_entity), coalesce(p_reason, 'save value'));
  return v_id;
end $$;

create or replace view horsegpt.field_definitions with (security_invoker = true) as
  select id, target_entity_type, scope_org_uuid, field_key, label, field_type, validation_regex, options_json,
         visibility_scope, required_for_entry, searchable, active, created_at
    from core.field_definitions;
create or replace view horsegpt.field_values with (security_invoker = true) as
  select id, entity_uuid, field_id, value_text, value_json, verified, source_doc_uuid, updated_at
    from core.field_values;
grant select on horsegpt.field_definitions to anon, authenticated;
grant select on horsegpt.field_values to anon, authenticated;

revoke all on function horsegpt.field_definition_save(text, text, text, text, text, uuid, text) from public, anon;
revoke all on function horsegpt.field_value_save(uuid, uuid, text, text) from public, anon;
grant execute on function horsegpt.field_definition_save(text, text, text, text, text, uuid, text) to authenticated;
grant execute on function horsegpt.field_value_save(uuid, uuid, text, text) to authenticated;
