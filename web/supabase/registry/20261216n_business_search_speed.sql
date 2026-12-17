-- yalls-backend: faster business directory search + filter counts (Dec 16 2026, load test: /businesses 17 s at 400 users).
-- Same answers as before:
--  1) Filter counts (horsegpt_business_facets) were 12 full-table counts per call (~0.9 s idle). Now kept in a small
--     table, rebuilt by a statement trigger whenever businesses change, so the numbers are always the same as a live count.
--  2) horsegpt_business_search ran count(*) over () across every matching row, forcing all 83k rows to be built and
--     sorted (~0.4 s idle). Now: the same query text, run as a one-shot plan (unused filters drop out, so the plan can
--     use an index in the list order), and the total from a separate narrow count (or the kept count when no filter).
--     Rows with the very same sort values (same name) now always come back in listing id order, so pages never
--     repeat or skip a business (before, their order could change between calls).
--  3) Two indexes: list order (closed, equine first, name) and town (so a name-or-town search uses the name index).
-- Undo: UNDO_biz_speed.sql (puts back the old functions, drops the table, trigger and indexes).

create table if not exists horsegpt_read.business_facet_counts (
  ord int primary key,
  facet text not null,
  value text,
  n bigint not null
);
alter table horsegpt_read.business_facet_counts enable row level security;
revoke all on horsegpt_read.business_facet_counts from public, anon, authenticated;

create or replace function horsegpt_read.refresh_business_facets() returns void
language plpgsql security definer set search_path to '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('horsegpt_read.business_facet_counts'));
  delete from horsegpt_read.business_facet_counts;
  insert into horsegpt_read.business_facet_counts (ord, facet, value, n)
  select row_number() over (), f.facet, f.value, f.n from (
    select 'state'::text as facet, b.state as value, count(*) as n from horsegpt_read.businesses b where not b.hidden and b.state is not null group by b.state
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
    select 'total', 'closed', count(*) from horsegpt_read.businesses b where not b.hidden and b.closed
  ) f;
end $$;
revoke all on function horsegpt_read.refresh_business_facets() from public, anon, authenticated;

create or replace function horsegpt_read.businesses_facets_trg() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  perform horsegpt_read.refresh_business_facets();
  return null;
end $$;
revoke all on function horsegpt_read.businesses_facets_trg() from public, anon, authenticated;

drop trigger if exists businesses_facets_refresh on horsegpt_read.businesses;
create trigger businesses_facets_refresh
  after insert or update or delete or truncate on horsegpt_read.businesses
  for each statement execute function horsegpt_read.businesses_facets_trg();

select horsegpt_read.refresh_business_facets();

create index if not exists businesses_list_order_idx on horsegpt_read.businesses
  (closed, (listing_group = 'equine') desc, name, listing_id) include (listing_group) where not hidden;
create index if not exists businesses_city_lower_idx on horsegpt_read.businesses
  (lower(coalesce(city, ''))) where not hidden;

CREATE OR REPLACE FUNCTION public.horsegpt_business_facets(p_key text)
 RETURNS TABLE(facet text, value text, n bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query select c.facet, c.value, c.n from horsegpt_read.business_facet_counts c order by c.ord;
end $function$;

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
  v_open boolean := coalesce(p_open_only, false);
  v_total bigint;
  -- Same filter as before ($1 q, $2 near, $3 radius, $4 dlat, $5 dlng, $6 type, $7 lat, $8 lng, $9 state, $10 kind,
  -- $11 discipline, $12 breed, $13 group, $14 service, $15 open only). Run with EXECUTE so each call gets a plan for
  -- its own values: filters that are not used fold away and the indexes can be used. With a search word the list
  -- order is written so it can't walk the list-order index (the name index finds the few matches much faster);
  -- (closed::int + 0) sorts exactly like closed.
  c_where constant text := $w$
    from horsegpt_read.businesses b
    where not b.hidden
      and ($1 is null or lower(b.name) like '%' || $1 || '%' or lower(coalesce(b.city, '')) = $1)
      and ($9 is null or b.state = upper($9))
      and ($10 is null or b.page_kind = $10)
      and ($11 is null or b.disciplines @> array[$11])
      and ($12 is null or b.breeds @> array[$12])
      and ($13 is null or b.listing_group = $13)
      and ($14 is null or b.services @> array[$14])
      and ($6 is null or b.main_type = $6 or b.type_tags @> array[$6])
      and (not $15 or not b.closed)
      and (not $2 or (b.lat between $7 - $4 and $7 + $4
                      and b.lng between $8 - $5 and $8 + $5
                      and horsegpt_read.km($7, $8, b.lat, b.lng) <= $3))
  $w$;
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if v_q is null and not v_near and p_state is null and p_kind is null and p_discipline is null and p_breed is null
     and p_group is null and p_service is null and v_type is null and not v_open then
    select c.n into v_total from horsegpt_read.business_facet_counts c where c.facet = 'total' and c.value = 'shown';
  else
    execute 'select count(*) ' || c_where into v_total
      using v_q, v_near, v_r, v_dlat, v_dlng, v_type, p_lat, p_lng, p_state, p_kind, p_discipline, p_breed, p_group, p_service, v_open;
  end if;
  return query execute
    'select b.listing_id, b.slug, b.name, b.type_label, b.page_kind, b.disciplines, b.city, b.state, b.website,
            b.phones[1], b.listing_group, b.google_rating, b.google_reviews, b.closed, b.services,
            b.lat, b.lng, b.geo_precision,
            case when $2 and b.lat is not null then round(horsegpt_read.km($7, $8, b.lat, b.lng)::numeric, 1)::double precision end,
            b.main_type, b.type_tags, b.breeds,
            $18::bigint ' || c_where || '
     order by
       ($6 is not null and b.main_type = $6) desc,
       case when $16 = ''rating'' then coalesce(b.google_rating, 0) * ln(2 + coalesce(b.google_reviews, 0)) end desc nulls last,
       case when $2 then horsegpt_read.km($7, $8, b.lat, b.lng) end asc nulls last,
       ' || case when v_q is null then 'b.closed' else '(b.closed::int + 0)' end || ', (b.listing_group = ''equine'') desc,
       ($1 is not null and lower(b.name) = $1) desc, ($1 is not null and lower(b.name) like $1 || ''%'') desc, b.name, b.listing_id
     limit least(greatest(coalesce($17, 25), 1), 50) offset least(greatest(coalesce($19, 0), 0), 5000)'
    using v_q, v_near, v_r, v_dlat, v_dlng, v_type, p_lat, p_lng, p_state, p_kind, p_discipline, p_breed, p_group, p_service, v_open,
          p_sort, p_limit, v_total, p_offset;
end $function$;
