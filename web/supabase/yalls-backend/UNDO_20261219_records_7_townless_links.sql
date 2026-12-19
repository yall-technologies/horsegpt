-- Puts back the town-less links, values and keys part 7 removed (from its backups), after removing what the
-- rerun made for those same source rows. Asks stay as they are.
do $$
begin
  if to_regclass('records.bak_20261219_townless_links') is null then
    raise exception 'backups from part 7 are missing; nothing to put back';
  end if;
end $$;
delete from records.field_values v using records.bak_20261219_townless_links b
 where b.src_table = v.src_table and b.ref = v.ref and v.entity_kind = 'place';
delete from records.place_links l using records.bak_20261219_townless_links b
 where b.src_table = l.src_table and b.ref = l.ref;
delete from records.place_keys k using records.bak_20261219_townless_keys b where b.key = k.key;
insert into records.place_keys (key, place_id, kind, created_at)
select key, place_id, kind, created_at from records.bak_20261219_townless_keys on conflict do nothing;
insert into records.place_links (src_table, ref, source, place_id, method, score, linked_at)
select src_table, ref, source, place_id, method, score, linked_at from records.bak_20261219_townless_links
on conflict do nothing;
insert into records.field_values (entity_kind, entity_id, field_key, value, value_key, source, src_table, ref,
                                  source_url, pulled_at, method, is_public_record, added_by, created_at)
select entity_kind, entity_id, field_key, value, value_key, source, src_table, ref, source_url, pulled_at, method,
       is_public_record, added_by, created_at from records.bak_20261219_townless_values
on conflict do nothing;
select records.refresh_asks();
