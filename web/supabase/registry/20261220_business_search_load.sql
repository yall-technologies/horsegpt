-- Records database: keep /businesses search and map inside the page timeout.
-- Same answers as 20261216n / 20261216h. Adds load indexes, drops the map window count, caps the map at 1,000.

create index if not exists businesses_group_idx on horsegpt_read.businesses (listing_group) where not hidden;
create index if not exists businesses_closed_idx on horsegpt_read.businesses (closed, listing_group, name) where not hidden;
create index if not exists businesses_city_trgm_idx on horsegpt_read.businesses using gin (lower(coalesce(city, '')) gin_trgm_ops) where not hidden;
create index if not exists businesses_name_trgm on horsegpt_read.businesses using gin (lower(name) public.gin_trgm_ops) where not hidden;

alter function public.horsegpt_business_search(text, text, text, text, text, integer, integer, text, text, text, boolean, double precision, double precision, double precision, text, text) set statement_timeout = '5s';
alter function public.horsegpt_business_facets(text) set statement_timeout = '5s';

create or replace function public.horsegpt_business_map(
  p_key text, p_south double precision, p_west double precision, p_north double precision, p_east double precision,
  p_q text default null, p_state text default null, p_kind text default null, p_group text default null,
  p_service text default null, p_open_only boolean default false, p_limit integer default 1000,
  p_type text default null, p_discipline text default null, p_breed text default null)
returns table (listing_id text, slug text, name text, page_kind text, city text, state text, lat double precision,
               lng double precision, geo_precision text, google_rating numeric, closed boolean, main_type text, total bigint)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_q text := nullif(lower(replace(replace(btrim(coalesce(p_q, '')), '%', ''), '_', '')), '');
  v_type text := nullif(btrim(coalesce(p_type, '')), '');
  v_limit integer := least(greatest(coalesce(p_limit, 1000), 1), 1000);
  v_total bigint;
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  perform set_config('statement_timeout', '5s', true);
  select count(*) into v_total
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
    and (p_discipline is null or b.disciplines @> array[p_discipline])
    and (p_breed is null or b.breeds @> array[p_breed])
    and (not coalesce(p_open_only, false) or not b.closed);
  return query
    select b.listing_id, b.slug, b.name, b.page_kind, b.city, b.state, b.lat, b.lng, b.geo_precision, b.google_rating, b.closed,
           b.main_type, v_total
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
      and (p_discipline is null or b.disciplines @> array[p_discipline])
      and (p_breed is null or b.breeds @> array[p_breed])
      and (not coalesce(p_open_only, false) or not b.closed)
    order by (v_type is not null and b.main_type = v_type) desc, (b.listing_group = 'equine') desc,
             (b.geo_precision = 'street') desc, coalesce(b.google_reviews, 0) desc, b.listing_id
    limit v_limit;
end $$;
revoke all on function public.horsegpt_business_map(text, double precision, double precision, double precision, double precision, text, text, text, text, text, boolean, integer, text, text, text) from public;
grant execute on function public.horsegpt_business_map(text, double precision, double precision, double precision, double precision, text, text, text, text, text, boolean, integer, text, text, text) to anon, service_role;
