-- UNDO biz_speed (yalls-backend, Dec 16 2026): old functions back, kept counts + indexes removed.
begin;
drop trigger if exists businesses_facets_refresh on horsegpt_read.businesses;
drop function if exists horsegpt_read.businesses_facets_trg();
drop function if exists horsegpt_read.refresh_business_facets();
drop table if exists horsegpt_read.business_facet_counts;
drop index if exists horsegpt_read.businesses_list_order_idx;
drop index if exists horsegpt_read.businesses_city_lower_idx;
CREATE OR REPLACE FUNCTION public.horsegpt_business_facets(p_key text)
 RETURNS TABLE(facet text, value text, n bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    select 'state', b.state, count(*) from horsegpt_read.businesses b where not b.hidden and b.state is not null group by b.state
    union all
    select 'kind', b.page_kind, count(*) from horsegpt_read.businesses b where not b.hidden group by b.page_kind
    union all
    select 'group', b.listing_group, count(*) from horsegpt_read.businesses b where not b.hidden group by b.listing_group
    union all
    select 'discipline', d, count(*) from horsegpt_read.businesses b, unnest(b.disciplines) d where not b.hidden group by d
    union all
    select 'breed', x, count(*) from horsegpt_read.businesses b, unnest(b.breeds) x where not b.hidden group by x
    union all
    select 'service', s, count(*) from horsegpt_read.businesses b, unnest(b.services) s where not b.hidden group by s
    union all
    select 'type', b.main_type, count(*) from horsegpt_read.businesses b where not b.hidden group by b.main_type
    union all
    select 'type_any', t, count(*) from horsegpt_read.businesses b, unnest(b.type_tags || b.main_type) t where not b.hidden group by t
    union all
    select 'total', 'shown', count(*) from horsegpt_read.businesses b where not b.hidden
    union all
    select 'total', 'hidden', count(*) from horsegpt_read.businesses b where b.hidden
    union all
    select 'total', 'rated', count(*) from horsegpt_read.businesses b where not b.hidden and b.google_rating is not null
    union all
    select 'total', 'closed', count(*) from horsegpt_read.businesses b where not b.hidden and b.closed;
end $function$

;
CREATE OR REPLACE FUNCTION public.horsegpt_business_search(p_key text, p_q text DEFAULT NULL::text, p_state text DEFAULT NULL::text, p_kind text DEFAULT NULL::text, p_discipline text DEFAULT NULL::text, p_limit integer DEFAULT 25, p_offset integer DEFAULT 0, p_group text DEFAULT NULL::text, p_service text DEFAULT NULL::text, p_sort text DEFAULT NULL::text, p_open_only boolean DEFAULT false, p_lat double precision DEFAULT NULL::double precision, p_lng double precision DEFAULT NULL::double precision, p_radius_km double precision DEFAULT NULL::double precision, p_type text DEFAULT NULL::text, p_breed text DEFAULT NULL::text)
 RETURNS TABLE(listing_id text, slug text, name text, type_label text, page_kind text, disciplines text[], city text, state text, website text, phone text, listing_group text, google_rating numeric, google_reviews integer, closed boolean, services text[], lat double precision, lng double precision, geo_precision text, distance_km double precision, main_type text, type_tags text[], breeds text[], total bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_q text := nullif(lower(replace(replace(btrim(coalesce(p_q, '')), '%', ''), '_', '')), '');
  v_near boolean := p_lat is not null and p_lng is not null and abs(p_lat) <= 90 and abs(p_lng) <= 180;
  v_r double precision := least(greatest(coalesce(p_radius_km, 150), 1), 800);
  v_dlat double precision := v_r / 111.0;
  v_dlng double precision := v_r / (111.0 * greatest(cos(radians(coalesce(p_lat, 0))), 0.05));
  v_type text := nullif(btrim(coalesce(p_type, '')), '');
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    select b.listing_id, b.slug, b.name, b.type_label, b.page_kind, b.disciplines, b.city, b.state, b.website,
           b.phones[1], b.listing_group, b.google_rating, b.google_reviews, b.closed, b.services,
           b.lat, b.lng, b.geo_precision,
           case when v_near and b.lat is not null then round(horsegpt_read.km(p_lat, p_lng, b.lat, b.lng)::numeric, 1)::double precision end,
           b.main_type, b.type_tags, b.breeds,
           count(*) over ()
    from horsegpt_read.businesses b
    where not b.hidden
      and (v_q is null or lower(b.name) like '%' || v_q || '%' or lower(coalesce(b.city, '')) = v_q)
      and (p_state is null or b.state = upper(p_state))
      and (p_kind is null or b.page_kind = p_kind)
      and (p_discipline is null or b.disciplines @> array[p_discipline])
      and (p_breed is null or b.breeds @> array[p_breed])
      and (p_group is null or b.listing_group = p_group)
      and (p_service is null or b.services @> array[p_service])
      and (v_type is null or b.main_type = v_type or b.type_tags @> array[v_type])
      and (not coalesce(p_open_only, false) or not b.closed)
      and (not v_near or (b.lat between p_lat - v_dlat and p_lat + v_dlat
                          and b.lng between p_lng - v_dlng and p_lng + v_dlng
                          and horsegpt_read.km(p_lat, p_lng, b.lat, b.lng) <= v_r))
    order by
      (v_type is not null and b.main_type = v_type) desc,
      case when p_sort = 'rating' then coalesce(b.google_rating, 0) * ln(2 + coalesce(b.google_reviews, 0)) end desc nulls last,
      case when v_near then horsegpt_read.km(p_lat, p_lng, b.lat, b.lng) end asc nulls last,
      b.closed, (b.listing_group = 'equine') desc,
      (v_q is not null and lower(b.name) = v_q) desc, (v_q is not null and lower(b.name) like v_q || '%') desc, b.name
    limit least(greatest(coalesce(p_limit, 25), 1), 50) offset least(greatest(coalesce(p_offset, 0), 0), 5000);
end $function$

;
commit;
