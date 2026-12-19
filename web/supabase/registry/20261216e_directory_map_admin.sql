-- yalls-backend: business directory step 3 + 5 (Dec 16 2026)
--   Map points + "near me" search, and admin tools (edit, hide/show, merge, split, change log).
-- Map points come from free public sources only, made on the MacBook by ~/directory_load/geo/geocode.py
--   (script + inputs stay on the MacBook in ~/directory_load/geo; geo.csv sha256 1061c0f9...8318, 66,381 rows):
--   street = US Census Geocoder match on the listing's street address
--   zip    = Census 2024 Gazetteer ZIP (ZCTA) centre
--   town   = Census 2024 Gazetteer place / county subdivision centre, else GeoNames postal town (CC BY 4.0)
-- Load: \copy horsegpt_read.geo_load from geo.csv csv header  (run inside this file, see below)
-- Run from the MacBook: ~/roping_load/pg.sh -1 -v ON_ERROR_STOP=1 -f 20261216e_directory_map_admin.sql
-- Undo: UNDO_20261216e_directory_map_admin.sql (backup table horsegpt_read.businesses_bak_20261216e).
set statement_timeout = '25min';

-- 0. Backup before any change
create table horsegpt_read.businesses_bak_20261216e as select * from horsegpt_read.businesses;

-- 1. Map point columns
alter table horsegpt_read.businesses
  add column lat double precision,
  add column lng double precision,
  add column geo_precision text check (geo_precision in ('street', 'zip', 'town', 'admin')),
  add column geo_source text;

create table horsegpt_read.geo_load (listing_id text primary key, lat double precision, lng double precision, precision text, source text);
\copy horsegpt_read.geo_load (listing_id, lat, lng, precision, source) from 'geo.csv' csv header

update horsegpt_read.businesses b
   set lat = g.lat, lng = g.lng, geo_precision = g.precision, geo_source = g.source
  from horsegpt_read.geo_load g
 where g.listing_id = b.listing_id
   and g.lat between -90 and 90 and g.lng between -180 and 180
   and g.precision in ('street', 'zip', 'town');
drop table horsegpt_read.geo_load;

create index businesses_latlng_idx on horsegpt_read.businesses (lat, lng) where not hidden and lat is not null;

-- distance in km (haversine)
create or replace function horsegpt_read.km(a_lat double precision, a_lng double precision, b_lat double precision, b_lng double precision)
returns double precision language sql immutable parallel safe set search_path to '' as $$
  select 12742 * asin(sqrt(power(sin(radians(b_lat - a_lat) / 2), 2)
       + cos(radians(a_lat)) * cos(radians(b_lat)) * power(sin(radians(b_lng - a_lng) / 2), 2)))
$$;

-- 2. Admin keys: a separate key (DIRECTORY_ADMIN_KEY, server only) is needed for any change.
alter table horsegpt_read.access add column can_admin boolean not null default false;
create or replace function horsegpt_read.ok_admin(p_key text) returns boolean
language sql stable security definer set search_path to '' as $$
  select exists (select 1 from horsegpt_read.access a where a.can_admin
                 and a.key_hash = encode(extensions.digest(coalesce(p_key, ''), 'sha256'), 'hex'));
$$;
revoke all on function horsegpt_read.ok_admin(text) from public;

create table horsegpt_read.listing_admin_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor text not null,            -- HorseGPT member id (uuid text) of the admin
  action text not null,           -- edit | hide | show | merge | split | move_pin
  listing_id text not null,
  other_id text,                  -- merge/split partner
  before jsonb,
  after jsonb,
  reason text
);
alter table horsegpt_read.listing_admin_log enable row level security;
alter table horsegpt_read.listing_admin_log force row level security;
revoke all on horsegpt_read.listing_admin_log from anon, authenticated;
create index listing_admin_log_listing_idx on horsegpt_read.listing_admin_log (listing_id, at desc);

