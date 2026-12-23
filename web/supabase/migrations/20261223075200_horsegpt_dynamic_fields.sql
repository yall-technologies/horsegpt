-- Dynamic fields that really work: admins (or a page's owner, for that page's own fields) add, edit, order and switch off
-- fields without a code change; only a record's owner or an admin can fill one in; answers are checked against the type.
-- Undo: web/supabase/undo/UNDO_20261223075200_horsegpt_dynamic_fields.sql

alter table core.field_definitions add column if not exists sort_order integer not null default 100;
alter table core.field_definitions add column if not exists help_text text;

create or replace view horsegpt.field_definitions with (security_invoker = true) as
  select id, target_entity_type, scope_org_uuid, field_key, label, field_type, validation_regex, options_json,
         visibility_scope, required_for_entry, searchable, active, created_at, sort_order, help_text
    from core.field_definitions;

-- An answer is only as visible as the record it belongs to (the register's own row security runs inside this check).
alter policy field_values_read on core.field_values to authenticated
  using (
    exists (select 1 from ident.things t where t.thing_uuid = entity_uuid)
    and exists (
      select 1 from core.field_definitions d
       where d.id = field_id
         and (
           d.visibility_scope = 'public'
           or horsegpt.is_admin()
           or d.visibility_scope = 'members'
           or exists (select 1 from ident.things t where t.thing_uuid = entity_uuid and t.owner_user_id = (select auth.uid()))
         )
    )
  );

create policy field_values_read_public on core.field_values
  for select to anon
  using (
    exists (select 1 from ident.things t where t.thing_uuid = entity_uuid)
    and exists (select 1 from core.field_definitions d where d.id = field_id and d.visibility_scope = 'public')
  );

-- Admins also see switched-off fields, so they can switch them back on.
alter policy field_definitions_read on core.field_definitions to authenticated
  using (active or horsegpt.is_admin());
create policy field_definitions_read_public on core.field_definitions
  for select to anon
  using (active and visibility_scope = 'public');

create or replace function horsegpt.field_definition_upsert(
  p_id uuid, p_entity text, p_key text, p_label text, p_type text, p_scope text, p_org uuid, p_options text[],
  p_required boolean, p_sort integer, p_help text, p_active boolean, p_reason text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := p_id; v_old core.field_definitions%rowtype;
  v_key text := lower(btrim(coalesce(p_key, ''))); v_scope text := coalesce(p_scope, 'public');
  -- Choices keep the order they were typed in; blanks and repeats are left out.
  v_options jsonb := coalesce((
    select jsonb_agg(c.choice order by c.place)
      from (select regexp_replace(o, '^\s+|\s+$', '', 'g') as choice, min(n) as place from unnest(p_options) with ordinality u(o, n) group by 1) c
     where c.choice <> ''), '[]'::jsonb);
begin
  if (select auth.uid()) is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_id is not null then
    select * into v_old from core.field_definitions d where d.id = p_id;
    if not found then raise exception 'HG_FIELD: that field no longer exists' using errcode = '22023'; end if;
    if v_old.scope_org_uuid is distinct from p_org or v_old.target_entity_type <> p_entity then
      raise exception 'HG_FIELD: a field stays on the record type and page it was made for' using errcode = '22023';
    end if;
    if v_old.field_type <> p_type and exists (select 1 from core.field_values v where v.field_id = p_id) then
      raise exception 'HG_FIELD: this field has answers, so its type is fixed. Add a new field instead' using errcode = '22023';
    end if;
  end if;
  if not horsegpt.is_admin() and (p_org is null or not core.can_edit_thing(p_org)) then
    raise exception 'Only an admin or the page owner can add this field' using errcode = '42501';
  end if;
  if v_key !~ '^[a-z][a-z0-9_]{1,59}$' then
    raise exception 'HG_FIELD: use a short key with letters, numbers and underscores' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_label, ''))) not between 1 and 80 then
    raise exception 'HG_FIELD: give the field a label of up to 80 letters' using errcode = '22023';
  end if;
  if v_scope not in ('public', 'members', 'owner_only') then
    raise exception 'HG_FIELD: visibility is public, members or owner_only' using errcode = '22023';
  end if;
  if p_type = 'select' and jsonb_array_length(v_options) < 2 then
    raise exception 'HG_FIELD: a pick list needs at least 2 choices' using errcode = '22023';
  end if;
  if v_id is null then
    insert into core.field_definitions
      (target_entity_type, scope_org_uuid, field_key, label, field_type, visibility_scope, options_json, required_for_entry, sort_order, help_text, active)
    values (p_entity, p_org, v_key, btrim(p_label), p_type, v_scope, v_options, coalesce(p_required, false), coalesce(p_sort, 100),
            nullif(btrim(coalesce(p_help, '')), ''), coalesce(p_active, true))
    returning id into v_id;
  else
    update core.field_definitions
       set label = btrim(p_label), field_type = p_type, visibility_scope = v_scope, options_json = v_options,
           required_for_entry = coalesce(p_required, false), sort_order = coalesce(p_sort, 100),
           help_text = nullif(btrim(coalesce(p_help, '')), ''), active = coalesce(p_active, true)
     where id = v_id;
  end if;
  perform horsegpt.audit_write('field.define', 'field_definition', v_id::text, to_jsonb(v_old),
    (select to_jsonb(d) from core.field_definitions d where d.id = v_id), coalesce(p_reason, 'save field'));
  return v_id;
