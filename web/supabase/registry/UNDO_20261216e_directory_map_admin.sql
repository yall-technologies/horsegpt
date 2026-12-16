-- UNDO for 20261216e_directory_map_admin.sql (yalls-backend). Run: ~/roping_load/pg.sh -1 -f UNDO_20261216e_directory_map_admin.sql
-- Listing edits/hides/merges made with the admin tools are in horsegpt_read.listing_admin_log (before/after);
-- this undo puts every listing back exactly as it was before step 3 from horsegpt_read.businesses_bak_20261216e.
set statement_timeout = '25min';
drop function if exists public.horsegpt_business_admin_find(text, text, text, integer, integer);
drop function if exists public.horsegpt_business_admin_get(text, text);
drop function if exists public.horsegpt_business_admin_edit(text, text, text, jsonb, text);
drop function if exists public.horsegpt_business_admin_hide(text, text, text, boolean, text);
drop function if exists public.horsegpt_business_admin_merge(text, text, text, text, text);
drop function if exists public.horsegpt_business_admin_split(text, text, text, text);
drop function if exists public.horsegpt_business_admin_stats(text);
drop function if exists public.horsegpt_business_map(text, double precision, double precision, double precision, double precision, text, text, text, text, text, boolean, integer);
drop function public.horsegpt_business_search(text, text, text, text, text, integer, integer, text, text, text, boolean, double precision, double precision, double precision);
create function public.horsegpt_business_search(p_key text, p_q text DEFAULT NULL::text, p_state text DEFAULT NULL::text, p_kind text DEFAULT NULL::text, p_discipline text DEFAULT NULL::text, p_limit integer DEFAULT 25, p_offset integer DEFAULT 0, p_group text DEFAULT NULL::text, p_service text DEFAULT NULL::text, p_sort text DEFAULT NULL::text, p_open_only boolean DEFAULT false)
 RETURNS TABLE(listing_id text, slug text, name text, type_label text, page_kind text, disciplines text[], city text, state text, website text, phone text, listing_group text, google_rating numeric, google_reviews integer, closed boolean, services text[], total bigint)
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
declare v_q text := nullif(lower(replace(replace(btrim(coalesce(p_q, '')), '%', ''), '_', '')), '');
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    select b.listing_id, b.slug, b.name, b.type_label, b.page_kind, b.disciplines, b.city, b.state, b.website,
           b.phones[1], b.listing_group, b.google_rating, b.google_reviews, b.closed, b.services, count(*) over ()
    from horsegpt_read.businesses b
    where not b.hidden
      and (v_q is null or lower(b.name) like '%' || v_q || '%' or lower(coalesce(b.city, '')) = v_q)
      and (p_state is null or b.state = upper(p_state))
      and (p_kind is null or b.page_kind = p_kind)
      and (p_discipline is null or b.disciplines @> array[p_discipline])
      and (p_group is null or b.listing_group = p_group)
      and (p_service is null or b.services @> array[p_service])
      and (not coalesce(p_open_only, false) or not b.closed)
    order by
      case when p_sort = 'rating' then coalesce(b.google_rating, 0) * ln(2 + coalesce(b.google_reviews, 0)) end desc nulls last,
      b.closed, (b.listing_group = 'equine') desc,
      (v_q is not null and lower(b.name) = v_q) desc, (v_q is not null and lower(b.name) like v_q || '%') desc, b.name
    limit least(greatest(coalesce(p_limit, 25), 1), 50) offset least(greatest(coalesce(p_offset, 0), 0), 5000);
end $function$;
revoke all on function public.horsegpt_business_search(text, text, text, text, text, integer, integer, text, text, text, boolean) from public;
grant execute on function public.horsegpt_business_search(text, text, text, text, text, integer, integer, text, text, text, boolean) to anon, authenticated;
drop function public.horsegpt_business_get(text, text);
create function public.horsegpt_business_get(p_key text, p_slug text)
returns table(listing_id text, slug text, name text, type_label text, page_kind text, disciplines text[], city text, state text,
  website text, phones text[], emails text[], address text, hours text, links jsonb, description text, listing_group text,
  google_rating numeric, google_reviews integer, closed boolean, google_as_of date, services text[], people jsonb)
language plpgsql stable security definer set search_path to '' as $function$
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
                    limit 12) p), '[]'::jsonb)
    from horsegpt_read.businesses b
    where not b.hidden and b.listing_id = v_id
    limit 1;
end $function$;
revoke all on function public.horsegpt_business_get(text, text) from public;
grant execute on function public.horsegpt_business_get(text, text) to anon, authenticated;
-- listings back to the backup (restores hidden flags + merges undone by admin), merge log back
delete from horsegpt_read.listing_merge m where m.rule like 'admin:%';
update horsegpt_read.businesses b set name = k.name, type_label = k.type_label, page_kind = k.page_kind, disciplines = k.disciplines,
  city = k.city, state = k.state, website = k.website, phones = k.phones, emails = k.emails, address = k.address, hours = k.hours,
  links = k.links, description = k.description, listing_group = k.listing_group, hidden = k.hidden, hidden_reason = k.hidden_reason,
  closed = k.closed, services = k.services
  from horsegpt_read.businesses_bak_20261216e k where k.listing_id = b.listing_id;
drop index if exists horsegpt_read.businesses_latlng_idx;
alter table horsegpt_read.businesses drop column lat, drop column lng, drop column geo_precision, drop column geo_source;
drop table horsegpt_read.listing_admin_log;
delete from horsegpt_read.access where can_admin;
alter table horsegpt_read.access drop column can_admin;
drop function horsegpt_read.ok_admin(text);
drop function horsegpt_read.km(double precision, double precision, double precision, double precision);
notify pgrst, 'reload schema';
-- keep horsegpt_read.businesses_bak_20261216e until Kinnon says it can go (archive, don't delete)
