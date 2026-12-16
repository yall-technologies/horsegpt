-- UNDO for 20261216j_directory_non_horse_other.sql: puts back the old type, tags, services, disciplines and breeds
-- of every moved listing (from horsegpt_read.fix_20261216j), then drops the log. Backups *_bak_20261216j are kept.
update horsegpt_read.businesses b
   set main_type = f.old_main_type, type_tags = f.old_type_tags, type_basis = f.old_type_basis,
       services = f.old_services, disciplines = f.old_disciplines, breeds = f.old_breeds
  from horsegpt_read.fix_20261216j f where f.listing_id = b.listing_id;
update horsegpt_read.listing_type l
   set main_type = k.main_type, type_tags = k.type_tags, type_basis = k.type_basis, type_score = k.type_score, typed_at = k.typed_at
  from horsegpt_read.listing_type_bak_20261216j k, horsegpt_read.fix_20261216j f
 where k.listing_id = l.listing_id and f.listing_id = l.listing_id;
drop table horsegpt_read.fix_20261216j;
