-- Undo for 20261223075200_horsegpt_dynamic_fields.sql: puts the earlier functions, rule and view back.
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

drop function if exists horsegpt.field_definition_upsert(uuid, text, text, text, text, text, uuid, text[], boolean, integer, text, boolean, text);
drop policy if exists field_values_read_public on core.field_values;
drop policy if exists field_definitions_read_public on core.field_definitions;
alter policy field_definitions_read on core.field_definitions to anon, authenticated
  using (
    active and (
      visibility_scope = 'public'
      or horsegpt.is_admin()
      or (select auth.uid()) is not null
    )
  );
alter policy field_values_read on core.field_values to anon, authenticated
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
drop view if exists horsegpt.field_definitions;
create view horsegpt.field_definitions with (security_invoker = true) as
  select id, target_entity_type, scope_org_uuid, field_key, label, field_type, validation_regex, options_json,
         visibility_scope, required_for_entry, searchable, active, created_at
    from core.field_definitions;
revoke all on horsegpt.field_definitions from public, anon, authenticated;
grant select on horsegpt.field_definitions to anon, authenticated;
alter table core.field_definitions drop column if exists help_text;
alter table core.field_definitions drop column if exists sort_order;
