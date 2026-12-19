-- Puts the SGP score links back from part 9's backup and takes back the suggestions and waiting rows it added
-- (only rows part 9 added: its own method, still in review; rows that were already on the list were never
-- changed by part 9, and suggestions someone already accepted or rejected stay as they are).
do $$
begin
  if to_regclass('ident.bak_20261219_sgp_score_links') is null then
    raise exception 'backup from part 9 is missing; nothing to put back';
  end if;
end $$;
do $$
declare cols text;
begin  -- every column the backup and the live table share, row UUIDs included
  select string_agg(quote_ident(c.column_name), ', ' order by c.ordinal_position) into cols
  from information_schema.columns c where c.table_schema = 'ident' and c.table_name = 'source_ids'
   and exists (select 1 from information_schema.columns b where b.table_schema = 'ident'
               and b.table_name = 'bak_20261219_sgp_score_links' and b.column_name = c.column_name);
  execute format('insert into ident.source_ids (%s) select %s from ident.bak_20261219_sgp_score_links on conflict do nothing', cols, cols);
end $$;
delete from pipeline.match_candidates m using ident.bak_20261219_sgp_score_links b
 where m.kind = 'horse' and m.left_ref = 'sgp_horse:' || b.source_key and m.right_ref = b.thing_uuid::text
   and m.method = 'top candidate score (suggested until the line is proven)' and m.status = 'review';
delete from ident.source_waiting w using ident.bak_20261219_sgp_score_links b
 where w.kind = 'horse' and w.system = 'sgp_horse' and w.source_key = b.source_key
   and w.reason = 'top score suggested, not linked: waits for review';
