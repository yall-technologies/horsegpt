-- Undo for 20261219_ident_1..4. Run only with Kinnon's yes: step 2 drops columns.
-- Step 1 (row UUID columns): print the drops for every table the backfill gave a row_uuid column, then run them.
select format('alter table %I.%I drop column if exists %I;', schema_name, table_name, row_uuid_column)
from ident.tables where row_uuid_state in ('column added', 'filling', 'filled', 'indexed');
-- Step 2: remove the candidate weights and the ident schema (dictionary, things, source ids, conflicts).
delete from records.settings where key like 'cand\_%';
drop schema if exists ident cascade;
-- Step 3: put back the change-log functions as they were before step 2 of the change.
create or replace function equine_db.audit()
 returns trigger language plpgsql security definer set search_path to 'equine_db' as $function$
begin
  insert into equine_db.audit_log(table_name,row_pk,action,old_row,new_row)
  values (tg_table_name, coalesce((to_jsonb(new)->>'id'),(to_jsonb(old)->>'id')), tg_op,
          case when tg_op <> 'INSERT' then to_jsonb(old) end, case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end $function$;
create or replace function records.log_change() returns trigger language plpgsql as $$
begin
  insert into records.rule_log (table_name, row_key, old_row, new_row, changed_by)
  values (tg_table_name, coalesce(to_jsonb(new), to_jsonb(old))::text, to_jsonb(old), to_jsonb(new),
          coalesce((to_jsonb(new) ->> 'updated_by'), current_user));
  return coalesce(new, old);
end $$;
