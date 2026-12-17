-- HorseGPT business directory, step 1 of the full spec (yalls-backend). 2026-12-16.
-- Spec: https://docs.google.com/document/d/1aFJhgw__EINB690L5C2PuEfD4H-LSuzmaRcBjBftV6A/edit
--
-- PLAIN-ENGLISH SUMMARY
--   * Google rating, review count and "permanently closed" from Kinnon's horse contacts (Master_Contacts_All.csv,
--     matched by website 17,471, phone 1,630, name+state 103) onto 19,204 listings. Loaded from the MacBook into
--     horsegpt_read.listing_google (google_facts.csv, made by ~/directory_load/google_extract.py, read-only).
--   * Services: each listing gets service tags (Boarding, Lessons, Training, Breeding, Veterinary, Farrier, Dentist,
--     Chiropractic and bodywork, Hauling, Feed, Tack, Saddle maker, Photography, Insurance, Arena or venue, Rescue)
--     from its type, name and description.
--   * Websites that are really a Facebook or Instagram page move into the links and stop showing as "website".
--   * People: the business page shows people listed at the business with their role (owner, manager, trainer,
--     veterinarian...), name and role only (raw.business_people; no personal phones or emails).
--   * Search gains a service filter, a rating sort and "open only"; lookups return rating, reviews, closed, services.
--
-- UNDO:
--   update horsegpt_read.businesses b set website = s.website_before from horsegpt_read.listing_social_site s
--     where s.listing_id = b.listing_id;   -- puts the moved websites back
--   drop table if exists horsegpt_read.listing_social_site, horsegpt_read.listing_google;
--   alter table horsegpt_read.businesses drop column if exists services, drop column if exists google_rating,
--     drop column if exists google_reviews, drop column if exists closed;
--   then re-run the function section of 20261216_horsegpt_business_directory.sql (drops below remove the new versions).

create table if not exists horsegpt_read.listing_google (
  listing_id text primary key,
  google_rating numeric(2,1) check (google_rating is null or google_rating between 0 and 5),
  google_reviews integer check (google_reviews is null or google_reviews >= 0),
  closed boolean not null default false,
  matched_by text,
  as_of date not null default date '2026-06-30'   -- date of Kinnon's contact export
);
alter table horsegpt_read.listing_google enable row level security;

-- Filled from the MacBook before the rest of this file runs:
--   \copy horsegpt_read.listing_google (listing_id,google_rating,google_reviews,closed,matched_by) from 'google_facts.csv' csv header

create table if not exists horsegpt_read.listing_social_site (
  listing_id text primary key,
  website_before text not null,
  moved_at timestamptz not null default now()
);
alter table horsegpt_read.listing_social_site enable row level security;

alter table horsegpt_read.businesses
  add column if not exists google_rating numeric(2,1),
  add column if not exists google_reviews integer,
  add column if not exists closed boolean not null default false,
  add column if not exists services text[] not null default '{}';

-- 1) Google facts
update horsegpt_read.businesses b
   set google_rating = g.google_rating, google_reviews = g.google_reviews, closed = g.closed
  from horsegpt_read.listing_google g
 where g.listing_id = b.listing_id;

-- 2) Websites that are really a social page -> links (logged for undo)
insert into horsegpt_read.listing_social_site (listing_id, website_before)
select b.listing_id, b.website from horsegpt_read.businesses b
 where b.website ~* '^https?://([a-z0-9-]+\.)?(facebook|fb|instagram|tiktok|youtube|x|twitter|linkedin)\.com'
on conflict do nothing;

update horsegpt_read.businesses b
   set links = jsonb_set(coalesce(b.links, '{}'), array[k.kind],
                 case when coalesce(b.links -> k.kind, '[]') @> to_jsonb(array[s.website_before])
                      then b.links -> k.kind
                      else coalesce(b.links -> k.kind, '[]') || to_jsonb(array[s.website_before]) end),
       website = null
  from horsegpt_read.listing_social_site s
  cross join lateral (select case
      when s.website_before ~* '(facebook|fb)\.com' then 'facebook'
      when s.website_before ~* 'instagram\.com' then 'instagram'
      when s.website_before ~* 'tiktok\.com' then 'tiktok'
      when s.website_before ~* 'youtube\.com' then 'youtube'
      when s.website_before ~* 'linkedin\.com' then 'linkedin'
      else 'x' end as kind) k
 where s.listing_id = b.listing_id and b.website = s.website_before;

