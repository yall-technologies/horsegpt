-- Undo for 20261219_ident_1 to _8 (whole UUID layer). Run only with Kinnon's yes: step 1 drops columns.
-- Runs as one block, so either everything below happens or nothing does. Undo this before UNDO_20261219_records.
do $$
declare r record; col_n int := 0;
begin
  -- Step 1: drop every row_uuid column the backfill added (its unique index goes with it). Tables whose
  -- own primary key was already a UUID ('has uuid key') are left alone.
  for r in select schema_name, table_name, row_uuid_column from ident.tables
           where row_uuid_state in ('column added', 'filling', 'filled', 'indexed') and row_uuid_column is not null loop
    if to_regclass(format('%I.%I', r.schema_name, r.table_name)) is not null then
      execute format('alter table %I.%I drop column if exists %I', r.schema_name, r.table_name, r.row_uuid_column);
      col_n := col_n + 1;
    end if;
  end loop;
  raise notice 'row_uuid columns dropped: %', col_n;

  -- Step 2: review rows ident wrote into pipeline.match_candidates. Rows ident_7 closed by registration
  -- number go back to review first; then the rows ident made itself are removed.
  update pipeline.match_candidates set status = 'review', reviewed_by = null, reviewed_at = null
   where reviewed_by = 'registration number';
  delete from pipeline.match_candidates
   where method in ('same name and same town (PRCA sheet rule)', 'same name, other town (flag only)',
                    'candidate score (name, rider, state, year)',
                    'top candidate score (suggested until the line is proven)');

  -- Step 3: settings ident added to records.settings (candidate weights, person pair scores).
  delete from records.settings where key like 'cand\_%' or key like 'person\_%';

  -- Step 4: the ident schema (dictionary, things, source ids, conflicts, candidates, waiting lists).
  drop schema if exists ident cascade;
end $$;

-- Step 5: put back the change-log functions as they were before ident_2.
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
