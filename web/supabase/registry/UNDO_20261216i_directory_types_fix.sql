-- UNDO for 20261216i_directory_types_fix.sql: puts types, disciplines, breeds, services back from the backup taken
-- at the start of 20261216i, removes the website_dead marker and restores the old listing-page function.
-- Run from the MacBook: ~/roping_load/pg.sh -1 -f UNDO_20261216i_directory_types_fix.sql
set statement_timeout = '25min';

update horsegpt_read.businesses b
   set main_type = k.main_type, type_tags = k.type_tags, type_basis = k.type_basis,
       disciplines = k.disciplines, breeds = k.breeds, services = k.services
  from horsegpt_read.businesses_bak_20261216i k where k.listing_id = b.listing_id;

update horsegpt_read.listing_type l
   set main_type = k.main_type, type_tags = k.type_tags, type_basis = k.type_basis, type_score = k.type_score, typed_at = k.typed_at
  from horsegpt_read.listing_type_bak_20261216i k where k.listing_id = l.listing_id;

drop function public.horsegpt_business_get(text, text);
create function public.horsegpt_business_get(p_key text, p_slug text)
 returns table(listing_id text, slug text, name text, type_label text, page_kind text, disciplines text[], city text, state text, website text, phones text[], emails text[], address text, hours text, links jsonb, description text, listing_group text, google_rating numeric, google_reviews integer, closed boolean, google_as_of date, services text[], people jsonb, lat double precision, lng double precision, geo_precision text, main_type text, type_tags text[], breeds text[])
 language plpgsql stable security definer set search_path to ''
as $function$
declare v_id text;
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  v_id := horsegpt_read.resolve_listing(p_slug);
  return query
    select b.listing_id, b.slug, b.name, b.type_label, b.page_kind, b.disciplines, b.city, b.state, b.website,
           b.phones, b.emails, b.address, b.hours, b.links, b.description, b.listing_group,
           b.google_rating, b.google_reviews, b.closed,
           (select g.as_of from horsegpt_read.listing_google g where g.listing_id = b.listing_id),
           b.services,
           coalesce((select jsonb_agg(jsonb_build_object('name', p.nm, 'role', p.role) order by p.nm)
             from (select distinct on (lower(btrim(bp.person_name)))
                          left(btrim(bp.person_name), 80) nm,
                          left(initcap(replace(coalesce(nullif(bp.role_norm, ''), nullif(bp.role_title, ''), 'staff'), '_', ' ')), 60) role
                     from raw.business_people bp
                    where (bp.business_source_id = b.listing_id
                           or bp.business_source_id in (select m.dup_id from horsegpt_read.listing_merge m where m.keep_id = b.listing_id))
                      and char_length(btrim(coalesce(bp.person_name, ''))) between 3 and 80
                    order by lower(btrim(bp.person_name))
                    limit 12) p), '[]'::jsonb),
           b.lat, b.lng, b.geo_precision, b.main_type, b.type_tags, b.breeds
    from horsegpt_read.businesses b
    where not b.hidden and b.listing_id = v_id
    limit 1;
end $function$;
revoke all on function public.horsegpt_business_get(text, text) from public;
grant execute on function public.horsegpt_business_get(text, text) to anon, service_role;

-- website_dead is kept as an archived marker column (not dropped); nothing reads it after this undo.
update horsegpt_read.businesses set website_dead = false where website_dead;
