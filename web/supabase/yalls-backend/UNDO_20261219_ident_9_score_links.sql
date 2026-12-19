-- Puts the SGP score links back from part 9's backup and takes back the suggestions and waiting rows it added
-- (suggestions someone already accepted or rejected stay as they are).
do $$
begin
  if to_regclass('ident.bak_20261219_sgp_score_links') is null then
    raise exception 'backup from part 9 is missing; nothing to put back';
  end if;
end $$;
insert into ident.source_ids (kind, system, source_key, thing_uuid, key_type, method, score, created_at)
select kind, system, source_key, thing_uuid, key_type, method, score, created_at from ident.bak_20261219_sgp_score_links
on conflict do nothing;
delete from pipeline.match_candidates m using ident.bak_20261219_sgp_score_links b
 where m.kind = 'horse' and m.left_ref = 'sgp_horse:' || b.source_key and m.right_ref = b.thing_uuid::text
   and m.method = 'top candidate score (suggested until the line is proven)' and m.status = 'review';
delete from ident.source_waiting w using ident.bak_20261219_sgp_score_links b
 where w.kind = 'horse' and w.system = 'sgp_horse' and w.source_key = b.source_key
   and w.reason = 'top score suggested, not linked: waits for review';