-- 3. Search: + near-me (p_lat/p_lng/p_radius_km), + map point and distance in the answer
drop function public.horsegpt_business_search(text, text, text, text, text, integer, integer, text, text, text, boolean);
create function public.horsegpt_business_search(
  p_key text, p_q text default null, p_state text default null, p_kind text default null, p_discipline text default null,
  p_limit integer default 25, p_offset integer default 0, p_group text default null, p_service text default null,
  p_sort text default null, p_open_only boolean default false,
  p_lat double precision default null, p_lng double precision default null, p_radius_km double precision default null)
returns table(listing_id text, slug text, name text, type_label text, page_kind text, disciplines text[], city text, state text,
  website text, phone text, listing_group text, google_rating numeric, google_reviews integer, closed boolean, services text[],
  lat double precision, lng double precision, geo_precision text, distance_km double precision, total bigint)
language plpgsql stable security definer set search_path to '' as $function$
declare
  v_q text := nullif(lower(replace(replace(btrim(coalesce(p_q, '')), '%', ''), '_', '')), '');
  v_near boolean := p_lat is not null and p_lng is not null and abs(p_lat) <= 90 and abs(p_lng) <= 180;
  v_r double precision := least(greatest(coalesce(p_radius_km, 150), 1), 800);
  v_dlat double precision := v_r / 111.0;
  v_dlng double precision := v_r / (111.0 * greatest(cos(radians(coalesce(p_lat, 0))), 0.05));
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    select b.listing_id, b.slug, b.name, b.type_label, b.page_kind, b.disciplines, b.city, b.state, b.website,
           b.phones[1], b.listing_group, b.google_rating, b.google_reviews, b.closed, b.services,
           b.lat, b.lng, b.geo_precision,
           case when v_near and b.lat is not null then round(horsegpt_read.km(p_lat, p_lng, b.lat, b.lng)::numeric, 1)::double precision end,
           count(*) over ()
    from horsegpt_read.businesses b
    where not b.hidden
      and (v_q is null or lower(b.name) like '%' || v_q || '%' or lower(coalesce(b.city, '')) = v_q)
      and (p_state is null or b.state = upper(p_state))
      and (p_kind is null or b.page_kind = p_kind)
      and (p_discipline is null or b.disciplines @> array[p_discipline])
      and (p_group is null or b.listing_group = p_group)
      and (p_service is null or b.services @> array[p_service])
      and (not coalesce(p_open_only, false) or not b.closed)
      and (not v_near or (b.lat between p_lat - v_dlat and p_lat + v_dlat
                          and b.lng between p_lng - v_dlng and p_lng + v_dlng
                          and horsegpt_read.km(p_lat, p_lng, b.lat, b.lng) <= v_r))
    order by
      case when p_sort = 'rating' then coalesce(b.google_rating, 0) * ln(2 + coalesce(b.google_reviews, 0)) end desc nulls last,
      case when v_near then horsegpt_read.km(p_lat, p_lng, b.lat, b.lng) end asc nulls last,
      b.closed, (b.listing_group = 'equine') desc,
      (v_q is not null and lower(b.name) = v_q) desc, (v_q is not null and lower(b.name) like v_q || '%') desc, b.name
    limit least(greatest(coalesce(p_limit, 25), 1), 50) offset least(greatest(coalesce(p_offset, 0), 0), 5000);
end $function$;
revoke all on function public.horsegpt_business_search(text, text, text, text, text, integer, integer, text, text, text, boolean, double precision, double precision, double precision) from public;
grant execute on function public.horsegpt_business_search(text, text, text, text, text, integer, integer, text, text, text, boolean, double precision, double precision, double precision) to anon, authenticated;

-- 4. Map points inside a box (what the map shows), same filters, at most 2,500 points
create function public.horsegpt_business_map(
  p_key text, p_south double precision, p_west double precision, p_north double precision, p_east double precision,
  p_q text default null, p_state text default null, p_kind text default null, p_group text default null,
  p_service text default null, p_open_only boolean default false, p_limit integer default 1500)
