-- Puts back exactly what part 7 removed (same ids and row UUIDs, from its backups), after removing what the
-- rerun made for those same source rows: their links, values, keys, and the places that are left empty
-- (with those places' review rows and open asks). Asks people already answered stay.
do $$
declare cols text;
begin
  if to_regclass('records.bak_20261219_townless_links') is null then
    raise exception 'backups from part 7 are missing; nothing to put back';
  end if;

  create temp table rerun_places on commit drop as
    select distinct l.place_id from records.place_links l
    join records.bak_20261219_townless_links b on b.src_table = l.src_table and b.ref = l.ref;

  delete from records.field_values v using records.bak_20261219_townless_links b
   where b.src_table = v.src_table and b.ref = v.ref and v.entity_kind = 'place';
  delete from records.place_links l using records.bak_20261219_townless_links b
   where b.src_table = l.src_table and b.ref = l.ref;
  delete from records.place_keys k using records.bak_20261219_townless_keys b where b.key = k.key;

  -- Restore every column the backup and the live table share (ids and row UUIDs included).
  select string_agg(quote_ident(c.column_name), ', ' order by c.ordinal_position) into cols
  from information_schema.columns c where c.table_schema = 'records' and c.table_name = 'place_keys'
   and exists (select 1 from information_schema.columns b where b.table_schema = 'records'
               and b.table_name = 'bak_20261219_townless_keys' and b.column_name = c.column_name);
  execute format('insert into records.place_keys (%s) select %s from records.bak_20261219_townless_keys on conflict do nothing', cols, cols);
  select string_agg(quote_ident(c.column_name), ', ' order by c.ordinal_position) into cols
  from information_schema.columns c where c.table_schema = 'records' and c.table_name = 'place_links'
   and exists (select 1 from information_schema.columns b where b.table_schema = 'records'
               and b.table_name = 'bak_20261219_townless_links' and b.column_name = c.column_name);
  execute format('insert into records.place_links (%s) select %s from records.bak_20261219_townless_links on conflict do nothing', cols, cols);
  select string_agg(quote_ident(c.column_name), ', ' order by c.ordinal_position) into cols
  from information_schema.columns c where c.table_schema = 'records' and c.table_name = 'field_values'
   and exists (select 1 from information_schema.columns b where b.table_schema = 'records'
               and b.table_name = 'bak_20261219_townless_values' and b.column_name = c.column_name);
  execute format('insert into records.field_values (%s) overriding system value select %s from records.bak_20261219_townless_values on conflict do nothing', cols, cols);

  -- Places the rerun made that nothing points at any more.
  create temp table empty_places on commit drop as
    select p.place_id from rerun_places p
    where not exists (select 1 from records.place_links l where l.place_id = p.place_id)
      and not exists (select 1 from records.place_keys k where k.place_id = p.place_id)
      and not exists (select 1 from records.field_values v where v.entity_kind = 'place' and v.entity_id = p.place_id)
      and not exists (select 1 from records.places c where c.merged_into = p.place_id);
  delete from records.place_merge_review m using empty_places e where e.place_id in (m.place_a, m.place_b);
  delete from records.asks a using empty_places e
   where a.entity_kind = 'place' and a.entity_ref = e.place_id::text and a.status <> 'answered';
  delete from records.places p using empty_places e where p.id = e.place_id
   and not exists (select 1 from records.asks a where a.entity_kind = 'place' and a.entity_ref = p.id::text);
end $$;
select records.refresh_asks();
