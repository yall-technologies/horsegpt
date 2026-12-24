-- What the federal carrier lists say about a member's USDOT number, for the hauling board. Additive. Changes no member data.
-- Undo: supabase/undo/UNDO_20261224142000_horsegpt_hauler_check.sql
-- Only the server writes a record, after reading the lists itself. Other members see one only when the number was proven to be that member's.
create table if not exists horsegpt.hauler_records (
  row_uuid uuid not null unique default gen_random_uuid(),
  user_id uuid primary key references auth.users(id) on delete cascade,
  usdot_number text not null check (usdot_number ~ '^[1-9][0-9]{0,7}$'),
  legal_name text not null check (char_length(legal_name) between 1 and 200),
  base_state text check (base_state ~ '^[A-Z]{2}$'),
  company_active boolean not null,
  for_hire boolean not null,
  insured_cents bigint not null check (insured_cents >= 0),
  required_cents bigint not null check (required_cents >= 0),
  proven boolean not null,
  checked_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
comment on column horsegpt.hauler_records.proven is 'The phone or email the member confirmed with us is the one on the federal record';
alter table horsegpt.hauler_records enable row level security;
alter table horsegpt.hauler_records force row level security;
drop policy if exists hauler_records_read on horsegpt.hauler_records;
create policy hauler_records_read on horsegpt.hauler_records for select to authenticated
  using (user_id = (select auth.uid()) or horsegpt.is_admin() or (proven and horsegpt.is_member() and horsegpt.test_row_visible(user_id) and not horsegpt.blocked_either(user_id)));
drop policy if exists hauler_records_remove on horsegpt.hauler_records;
create policy hauler_records_remove on horsegpt.hauler_records for delete to authenticated using (user_id = (select auth.uid()));
revoke all on horsegpt.hauler_records from public, anon, authenticated;
grant select, delete on horsegpt.hauler_records to authenticated;
grant select, insert, update, delete on horsegpt.hauler_records to service_role;

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('hauler_check_days', '7'::jsonb, false, true, 'A hauler''s federal record is read again when it is older than this. 0 stops the automatic re-reading.', 'integer', 0, 90, null, false, 'Hauler record re-checked after', 'Travel', 'days'),
  ('hauler_company_list', '"az4n-8mr2"'::jsonb, false, true, 'The federal company list on data.transportation.gov (Company Census File).', 'text', null, null, 9, false, 'Federal company list', 'Travel', null),
  ('hauler_permission_list', '"inys-ebih"'::jsonb, false, true, 'The federal list of hauling permissions and insurance on data.transportation.gov (Motus Carrier).', 'text', null, null, 9, false, 'Federal permission and insurance list', 'Travel', null)
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'travel-hauling', s.category, s.value_kind,
       case when s.value_kind = 'integer' then jsonb_build_object('min', s.min_value, 'max', s.max_value) else jsonb_build_object('max_length', s.max_length) end,
       s.unit, s.label, s.description, 'medium'
  from horsegpt.system_settings s where s.key in ('hauler_check_days', 'hauler_company_list', 'hauler_permission_list')
on conflict (key) do nothing;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('hauler_records', 'row_uuid', '{user_id}', 'document_artifact', 'hauler_record', null, 'legal_name', 'user_id', 'belongs_to', true, true, 'Members'' federal hauling records, made a node when first looked up')
on conflict (home_table) do nothing;
drop trigger if exists hauler_records_node on horsegpt.hauler_records;
create trigger hauler_records_node after delete on horsegpt.hauler_records for each row execute function core.sync_node_trigger();