end $$;

-- The earlier door stays for old callers, with the same checks.
create or replace function horsegpt.field_definition_save(
  p_entity text, p_key text, p_label text, p_type text, p_scope text, p_org uuid, p_reason text
) returns uuid language sql security definer set search_path = '' as $$
  select horsegpt.field_definition_upsert(null, p_entity, p_key, p_label, p_type, p_scope, p_org, null, false, null, null, true, p_reason);
$$;

create or replace function horsegpt.field_value_save(
  p_entity uuid, p_field uuid, p_value text, p_reason text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid; v_def core.field_definitions%rowtype; v_type text;
  v_value text := nullif(btrim(coalesce(p_value, '')), '');
begin
  if (select auth.uid()) is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not core.can_edit_thing(p_entity) then
    raise exception 'Only the owner or an admin can change these details' using errcode = '42501';
  end if;
  select * into v_def from core.field_definitions d where d.id = p_field and d.active;
  if not found then raise exception 'HG_FIELD: that field is switched off' using errcode = '22023'; end if;
  select t.entity_type into v_type from ident.things t where t.thing_uuid = p_entity;
  if v_type is distinct from v_def.target_entity_type then
    raise exception 'HG_FIELD: that field belongs to another kind of record' using errcode = '22023';
  end if;
  if v_value is null then
    if v_def.required_for_entry then raise exception 'HG_FIELD: % is required', v_def.label using errcode = '22023'; end if;
    delete from core.field_values where entity_uuid = p_entity and field_id = p_field returning id into v_id;
    delete from ident.source_ids
     where thing_uuid = p_entity and system = v_def.field_key and method = 'metafield' and v_def.field_type = 'id_number';
  else
    if char_length(v_value) > 2000 then raise exception 'HG_FIELD: % is too long', v_def.label using errcode = '22023'; end if;
    if (v_def.field_type = 'number' and v_value !~ '^-?[0-9]{1,15}([.][0-9]{1,6})?$')
       or (v_def.field_type = 'date' and not pg_catalog.pg_input_is_valid(v_value, 'date'))
       or (v_def.field_type = 'boolean' and v_value not in ('yes', 'no'))
       or (v_def.field_type = 'url' and v_value !~* '^https?://[^[:space:]]+$')
       or (v_def.field_type = 'select' and not v_def.options_json ? v_value)
       or (v_def.validation_regex is not null and v_value !~ v_def.validation_regex) then
      raise exception 'HG_FIELD: check the answer for %', v_def.label using errcode = '22023';
    end if;
    insert into core.field_values (entity_uuid, field_id, value_text)
    values (p_entity, p_field, v_value)
    on conflict (entity_uuid, field_id) do update set value_text = excluded.value_text, verified = false, updated_at = now()
    returning id into v_id;
  end if;
  perform horsegpt.audit_write('field.value', 'field_value', coalesce(v_id, p_field)::text, null,
    jsonb_build_object('entity', p_entity, 'field', p_field, 'cleared', v_value is null), coalesce(p_reason, 'save value'));
  return v_id;
end $$;

create or replace function core.sync_id_number()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_def core.field_definitions%rowtype; v_kind text;
begin
  select * into v_def from core.field_definitions d where d.id = new.field_id;
  if v_def.field_type = 'id_number' and nullif(btrim(new.value_text), '') is not null then
    select t.entity_type into v_kind from ident.things t where t.thing_uuid = new.entity_uuid;
    delete from ident.source_ids
     where thing_uuid = new.entity_uuid and system = v_def.field_key and method = 'metafield' and source_key <> btrim(new.value_text);
    insert into ident.source_ids (kind, system, source_key, thing_uuid, key_type, method, score)
    values (coalesce(v_kind, 'animal'), v_def.field_key, btrim(new.value_text), new.entity_uuid, 'id', 'metafield', 1)
    on conflict (kind, system, source_key, thing_uuid) do nothing;
  end if;
  return new;
end $$;

revoke all on function horsegpt.field_definition_upsert(uuid, text, text, text, text, text, uuid, text[], boolean, integer, text, boolean, text) from public, anon;
grant execute on function horsegpt.field_definition_upsert(uuid, text, text, text, text, text, uuid, text[], boolean, integer, text, boolean, text) to authenticated;
