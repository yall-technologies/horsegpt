-- UNDO for 20261216h_directory_types_v2.sql: puts types, disciplines and services back to how 20261216g left them.
set statement_timeout = '25min';
update horsegpt_read.businesses b
   set main_type = k.main_type, type_tags = k.type_tags, type_basis = k.type_basis, disciplines = k.disciplines, services = k.services
  from horsegpt_read.businesses_bak_20261216h k where k.listing_id = b.listing_id;
update horsegpt_read.listing_type l
   set main_type = k.main_type, type_tags = k.type_tags, type_basis = k.type_basis, type_score = k.type_score, typed_at = k.typed_at
  from horsegpt_read.listing_type_bak_20261216h k where k.listing_id = l.listing_id;
drop table if exists horsegpt_read.listing_site;
-- backups stay until Kinnon says they can go
