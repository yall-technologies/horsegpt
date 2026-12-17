-- UNDO for 20261216g_directory_types.sql (yalls-backend). Run with ~/roping_load/pg.sh -1 -f UNDO_20261216g_directory_types.sql
set statement_timeout = '25min';

-- services back to what they were before (only the rows step 3 changed)
update horsegpt_read.businesses b set services = k.services
  from horsegpt_read.businesses_bak_20261216g k
 where k.listing_id = b.listing_id and k.services is distinct from b.services;

-- lookups back to the 20261216e versions: drop the new ones, then re-run the function section of
-- 20261216e_directory_map_admin.sql (search, map, get) and the facets function from 20261216c_directory_enrich.sql.
drop function if exists public.horsegpt_business_search(text, text, text, text, text, integer, integer, text, text, text, boolean, double precision, double precision, double precision, text);
drop function if exists public.horsegpt_business_map(text, double precision, double precision, double precision, double precision, text, text, text, text, text, boolean, integer, text);
drop function if exists public.horsegpt_business_get(text, text);

alter table horsegpt_read.businesses drop column if exists main_type, drop column if exists type_tags, drop column if exists type_basis;
drop table if exists horsegpt_read.listing_type;
-- keep horsegpt_read.businesses_bak_20261216g until Kinnon says it can go (archive, don't delete)
