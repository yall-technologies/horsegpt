-- Data dictionary: every table and every column gets one UUID and a plain definition (Kinnon, Dec 19 18:44 UTC).
-- Add-only. Never touches mail, fleet_ops or yalls_id. Undo: UNDO_20261219_ident.sql
-- ident.refresh_dictionary() adds new tables and columns, keeps the UUIDs it already gave, and marks ones that
-- are gone (gone_at) instead of deleting them. Definitions start from the database comments; Admin Studio edits
-- them, and every edit is written to records.rule_log by the same trigger the field registry uses.

do $$ begin
  if to_regnamespace('records') is null then raise exception 'apply the records change files (PR 28) first'; end if;
end $$;

create schema if not exists ident;

create table ident.settings (
  key text primary key, value jsonb not null, note text,
  updated_by text not null default 'seed', updated_at timestamptz not null default now());

insert into ident.settings (key, value, note) values
  ('skip_schemas', '["pg_catalog","information_schema","pg_toast","auth","storage","realtime","supabase_functions",
    "extensions","vault","graphql","graphql_public","pgsodium","net","cron","supabase_migrations","pgbouncer",
    "_realtime","_analytics","mail","fleet_ops","yalls_id"]',
   'Schemas the dictionary and row UUIDs leave alone. mail, fleet_ops and yalls_id stay here unless Kinnon says yes.'),
  ('row_uuid_column', '"row_uuid"', 'Name of the added row UUID column.'),
  ('backfill_batch_pages', '400', 'Table pages filled per step by the backfill script (about 20,000 rows).'),
  ('backfill_pause_ms', '200', 'Pause between steps so pulls keep running.'),
  ('lock_wait_ms', '3000', 'How long adding a column may wait for a table lock before it gives up and retries later.');

create or replace function ident.skip(p_schema text) returns boolean language sql stable as $$
  select p_schema like 'pg\_%' or p_schema in (select jsonb_array_elements_text(value) from ident.settings where key = 'skip_schemas');
$$;

create table ident.tables (
  table_uuid uuid primary key default gen_random_uuid(),
  schema_name text not null, table_name text not null,
  kind text not null default 'table' check (kind in ('table', 'partitioned table', 'view', 'materialized view')),
  definition text, definition_source text not null default 'none' check (definition_source in ('none', 'db comment', 'admin', 'ai draft')),
  is_backup boolean not null default false,
  row_uuid_column text, row_uuid_state text not null default 'not started'
    check (row_uuid_state in ('not started', 'has uuid key', 'column added', 'filling', 'filled', 'indexed', 'skipped')),
  row_uuid_note text,
  first_seen timestamptz not null default now(), gone_at timestamptz,
  updated_by text not null default 'seed', updated_at timestamptz not null default now(),
  unique (schema_name, table_name));

create table ident.columns (
  column_uuid uuid primary key default gen_random_uuid(),
  table_uuid uuid not null references ident.tables (table_uuid),
  column_name text not null, data_type text not null, position integer,
  definition text, definition_source text not null default 'none' check (definition_source in ('none', 'db comment', 'admin', 'ai draft')),
  entity_kind text, field_key text,
  first_seen timestamptz not null default now(), gone_at timestamptz,
  updated_by text not null default 'seed', updated_at timestamptz not null default now(),
  unique (table_uuid, column_name),
  foreign key (entity_kind, field_key) references records.fields (entity_kind, field_key));

create index on ident.columns (entity_kind, field_key);

create or replace function ident.refresh_dictionary() returns jsonb language plpgsql as $$
declare n_t int; n_c int; n_gone int; n_field int;
begin
  insert into ident.tables (schema_name, table_name, kind, definition, definition_source, is_backup)
  select n.nspname, c.relname,
         case c.relkind when 'r' then 'table' when 'p' then 'partitioned table' when 'v' then 'view' else 'materialized view' end,
         obj_description(c.oid, 'pg_class'), case when obj_description(c.oid, 'pg_class') is null then 'none' else 'db comment' end,
         c.relname ~ '(^|_)bak(_|$)|_backup|_record_2'
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where c.relkind in ('r', 'p', 'v', 'm') and not c.relispartition and not ident.skip(n.nspname)
  on conflict (schema_name, table_name) do update set gone_at = null
    where ident.tables.gone_at is not null;
  get diagnostics n_t = row_count;

  insert into ident.columns (table_uuid, column_name, data_type, position, definition, definition_source)
  select t.table_uuid, a.attname, format_type(a.atttypid, a.atttypmod), a.attnum,
         col_description(c.oid, a.attnum), case when col_description(c.oid, a.attnum) is null then 'none' else 'db comment' end
  from ident.tables t
  join pg_namespace n on n.nspname = t.schema_name
  join pg_class c on c.relnamespace = n.oid and c.relname = t.table_name
  join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
  on conflict (table_uuid, column_name) do update set data_type = excluded.data_type, position = excluded.position, gone_at = null
    where ident.columns.data_type is distinct from excluded.data_type or ident.columns.gone_at is not null
       or ident.columns.position is distinct from excluded.position;
  get diagnostics n_c = row_count;

  update ident.tables t set gone_at = now()
  where gone_at is null and to_regclass(format('%I.%I', schema_name, table_name)) is null;
  get diagnostics n_gone = row_count;
  update ident.columns k set gone_at = now()
  from ident.tables t
  where t.table_uuid = k.table_uuid and k.gone_at is null
    and (t.gone_at is not null or not exists (
      select 1 from pg_attribute a where a.attrelid = to_regclass(format('%I.%I', t.schema_name, t.table_name))
        and a.attname = k.column_name and a.attnum > 0 and not a.attisdropped));

  -- Tie columns to the shared field list where the field registry already maps them.
  update ident.columns k set entity_kind = fs.entity_kind, field_key = fs.field_key
  from ident.tables t, records.field_sources fs
  where t.table_uuid = k.table_uuid and fs.source_table = t.schema_name || '.' || t.table_name
    and fs.source_column = k.column_name and k.field_key is null;
  get diagnostics n_field = row_count;

  return jsonb_build_object('tables_added_or_back', n_t, 'columns_added_or_changed', n_c,
                            'tables_gone', n_gone, 'columns_tied_to_fields', n_field);
end $$;

create trigger log_ident_settings after update or delete on ident.settings for each row execute function records.log_change();
create trigger log_def_change after update of definition, entity_kind, field_key on ident.columns
  for each row when (new.updated_by <> 'seed') execute function records.log_change();
create trigger log_def_change after update of definition on ident.tables
  for each row when (new.updated_by <> 'seed') execute function records.log_change();

create or replace view ident.dictionary as
select t.table_uuid, t.schema_name || '.' || t.table_name as table_full_name, t.kind, t.definition as table_definition,
       k.column_uuid, k.column_name, k.data_type, k.position, k.definition as column_definition,
       k.entity_kind, k.field_key, f.label as shared_field_label, t.row_uuid_state
from ident.tables t join ident.columns k on k.table_uuid = t.table_uuid
left join records.fields f on f.entity_kind = k.entity_kind and f.field_key = k.field_key
where t.gone_at is null and k.gone_at is null;

select ident.refresh_dictionary();