-- 3) Service tags from type, name and description
with tags(tag, re) as (values
  ('Boarding',                '\m(boarding|board|stall rental|stabl\w*|livery)\M'),
  ('Lessons',                 '\m(lessons?|riding school|instruct\w*|clinics?|camps?)\M'),
  ('Training',                '\m(train\w*|starting colts|colt starting)\M'),
  ('Breeding',                '\m(breed\w*|stud|stallions?|foal\w*|mares?|reproduct\w*|embryo)\M'),
  ('Veterinary',              '\m(vet|vets|veterinar\w*|equine hospital|animal hospital|dvm)\M'),
  ('Farrier',                 '\m(farrier\w*|horseshoe\w*|shoeing|hoof)\M'),
  ('Dentist',                 '\m(dentist\w*|dental|teeth floating)\M'),
  ('Chiropractic and bodywork','\m(chiropract\w*|massage|bodywork|acupunct\w*|physio\w*|therap\w*|rehab\w*)\M'),
  ('Hauling',                 '\m(haul\w*|transport\w*|shipping)\M'),
  ('Feed',                    '\m(feed|feeds|hay|grain|nutrition|supplement\w*)\M'),
  ('Tack',                    '\m(tack|western wear|outfitters?|saddlery)\M'),
  ('Saddle maker',            '\m(saddle ?maker|custom saddles?|saddle shop|saddles)\M'),
  ('Trailers',                '\m(trailers?)\M'),
  ('Photography',             '\m(photo\w*|video\w*)\M'),
  ('Insurance',               '\m(insurance|insur\w*)\M'),
  ('Arena or venue',          '\m(arena|event cent\w*|expo|fairgrounds?|showgrounds?|coliseum)\M'),
  ('Rescue',                  '\m(rescue|sanctuary|adoption)\M'),
  ('Sales',                   '\m(horse sales?|auction\w*|horses for sale)\M'),
  ('Construction',            '\m(construct\w*|contractor\w*|builders?|roof\w*|barn build\w*|fenc\w*)\M'))
update horsegpt_read.businesses b
   set services = coalesce((select array_agg(t.tag order by t.tag) from tags t
       where lower(coalesce(b.type_label, '') || ' ' || b.name || ' ' || left(coalesce(b.description, ''), 1500)) ~ t.re), '{}');

create index if not exists businesses_services_idx on horsegpt_read.businesses using gin (services) where not hidden;
create index if not exists business_people_src_idx on raw.business_people (business_source_id);

-- 4) Lookups, new versions
drop function if exists public.horsegpt_business_search(text, text, text, text, text, integer, integer, text);
drop function if exists public.horsegpt_business_get(text, text);
drop function if exists public.horsegpt_business_facets(text);

create function public.horsegpt_business_search(p_key text, p_q text default null, p_state text default null,
  p_kind text default null, p_discipline text default null, p_limit integer default 25, p_offset integer default 0,
  p_group text default null, p_service text default null, p_sort text default null, p_open_only boolean default false)
returns table (listing_id text, slug text, name text, type_label text, page_kind text, disciplines text[], city text,
               state text, website text, phone text, listing_group text, google_rating numeric, google_reviews integer,
               closed boolean, services text[], total bigint)
language plpgsql stable security definer set search_path = '' as $$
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
end $$;

create function public.horsegpt_business_get(p_key text, p_slug text)
returns table (listing_id text, slug text, name text, type_label text, page_kind text, disciplines text[], city text,
               state text, website text, phones text[], emails text[], address text, hours text, links jsonb,
               description text, listing_group text, google_rating numeric, google_reviews integer, closed boolean,
               google_as_of date, services text[], people jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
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
                    where bp.business_source_id = b.listing_id and char_length(btrim(coalesce(bp.person_name, ''))) between 3 and 80
                    order by lower(btrim(bp.person_name))
                    limit 12) p), '[]'::jsonb)
    from horsegpt_read.businesses b
    where not b.hidden and (b.slug = p_slug or b.listing_id = p_slug)
    limit 1;
end $$;

create function public.horsegpt_business_facets(p_key text)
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
    select 'total', 'shown', count(*) from horsegpt_read.businesses b where not b.hidden
    union all
    select 'total', 'hidden', count(*) from horsegpt_read.businesses b where b.hidden
    union all
    select 'total', 'rated', count(*) from horsegpt_read.businesses b where not b.hidden and b.google_rating is not null
    union all
    select 'total', 'closed', count(*) from horsegpt_read.businesses b where not b.hidden and b.closed;
end $$;

revoke all on function public.horsegpt_business_search(text, text, text, text, text, integer, integer, text, text, text, boolean),
  public.horsegpt_business_get(text, text), public.horsegpt_business_facets(text) from public, anon, authenticated;
grant execute on function public.horsegpt_business_search(text, text, text, text, text, integer, integer, text, text, text, boolean),
  public.horsegpt_business_get(text, text), public.horsegpt_business_facets(text) to anon, service_role;
revoke all on horsegpt_read.listing_google, horsegpt_read.listing_social_site from public, anon, authenticated;
