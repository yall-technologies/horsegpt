-- Row UUIDs: every row in every table gets its own UUID (Kinnon, Dec 19 18:44 UTC). Add-only.
-- A table whose key is already a UUID keeps it (state 'has uuid key'); every other table gets a row_uuid column.
-- Adding the column is instant (no default first, so Postgres does not rewrite the table), then the default is set
-- so new rows get one, then scripts/loaders/ident/row_uuid_backfill.py fills old rows in small steps with a vacuum
-- between steps, and finally builds a unique index without locking the table. Never touches mail, fleet_ops, yalls_id.
-- Undo: UNDO_20261219_ident.sql (lists the column drops; run only with Kinnon's yes).

alter table ident.tables add column if not exists fill_next_page bigint not null default 0;

-- Filling a UUID is not a data change, so the change logs skip an update whose only difference is the row UUID.
-- Without this, equine_db's audit trigger would copy about 2.8 million whole rows into equine_db.audit_log.
create or replace function equine_db.audit()
 returns trigger language plpgsql security definer set search_path to 'equine_db' as $function$
begin
  if tg_op = 'UPDATE' and (to_jsonb(new) - 'row_uuid') = (to_jsonb(old) - 'row_uuid') then return new; end if;
  insert into equine_db.audit_log(table_name,row_pk,action,old_row,new_row)
  values (tg_table_name, coalesce((to_jsonb(new)->>'id'),(to_jsonb(old)->>'id')), tg_op,
          case when tg_op <> 'INSERT' then to_jsonb(old) end, case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end $function$;

create or replace function records.log_change() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and (to_jsonb(new) - 'row_uuid') = (to_jsonb(old) - 'row_uuid') then return new; end if;
  insert into records.rule_log (table_name, row_key, old_row, new_row, changed_by)
  values (tg_table_name, coalesce(to_jsonb(new), to_jsonb(old))::text, to_jsonb(old), to_jsonb(new),
          coalesce((to_jsonb(new) ->> 'updated_by'), current_user));
  return coalesce(new, old);
end $$;

insert into ident.settings (key, value, note) values
  ('trigger_ok_functions', '["equine_db.audit", "records.log_change"]',
   'Row update triggers known to ignore a UUID-only update. A table with any other row update trigger is skipped and listed for review.')
on conflict (key) do nothing;

create or replace function ident.row_uuid_col() returns text language sql stable as $$
  select value #>> '{}' from ident.settings where key = 'row_uuid_column';
$$;

-- Marks tables that already have a UUID primary key, so they are not given a second id.
create or replace function ident.mark_uuid_keys() returns integer language plpgsql as $$
declare n int;
begin
  update ident.tables t set row_uuid_column = a.attname, row_uuid_state = 'has uuid key', updated_at = now()
  from pg_index i
  join pg_attribute a on a.attrelid = i.indrelid and a.attnum = i.indkey[0]
  where i.indrelid = to_regclass(format('%I.%I', t.schema_name, t.table_name)) and i.indisprimary
    and i.indnatts = 1 and a.atttypid = 'uuid'::regtype
    and t.kind in ('table', 'partitioned table') and t.row_uuid_state = 'not started';
  get diagnostics n = row_count;
  return n;
end $$;

-- Step 1 for one table: add the column and its default. Gives up quickly if a pull holds the table.
create or replace function ident.add_row_uuid(p_table uuid) returns text language plpgsql as $$
declare t ident.tables; col text := ident.row_uuid_col(); wait_ms int;
begin
  select * into t from ident.tables where table_uuid = p_table for update;
  if t.kind not in ('table', 'partitioned table') or t.gone_at is not null then return 'not a live table'; end if;
  if ident.skip(t.schema_name) then return 'skipped schema'; end if;
  if t.row_uuid_state <> 'not started' then return t.row_uuid_state; end if;
  if exists (select 1 from pg_trigger g where g.tgrelid = to_regclass(format('%I.%I', t.schema_name, t.table_name))
               and not g.tgisinternal and (g.tgtype & 1) = 1 and (g.tgtype & 16) = 16
               and g.tgfoid::regproc::text not in (select jsonb_array_elements_text(value) from ident.settings where key = 'trigger_ok_functions')) then
    update ident.tables set row_uuid_state = 'skipped', row_uuid_note = 'has a row update trigger that would fire for every row; review first'
    where table_uuid = p_table;
    return 'skipped';
  end if;
  select (value #>> '{}')::int into wait_ms from ident.settings where key = 'lock_wait_ms';
  perform set_config('lock_timeout', wait_ms || 'ms', true);
  execute format('alter table %I.%I add column if not exists %I uuid', t.schema_name, t.table_name, col);
  execute format('alter table %I.%I alter column %I set default gen_random_uuid()', t.schema_name, t.table_name, col);
  execute format('comment on column %I.%I.%I is %L', t.schema_name, t.table_name, col,
                 'This row''s own UUID. Never changes and is never reused. Added Dec 19 2026.');
  update ident.tables set row_uuid_column = col, row_uuid_state = 'column added', updated_at = now()
  where table_uuid = p_table;
  return 'column added';
exception when lock_not_available then
  return 'busy, try later';
end $$;

-- Step 2, called many times: fill the next block of table pages (a TID range scan, so each step reads only its
-- own pages). Past the last page it sweeps any row still without a UUID. Returns rows filled; 0 means done.
create or replace function ident.fill_row_uuid(p_table uuid, p_pages int) returns integer language plpgsql as $$
declare t ident.tables; n int; last_page bigint; rel regclass;
begin
  select * into t from ident.tables where table_uuid = p_table;
  if t.row_uuid_state not in ('column added', 'filling') then return 0; end if;
  rel := to_regclass(format('%I.%I', t.schema_name, t.table_name));
  last_page := pg_relation_size(rel) / current_setting('block_size')::int;
  if t.fill_next_page <= last_page then
    execute format('update %1$I.%2$I set %3$I = gen_random_uuid() where ctid >= %4$L::tid and ctid < %5$L::tid and %3$I is null',
                   t.schema_name, t.table_name, t.row_uuid_column,
                   format('(%s,0)', t.fill_next_page), format('(%s,0)', t.fill_next_page + p_pages));
    get diagnostics n = row_count;
    update ident.tables set fill_next_page = fill_next_page + p_pages, row_uuid_state = 'filling', updated_at = now()
    where table_uuid = p_table;
    return greatest(n, 1);
  end if;
  execute format('update %1$I.%2$I set %3$I = gen_random_uuid() where ctid = any (array(
                    select ctid from %1$I.%2$I where %3$I is null limit 50000))',
                 t.schema_name, t.table_name, t.row_uuid_column);
  get diagnostics n = row_count;
  update ident.tables set row_uuid_state = case when n = 0 then 'filled' else 'filling' end, updated_at = now()
  where table_uuid = p_table;
  return n;
end $$;

create or replace view ident.row_uuid_progress as
select t.row_uuid_state, count(*) as tables, sum(greatest(c.reltuples, 0))::bigint as rows_estimate
from ident.tables t
left join pg_class c on c.oid = to_regclass(format('%I.%I', t.schema_name, t.table_name))
where t.kind in ('table', 'partitioned table') and t.gone_at is null
group by 1;

select ident.mark_uuid_keys();
