-- UNDO for 20261216h_directory_types_v2.sql: puts types, disciplines and services back to how 20261216g left them.
set statement_timeout = '25min';
update horsegpt_read.businesses b
   set main_type = k.main_type, type_tags = k.type_tags, type_basis = k.type_basis, disciplines = k.disciplines, services = k.services
  from horsegpt_read.businesses_bak_20261216h k where k.listing_id = b.listing_id;
update horsegpt_read.listing_type l
   set main_type = k.main_type, type_tags = k.type_tags, type_basis = k.type_basis, type_score = k.type_score, typed_at = k.typed_at
  from horsegpt_read.listing_type_bak_20261216h k where k.listing_id = l.listing_id;
drop table if exists horsegpt_read.listing_site;
-- lookups back to the 20261216g versions
drop function public.horsegpt_business_search(text, text, text, text, text, integer, integer, text, text, text, boolean, double precision, double precision, double precision, text, text);
create function public.horsegpt_business_search(p_key text, p_q text default null, p_state text default null,
  p_kind text default null, p_discipline text default null, p_limit integer default 25, p_offset integer default 0,
  p_group text default null, p_service text default null, p_sort text default null, p_open_only boolean default false,
  p_lat double precision default null, p_lng double precision default null, p_radius_km double precision default null,
  p_type text default null)
returns table (listing_id text, slug text, name text, type_label text, page_kind text, disciplines text[], city text,
               state text, website text, phone text, listing_group text, google_rating numeric, google_reviews integer,
               closed boolean, services text[], lat double precision, lng double precision, geo_precision text,
               distance_km double precision, main_type text, type_tags text[], total bigint)
language plpgsql stable security definer set search_path = '' as $$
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
           b.main_type, b.type_tags,
           count(*) over ()
    from horsegpt_read.businesses b
    where not b.hidden
      and (v_q is null or lower(b.name) like '%' || v_q || '%' or lower(coalesce(b.city, '')) = v_q)
      and (p_state is null or b.state = upper(p_state))
      and (p_kind is null or b.page_kind = p_kind)
      and (p_discipline is null or b.disciplines @> array[p_discipline])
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
end $$;

drop function public.horsegpt_business_map(text, double precision, double precision, double precision, double precision, text, text, text, text, text, boolean, integer, text, text, text);
create function public.horsegpt_business_map(p_key text, p_south double precision, p_west double precision,
  p_north double precision, p_east double precision, p_q text default null, p_state text default null,
  p_kind text default null, p_group text default null, p_service text default null, p_open_only boolean default false,
  p_limit integer default 1500, p_type text default null)
returns table (listing_id text, slug text, name text, page_kind text, city text, state text, lat double precision,
               lng double precision, geo_precision text, google_rating numeric, closed boolean, main_type text, total bigint)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_q text := nullif(lower(replace(replace(btrim(coalesce(p_q, '')), '%', ''), '_', '')), '');
  v_type text := nullif(btrim(coalesce(p_type, '')), '');
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    select b.listing_id, b.slug, b.name, b.page_kind, b.city, b.state, b.lat, b.lng, b.geo_precision, b.google_rating, b.closed,
           b.main_type, count(*) over ()
    from horsegpt_read.businesses b
    where not b.hidden and b.lat is not null
      and b.lat between least(p_south, p_north) and greatest(p_south, p_north)
      and (case when p_west <= p_east then b.lng between p_west and p_east else (b.lng >= p_west or b.lng <= p_east) end)
      and (v_q is null or lower(b.name) like '%' || v_q || '%' or lower(coalesce(b.city, '')) = v_q)
      and (p_state is null or b.state = upper(p_state))
      and (p_kind is null or b.page_kind = p_kind)
      and (p_group is null or b.listing_group = p_group)
      and (p_service is null or b.services @> array[p_service])
      and (v_type is null or b.main_type = v_type or b.type_tags @> array[v_type])
      and (not coalesce(p_open_only, false) or not b.closed)
    order by (v_type is not null and b.main_type = v_type) desc, (b.listing_group = 'equine') desc,
             (b.geo_precision = 'street') desc, coalesce(b.google_reviews, 0) desc, b.listing_id
    limit least(greatest(coalesce(p_limit, 1500), 1), 2500);
end $$;

drop function public.horsegpt_business_get(text, text);
create function public.horsegpt_business_get(p_key text, p_slug text)
returns table (listing_id text, slug text, name text, type_label text, page_kind text, disciplines text[], city text,
               state text, website text, phones text[], emails text[], address text, hours text, links jsonb,
               description text, listing_group text, google_rating numeric, google_reviews integer, closed boolean,
               google_as_of date, services text[], people jsonb, lat double precision, lng double precision,
               geo_precision text, main_type text, type_tags text[])
language plpgsql stable security definer set search_path = '' as $$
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
           b.lat, b.lng, b.geo_precision, b.main_type, b.type_tags
    from horsegpt_read.businesses b
    where not b.hidden and b.listing_id = v_id
    limit 1;
end $$;

create or replace function public.horsegpt_business_facets(p_key text)
returns table (facet text, value text, n bigint)
language plpgsql stable security definer set search_path = '' as $$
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
end $$;
revoke all on function public.horsegpt_business_search(text, text, text, text, text, integer, integer, text, text, text, boolean, double precision, double precision, double precision, text), public.horsegpt_business_map(text, double precision, double precision, double precision, double precision, text, text, text, text, text, boolean, integer, text), public.horsegpt_business_get(text, text), public.horsegpt_business_facets(text) from public, anon, authenticated;
grant execute on function public.horsegpt_business_search(text, text, text, text, text, integer, integer, text, text, text, boolean, double precision, double precision, double precision, text), public.horsegpt_business_map(text, double precision, double precision, double precision, double precision, text, text, text, text, text, boolean, integer, text), public.horsegpt_business_get(text, text), public.horsegpt_business_facets(text) to anon, service_role;
drop index if exists horsegpt_read.businesses_disciplines_idx;
drop index if exists horsegpt_read.businesses_breeds_idx;
alter table horsegpt_read.businesses drop column if exists breeds;  -- added by 20261216h, nothing else uses it
notify pgrst, 'reload schema';
-- backups stay until Kinnon says they can go