returns table(listing_id text, slug text, name text, page_kind text, city text, state text, lat double precision, lng double precision,
  geo_precision text, google_rating numeric, closed boolean, total bigint)
language plpgsql stable security definer set search_path to '' as $function$
declare v_q text := nullif(lower(replace(replace(btrim(coalesce(p_q, '')), '%', ''), '_', '')), '');
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    select b.listing_id, b.slug, b.name, b.page_kind, b.city, b.state, b.lat, b.lng, b.geo_precision, b.google_rating, b.closed,
           count(*) over ()
    from horsegpt_read.businesses b
    where not b.hidden and b.lat is not null
      and b.lat between least(p_south, p_north) and greatest(p_south, p_north)
      and (case when p_west <= p_east then b.lng between p_west and p_east else (b.lng >= p_west or b.lng <= p_east) end)
      and (v_q is null or lower(b.name) like '%' || v_q || '%' or lower(coalesce(b.city, '')) = v_q)
      and (p_state is null or b.state = upper(p_state))
      and (p_kind is null or b.page_kind = p_kind)
      and (p_group is null or b.listing_group = p_group)
      and (p_service is null or b.services @> array[p_service])
      and (not coalesce(p_open_only, false) or not b.closed)
    order by (b.listing_group = 'equine') desc, (b.geo_precision = 'street') desc, coalesce(b.google_reviews, 0) desc, b.listing_id
    limit least(greatest(coalesce(p_limit, 1500), 1), 2500);
end $function$;
revoke all on function public.horsegpt_business_map(text, double precision, double precision, double precision, double precision, text, text, text, text, text, boolean, integer) from public;
grant execute on function public.horsegpt_business_map(text, double precision, double precision, double precision, double precision, text, text, text, text, text, boolean, integer) to anon, authenticated;

-- 5. Listing page: same as before + map point (signature unchanged except new output columns -> drop/create)
drop function public.horsegpt_business_get(text, text);
create function public.horsegpt_business_get(p_key text, p_slug text)
returns table(listing_id text, slug text, name text, type_label text, page_kind text, disciplines text[], city text, state text,
  website text, phones text[], emails text[], address text, hours text, links jsonb, description text, listing_group text,
  google_rating numeric, google_reviews integer, closed boolean, google_as_of date, services text[], people jsonb,
  lat double precision, lng double precision, geo_precision text)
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
                    limit 12) p), '[]'::jsonb),
           b.lat, b.lng, b.geo_precision
    from horsegpt_read.businesses b
    where not b.hidden and b.listing_id = v_id
    limit 1;
end $function$;
revoke all on function public.horsegpt_business_get(text, text) from public;
grant execute on function public.horsegpt_business_get(text, text) to anon, authenticated;

-- 6. Admin functions (need the admin key; the app also checks the member is a HorseGPT admin)
-- 6a. find any listing, hidden ones too
create function public.horsegpt_business_admin_find(p_key text, p_q text default null, p_status text default null, p_limit integer default 50, p_offset integer default 0)
returns table(listing_id text, slug text, name text, page_kind text, city text, state text, listing_group text, hidden boolean,
  hidden_reason text, merged_into text, geo_precision text, phones text[], website text, total bigint)
language plpgsql stable security definer set search_path to '' as $function$
declare v_q text := nullif(lower(btrim(coalesce(p_q, ''))), '');
begin
  if not horsegpt_read.ok_admin(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    select b.listing_id, b.slug, b.name, b.page_kind, b.city, b.state, b.listing_group, b.hidden, b.hidden_reason,
           (select m.keep_id from horsegpt_read.listing_merge m where m.dup_id = b.listing_id),
           b.geo_precision, b.phones, b.website, count(*) over ()
    from horsegpt_read.businesses b
    where (v_q is null or b.listing_id = v_q or b.slug = v_q or lower(b.name) like '%' || replace(replace(v_q, '%', ''), '_', '') || '%'
           or regexp_replace(v_q, '\D', '', 'g') <> '' and length(regexp_replace(v_q, '\D', '', 'g')) >= 7
              and exists (select 1 from unnest(b.phones) ph where regexp_replace(ph, '\D', '', 'g') like '%' || regexp_replace(v_q, '\D', '', 'g') || '%'))
      and (p_status is null
           or (p_status = 'shown' and not b.hidden)
           or (p_status = 'hidden' and b.hidden and not exists (select 1 from horsegpt_read.listing_merge m where m.dup_id = b.listing_id))
           or (p_status = 'merged' and exists (select 1 from horsegpt_read.listing_merge m where m.dup_id = b.listing_id))
           or (p_status = 'no_pin' and not b.hidden and b.lat is null)
           or (p_status = 'closed' and not b.hidden and b.closed))
    order by (v_q is not null and lower(b.name) = v_q) desc, b.hidden, b.name, b.listing_id
    limit least(greatest(coalesce(p_limit, 50), 1), 100) offset least(greatest(coalesce(p_offset, 0), 0), 10000);
end $function$;

-- 6b. one listing, everything, hidden too, + merged copies + last changes
create function public.horsegpt_business_admin_get(p_key text, p_listing text)
returns jsonb language plpgsql stable security definer set search_path to '' as $function$
declare v jsonb;
begin
  if not horsegpt_read.ok_admin(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  select to_jsonb(b) - 'built_at'
         || jsonb_build_object(
              'merged_into', (select m.keep_id from horsegpt_read.listing_merge m where m.dup_id = b.listing_id),
              'copies', coalesce((select jsonb_agg(jsonb_build_object('listing_id', d.listing_id, 'name', d.name, 'city', d.city, 'state', d.state,
                                       'rule', m.rule, 'merged_at', m.merged_at) order by m.merged_at)
                                   from horsegpt_read.listing_merge m join horsegpt_read.businesses d on d.listing_id = m.dup_id
                                  where m.keep_id = b.listing_id), '[]'::jsonb),
              'log', coalesce((select jsonb_agg(to_jsonb(l) order by l.at desc) from
                                 (select * from horsegpt_read.listing_admin_log l2 where l2.listing_id = b.listing_id or l2.other_id = b.listing_id
                                  order by l2.at desc limit 30) l), '[]'::jsonb))
    into v
    from horsegpt_read.businesses b where b.listing_id = p_listing;
  return v;
end $function$;

-- 6c. edit fields. p_changes keys allowed: name, type_label, page_kind, city, state, website, phones, emails, address, hours,
--     description, services, disciplines, listing_group, closed, lat, lng. Anything else is refused.
create function public.horsegpt_business_admin_edit(p_key text, p_actor text, p_listing text, p_changes jsonb, p_reason text)
returns jsonb language plpgsql volatile security definer set search_path to '' as $function$
declare
  v_before jsonb; v_after jsonb; k text;
  v_allowed text[] := array['name','type_label','page_kind','city','state','website','phones','emails','address','hours',
                            'description','services','disciplines','listing_group','closed','lat','lng'];
begin
  if not horsegpt_read.ok_admin(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'say why (3+ letters)' using errcode = '22023'; end if;
  if p_changes is null or jsonb_typeof(p_changes) <> 'object' or p_changes = '{}'::jsonb then raise exception 'nothing to change' using errcode = '22023'; end if;
  for k in select jsonb_object_keys(p_changes) loop
    if not k = any(v_allowed) then raise exception 'field % can''t be changed here', k using errcode = '22023'; end if;
  end loop;
  if p_changes ? 'name' and char_length(btrim(coalesce(p_changes->>'name', ''))) < 2 then raise exception 'name too short' using errcode = '22023'; end if;
  if p_changes ? 'state' and coalesce(p_changes->>'state', '') !~ '^([A-Z]{2})?$' then raise exception 'state must be 2 capital letters' using errcode = '22023'; end if;
  if p_changes ? 'listing_group' and p_changes->>'listing_group' not in ('equine', 'non_equine') then raise exception 'group must be equine or non_equine' using errcode = '22023'; end if;
  if (p_changes ? 'lat') <> (p_changes ? 'lng') then raise exception 'send lat and lng together' using errcode = '22023'; end if;
  if p_changes ? 'lat' and p_changes->>'lat' is not null
     and ((p_changes->>'lat')::double precision not between -90 and 90 or (p_changes->>'lng')::double precision not between -180 and 180)
  then raise exception 'map point out of range' using errcode = '22023'; end if;

  select to_jsonb(b) into v_before from horsegpt_read.businesses b where b.listing_id = p_listing for update;
  if v_before is null then raise exception 'no such listing' using errcode = 'P0002'; end if;

  update horsegpt_read.businesses b set
    name          = case when p_changes ? 'name' then left(btrim(p_changes->>'name'), 200) else b.name end,
    type_label    = case when p_changes ? 'type_label' then nullif(left(btrim(p_changes->>'type_label'), 80), '') else b.type_label end,
    page_kind     = case when p_changes ? 'page_kind' then nullif(left(btrim(p_changes->>'page_kind'), 40), '') else b.page_kind end,
    city          = case when p_changes ? 'city' then nullif(left(btrim(p_changes->>'city'), 80), '') else b.city end,
    state         = case when p_changes ? 'state' then nullif(p_changes->>'state', '') else b.state end,
    website       = case when p_changes ? 'website' then horsegpt_read.clean_url(nullif(btrim(p_changes->>'website'), '')) else b.website end,
    phones        = case when p_changes ? 'phones' then (select coalesce(array_agg(x) filter (where x <> ''), '{}') from
                      (select regexp_replace(e, '\D', '', 'g') x from jsonb_array_elements_text(p_changes->'phones') e limit 5) s) else b.phones end,
    emails        = case when p_changes ? 'emails' then (select coalesce(array_agg(lower(btrim(e))) filter (where btrim(e) ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'), '{}')
                      from (select e from jsonb_array_elements_text(p_changes->'emails') e limit 5) s) else b.emails end,
    address       = case when p_changes ? 'address' then nullif(left(btrim(p_changes->>'address'), 300), '') else b.address end,
    hours         = case when p_changes ? 'hours' then nullif(left(btrim(p_changes->>'hours'), 500), '') else b.hours end,
    description   = case when p_changes ? 'description' then nullif(left(btrim(p_changes->>'description'), 2000), '') else b.description end,
    services      = case when p_changes ? 'services' then (select coalesce(array_agg(distinct btrim(e)) filter (where btrim(e) <> ''), '{}')
                      from (select e from jsonb_array_elements_text(p_changes->'services') e limit 20) s) else b.services end,
    disciplines   = case when p_changes ? 'disciplines' then (select coalesce(array_agg(distinct btrim(e)) filter (where btrim(e) <> ''), '{}')
                      from (select e from jsonb_array_elements_text(p_changes->'disciplines') e limit 20) s) else b.disciplines end,
    listing_group = case when p_changes ? 'listing_group' then p_changes->>'listing_group' else b.listing_group end,
    closed        = case when p_changes ? 'closed' then coalesce((p_changes->>'closed')::boolean, false) else b.closed end,
    lat           = case when p_changes ? 'lat' then (p_changes->>'lat')::double precision else b.lat end,
    lng           = case when p_changes ? 'lng' then (p_changes->>'lng')::double precision else b.lng end,
    geo_precision = case when p_changes ? 'lat' then case when p_changes->>'lat' is null then null else 'admin' end else b.geo_precision end,
    geo_source    = case when p_changes ? 'lat' then case when p_changes->>'lat' is null then null else 'admin pin by ' || left(p_actor, 40) end else b.geo_source end
  where b.listing_id = p_listing;

  select to_jsonb(b) into v_after from horsegpt_read.businesses b where b.listing_id = p_listing;
  insert into horsegpt_read.listing_admin_log (actor, action, listing_id, before, after, reason)
  values (left(p_actor, 80), case when p_changes ? 'lat' and (select count(*) from jsonb_object_keys(p_changes)) = 2 then 'move_pin' else 'edit' end,
          p_listing,
          (select jsonb_object_agg(k2, v_before->k2) from jsonb_object_keys(p_changes) k2),
          (select jsonb_object_agg(k2, v_after->k2) from jsonb_object_keys(p_changes) k2),
          left(btrim(p_reason), 500));
  return v_after - 'built_at';
end $function$;

-- 6d. hide / show (never deletes)
create function public.horsegpt_business_admin_hide(p_key text, p_actor text, p_listing text, p_hide boolean, p_reason text)
returns boolean language plpgsql volatile security definer set search_path to '' as $function$
declare v_prev record;
begin
  if not horsegpt_read.ok_admin(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'say why (3+ letters)' using errcode = '22023'; end if;
  if exists (select 1 from horsegpt_read.listing_merge m where m.dup_id = p_listing) then
    raise exception 'this listing is a merged copy: split it first' using errcode = '22023'; end if;
  select b.hidden, b.hidden_reason into v_prev from horsegpt_read.businesses b where b.listing_id = p_listing for update;
  if not found then raise exception 'no such listing' using errcode = 'P0002'; end if;
  update horsegpt_read.businesses b
     set hidden = p_hide, hidden_reason = case when p_hide then 'admin: ' || left(btrim(p_reason), 200) else b.hidden_reason end
   where b.listing_id = p_listing;
  insert into horsegpt_read.listing_admin_log (actor, action, listing_id, before, after, reason)
  values (left(p_actor, 80), case when p_hide then 'hide' else 'show' end, p_listing,
          jsonb_build_object('hidden', v_prev.hidden, 'hidden_reason', v_prev.hidden_reason),
          jsonb_build_object('hidden', p_hide), left(btrim(p_reason), 500));
  return true;
end $function$;

-- 6e. merge: p_copy is folded into p_keep (copy hidden, old links open the kept listing; nothing deleted)
create function public.horsegpt_business_admin_merge(p_key text, p_actor text, p_keep text, p_copy text, p_reason text)
returns boolean language plpgsql volatile security definer set search_path to '' as $function$
declare v_prev record;
begin
  if not horsegpt_read.ok_admin(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'say why (3+ letters)' using errcode = '22023'; end if;
  if p_keep = p_copy then raise exception 'pick two different listings' using errcode = '22023'; end if;
  if exists (select 1 from horsegpt_read.listing_merge m where m.dup_id = p_keep) then raise exception 'the listing to keep is itself a merged copy' using errcode = '22023'; end if;
  if exists (select 1 from horsegpt_read.listing_merge m where m.dup_id = p_copy) then raise exception 'that copy is already merged' using errcode = '22023'; end if;
  if not exists (select 1 from horsegpt_read.businesses b where b.listing_id = p_keep and not b.hidden) then raise exception 'listing to keep not found or hidden' using errcode = 'P0002'; end if;
  select b.hidden, b.hidden_reason into v_prev from horsegpt_read.businesses b where b.listing_id = p_copy for update;
  if not found then raise exception 'copy not found' using errcode = 'P0002'; end if;
  -- copies of the copy now point at the kept listing
  update horsegpt_read.listing_merge m set keep_id = p_keep where m.keep_id = p_copy;
  insert into horsegpt_read.listing_merge (dup_id, keep_id, rule, prev_hidden, prev_hidden_reason, merged_at)
  values (p_copy, p_keep, 'admin: ' || left(btrim(p_reason), 200), v_prev.hidden, v_prev.hidden_reason, now());
  update horsegpt_read.businesses b set hidden = true, hidden_reason = 'merged into ' || p_keep where b.listing_id = p_copy;
  insert into horsegpt_read.listing_admin_log (actor, action, listing_id, other_id, before, after, reason)
  values (left(p_actor, 80), 'merge', p_keep, p_copy, jsonb_build_object('copy_hidden', v_prev.hidden, 'copy_hidden_reason', v_prev.hidden_reason),
          jsonb_build_object('copy_hidden', true), left(btrim(p_reason), 500));
  return true;
end $function$;

-- 6f. split: undo a merge (automatic or admin) for one copy
create function public.horsegpt_business_admin_split(p_key text, p_actor text, p_copy text, p_reason text)
returns boolean language plpgsql volatile security definer set search_path to '' as $function$
declare v_m record;
begin
  if not horsegpt_read.ok_admin(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'say why (3+ letters)' using errcode = '22023'; end if;
  select * into v_m from horsegpt_read.listing_merge m where m.dup_id = p_copy for update;
  if not found then raise exception 'this listing is not a merged copy' using errcode = 'P0002'; end if;
  update horsegpt_read.businesses b set hidden = coalesce(v_m.prev_hidden, false), hidden_reason = v_m.prev_hidden_reason where b.listing_id = p_copy;
  delete from horsegpt_read.listing_merge m where m.dup_id = p_copy;
  insert into horsegpt_read.listing_admin_log (actor, action, listing_id, other_id, before, after, reason)
  values (left(p_actor, 80), 'split', v_m.keep_id, p_copy, to_jsonb(v_m), jsonb_build_object('copy_hidden', coalesce(v_m.prev_hidden, false)), left(btrim(p_reason), 500));
  return true;
end $function$;

-- 6g. numbers for the admin page
create function public.horsegpt_business_admin_stats(p_key text)
returns jsonb language plpgsql stable security definer set search_path to '' as $function$
begin
  if not horsegpt_read.ok_admin(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return (select jsonb_build_object(
    'total', count(*),
    'shown', count(*) filter (where not hidden),
    'hidden', count(*) filter (where hidden and not exists (select 1 from horsegpt_read.listing_merge m where m.dup_id = b.listing_id)),
    'merged', (select count(*) from horsegpt_read.listing_merge),
    'closed', count(*) filter (where not hidden and closed),
    'pin_street', count(*) filter (where not hidden and geo_precision = 'street'),
    'pin_zip', count(*) filter (where not hidden and geo_precision = 'zip'),
    'pin_town', count(*) filter (where not hidden and geo_precision = 'town'),
    'pin_admin', count(*) filter (where not hidden and geo_precision = 'admin'),
    'no_pin', count(*) filter (where not hidden and lat is null),
    'changes_7d', (select count(*) from horsegpt_read.listing_admin_log l where l.at > now() - interval '7 days'))
    from horsegpt_read.businesses b);
end $function$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.horsegpt_business_admin_find(text, text, text, integer, integer)',
    'public.horsegpt_business_admin_get(text, text)',
    'public.horsegpt_business_admin_edit(text, text, text, jsonb, text)',
    'public.horsegpt_business_admin_hide(text, text, text, boolean, text)',
    'public.horsegpt_business_admin_merge(text, text, text, text, text)',
    'public.horsegpt_business_admin_split(text, text, text, text)',
    'public.horsegpt_business_admin_stats(text)']
  loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to anon, authenticated', f);
  end loop;
end $$;

-- 7. Admin key: the hash is added separately (\set admin_hash) so the key itself never sits in a file.
insert into horsegpt_read.access (key_hash, note, can_admin)
values (:'admin_hash', 'HorseGPT web DIRECTORY_ADMIN_KEY (admin tools, Dec 16 2026)', true);

notify pgrst, 'reload schema';
