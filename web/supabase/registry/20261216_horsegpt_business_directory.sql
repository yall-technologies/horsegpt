-- HorseGPT business directory, read-only, in yalls-backend (wrzrymnfrtfskgvzbkwh). 2026-12-16.
--
-- PLAIN-ENGLISH SUMMARY
--   * Makes one new table, horsegpt_read.businesses, copied from raw.businesses (77,413 rows). KINNON'S DECISION
--     (2026-12-16 03:01 UTC): business pages show everything the list has: business name, type, town, state, website,
--     phone numbers, emails, street address, hours, social links, contact/booking pages, short description, and
--     disciplines guessed from the name, type and description. Cleaned: at most 5 phones (10-digit US), 5 emails
--     (must look like an email), 3 links of each kind (http/https only). Internal fields (source, crawl flags,
--     confidence, scrape dates) and the people list (raw.business_people) are NOT copied.
--   * Also adds the businesses from Kinnon's non-horse contact lists (raw.contact_list_businesses, see
--     20261216b_contact_list_businesses.sql; Kinnon 03:12 UTC) as listing_group 'non_equine' ("Non-equine service"),
--     skipping any whose name or a phone is already in the horse list. Run that file and its CSV load first.
--   * Names that look like a person's own name (for example "Jane Smith" or "Dr. Jane Smith" with no farm, ranch,
--     stable or other business word) are marked hidden. Hidden rows never come back from the search or page lookups.
--   * Adds 4 read-only lookup functions. Each one refuses to answer without the HorseGPT server key (the same key the
--     horse lookup uses, kept only in Vercel). Signed-out visitors and members cannot call them directly.
--       horsegpt_business_search  -> up to 50 businesses by name / state / type / discipline
--       horsegpt_business_get     -> one business by its page address (slug)
--       horsegpt_business_facets  -> counts by state, type and discipline (for the filters)
--       horsegpt_business_phone_match -> answers ONLY yes/no (and how many numbers are on file) for "is this verified
--                                     phone one of the business's listed numbers". It never returns a number.
--   * Changes NO existing table, row, function or setting. raw.businesses is only read.
--   * Size: about 40 MB more in yalls-backend (about $0.005 a month at $0.125 per GB).
--
-- UNDO (removes everything this file adds; nothing else changes):
--   drop function if exists public.horsegpt_business_search(text, text, text, text, text, integer, integer, text);
--   drop function if exists public.horsegpt_business_get(text, text);
--   drop function if exists public.horsegpt_business_facets(text);
--   drop function if exists public.horsegpt_business_phone_match(text, text, text);
--   drop function if exists horsegpt_read.business_name_is_person(text);
--   drop function if exists horsegpt_read.clean_url(text);
--   drop table if exists horsegpt_read.businesses;

-- ---------------------------------------------------------------------------------------------------------
-- 1) Person-name check. A name counts as a business name when it has a business word in it. Otherwise a name
--    shaped like "First Last", "First M. Last" or with Dr./DVM is treated as a person's own name and hidden.
-- ---------------------------------------------------------------------------------------------------------
create function horsegpt_read.business_name_is_person(p_name text)
returns boolean language sql immutable set search_path = '' as $$
  select not (coalesce(p_name, '') ~* ('\m(farms?|ranch(es)?|stables?|equine|equestrian|equestre|ecuestre|horses?|pony|ponies|riding|training|trainers?'
      || '|feed|feeds|tack|vets?|veterinary|clinic|hospital|animal|llc|inc|ltd|co|company|corp|center|centre|arena|saddlery|saddles?|club'
      || '|association|assn|society|rodeo|rodeos|shows?|barns?|acres|stud|station|park|county|school|academy|lessons|boarding|outfitters?'
      || '|supply|supplies|store|shop|western|services?|enterprises?|livestock|cattle|quarters|performance|sales|hay|grain|agri|ag|co-op|coop'
      || '|trails?|camp|meadows?|creek|hills?|valley|river|ridge|springs?|oaks?|pines?|estates?|manor|hollow|fields?|pastures?|grove|woods'
      || '|lands?|mountain|lake|pond|view|haven|farrier|farriers|shoeing|dental|therapy|therapeutic|rescue|foundation|church|4-h|polo|hunt'
      || '|jumpers?|dressage|reining|cutting|barrels?|roping|eventing|carriage|driving|mules?|donkeys?|drafts?|livery|paddocks?|corral'
      || '|cowboys?|cowgirls?|ministry|ministries|team|group|studio|photography|design|insurance|transport|hauling|trailers?|bloodstock'
      || '|haras|criadero|hacienda|place|world|country|cutters|breeders?|productions?|events?|ventures?|holdings?|partners|bros|brothers'
      || '|sons|family|kennels?|mills?|milling|nursery|garden|tractor|equipment|hardware'
      || '|lp|llp|pllc|construct\w*|builders?|builds?|roof\w*|plumb\w*|electric\w*|solar|landscap\w*|renovations?|remodel\w*'
      || '|contractors?|contracting|concrete|paving|paint\w*|hvac|heating|cooling|air|homes?|custom|properties|realty|restoration'
      || '|fenc\w*|pools?|cabinets?|floor\w*|carpets?|appliances?|supercenter|industries|systems|solutions|mechanical|glass|doors?'
      || '|windows?|masonry|steel|signs?|lumber|tile|granite|stone|repairs?|associates|interiors?|exteriors?|excavat\w*|drywall'
      || '|insulation|irrigation|lawn|tree|generators?|energy|security|technologies|tech|investments?|works)\M')
    or coalesce(p_name, '') ~ '[&@0-9]' or coalesce(p_name, '') ~* '(^the |\.com\M| and )')
  and (coalesce(p_name, '') ~ '^(Dr\.? )?[A-Z][a-z''-]+( [A-Z]\.?)?( [A-Z][a-z]*\.?)? [A-Z][A-Za-z''-]+(,? (DVM|VMD|DVM, ?[A-Z]+|Jr\.?|Sr\.?|II|III))?$'
       or coalesce(p_name, '') ~ '^(Dr\.? )?[A-Z][a-z''-]+( [A-Z]\.?)? [A-Z][A-Za-z''-]+, '
       or coalesce(p_name, '') ~* '\m(dvm|vmd|retired)\M');
$$;

-- Web link tidy-up: keeps http/https links only (scheme made lower case), adds https:// to a bare domain, drops
-- anything with spaces or an @ before the host. Returns null for anything else.
create function horsegpt_read.clean_url(p_url text)
returns text language sql immutable set search_path = '' as $$
  select case
    when btrim(coalesce(p_url, '')) ~* '^https://[^ @/]+(/[^ ]*)?$' then 'https://' || substr(btrim(p_url), 9)
    when btrim(coalesce(p_url, '')) ~* '^http://[^ @/]+(/[^ ]*)?$' then 'http://' || substr(btrim(p_url), 8)
    when btrim(coalesce(p_url, '')) ~* '^[a-z0-9-]+(\.[a-z0-9-]+)+(/[^ @]*)?$' then 'https://' || btrim(p_url)
  end;
$$;

-- ---------------------------------------------------------------------------------------------------------
-- 2) The directory table. Only public facts. No RLS policies and no grants: only the functions below read it.
-- ---------------------------------------------------------------------------------------------------------
create table horsegpt_read.businesses (
  listing_id text primary key,               -- raw.businesses.source_id
  slug text not null unique,
  name text not null,
  type_label text,                           -- first item of the source category, tidied ("Horse boarding stable")
  page_kind text not null check (page_kind in ('farm', 'business', 'trainer', 'organization', 'event')),
  disciplines text[] not null default '{}',
  city text,
  state text check (state is null or state ~ '^[A-Z]{2}$'),
  website text check (website is null or website ~ '^https?://[^ ]+$'),
  phones text[] not null default '{}',       -- shown as (555) 123-4567
  emails text[] not null default '{}',
  address text,
  hours text,
  links jsonb not null default '{}',         -- {"facebook": [...], "instagram": [...], "contact_page": [...], ...}
  description text,
  listing_group text not null default 'equine' check (listing_group in ('equine', 'non_equine')),
  hidden boolean not null default false,     -- true = looks like a person's own name; never served
  hidden_reason text,
  built_at timestamptz not null default now()
);
alter table horsegpt_read.businesses enable row level security;   -- no policies: nobody but the functions can read it

insert into horsegpt_read.businesses (listing_id, slug, name, type_label, page_kind, disciplines, city, state, website,
  phones, emails, address, hours, links, description, hidden, hidden_reason)
select b.source_id,
       left(trim(both '-' from regexp_replace(lower(unaccent_name), '[^a-z0-9]+', '-', 'g')), 50) || '-' || substr(md5(b.source_id), 1, 6),
       nm,
       nullif(initcap(left(lower(btrim(replace(split_part(coalesce(b.category_supabase, ''), ',', 1), '_', ' '))), 1))
              || substr(lower(btrim(replace(split_part(coalesce(b.category_supabase, ''), ',', 1), '_', ' '))), 2), ''),
       case
         when cat ~ '(nonprofit|non-profit|association|organization|club|society|4-h)' then 'organization'
         when cat ~ '(rodeo|racecourse|fairground|show ground|event venue)' then 'event'
         when cat ~ '(stable|farm|ranch|breeder|stud|boarding|equestrian facility|equestrian center)' then 'farm'
         when cat ~ '(trainer|riding school|training)' then 'trainer'
         else 'business' end,
       array(select d from (values
           ('Barrel racing', '\mbarrel'), ('Roping', '\mrop(ing|er)'), ('Reining', '\mrein(ing|er)'), ('Cutting', '\mcutting\M'),
           ('Working cow horse', 'cow horse'), ('Dressage', '\mdressage'), ('Hunter/jumper', '\m(hunter|jumper|show jumping)'),
           ('Eventing', '\m(eventing|three[- ]day|cross[- ]country)'), ('Western pleasure', 'western pleasure'),
           ('Trail riding', '\m(trail ?rides?|trail riding)'), ('Racing', '(\mhorse racing|\mracehorse|\mthoroughbred|\mrace ?track|\mracecourse)'), ('Polo', '\mpolo\M'),
           ('Driving', '\m(carriage|combined driving)'), ('Endurance', '\mendurance\M'), ('Ranch riding', 'ranch (riding|horse|versatility)'),
           ('Rodeo', '\mrodeo'), ('Therapeutic riding', '\m(therapeutic|hippotherapy)'), ('Lessons', '\m(lessons|riding school)'),
           ('Breeding', '\m(breed(er|ing)|stud|stallions?)\M'), ('Boarding', '\mboard(ing)?\M'), ('Veterinary', '\m(vet|veterinar)'),
           ('Farrier', '\m(farrier|horseshoe|shoeing|hoof)'), ('Feed and tack', '\m(feed|tack|saddler)')) as v(d, re)
         where (lower(nm) || ' ' || cat || ' ' || lower(left(coalesce(b.description, ''), 2000))) ~ v.re),
       nullif(initcap(btrim(b.city)), ''),
       case when upper(btrim(b.state)) ~ '^[A-Z]{2}$' then upper(btrim(b.state)) end,
       horsegpt_read.clean_url(split_part(coalesce(b.website, ''), '|', 1)),
       array(select '(' || substr(d, 1, 3) || ') ' || substr(d, 4, 3) || '-' || substr(d, 7, 4)
             from (select distinct on (d) d, o from (
                     select right(regexp_replace(x, '[^0-9]', '', 'g'), 10) d, o
                     from unnest(string_to_array(coalesce(b.phones, ''), '|')) with ordinality u(x, o)
                     where regexp_replace(x, '[^0-9]', '', 'g') ~ '^1?[2-9][0-9]{9}$') y order by d, o) z
             order by o limit 5),
       array(select e from (select distinct on (e) e, o from (
                     select lower(btrim(x)) e, o
                     from unnest(regexp_split_to_array(left(coalesce(b.emails, ''), 4000), '[|,; ]+')) with ordinality u(x, o)) y
                   where e ~ '^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$' and char_length(e) <= 100
                   order by e, o) z order by o limit 5),
       nullif(left(btrim(regexp_replace(coalesce(b.business_address, ''), '\s+', ' ', 'g')), 200), ''),
       nullif(left(btrim(coalesce(b.hours, '')), 240), ''),
       coalesce((select jsonb_object_agg(k, v) from (
           select k, jsonb_agg(u) v from (
             select k, u, row_number() over (partition by k order by o) rn from (
               select k, horsegpt_read.clean_url(x) u, o
               from (values ('facebook', b.facebook), ('instagram', b.instagram), ('tiktok', b.tiktok), ('youtube', b.youtube),
                            ('x', b.x), ('linkedin', b.linkedin), ('contact_page', b.contact_page_url),
                            ('booking_page', b.booking_page_url)) as l(k, raw)
               cross join lateral unnest(string_to_array(left(coalesce(l.raw, ''), 4000), '|')) with ordinality t(x, o)) q
             where u is not null) r
           where rn <= 3 group by k) s), '{}'),
       nullif(left(btrim(regexp_replace(coalesce(b.description, ''), '\s+', ' ', 'g')), 600), ''),
       horsegpt_read.business_name_is_person(nm),
       case when horsegpt_read.business_name_is_person(nm) then 'looks like a person''s own name' end
from raw.businesses b
cross join lateral (select btrim(regexp_replace(b.name, '\s+', ' ', 'g')) as nm) n
cross join lateral (select lower(coalesce(b.category_supabase, '')) as cat,
                           translate(btrim(regexp_replace(b.name, '\s+', ' ', 'g')),
                                     'áàâäãåéèêëíìîïóòôöõúùûüñçÁÀÂÄÃÅÉÈÊËÍÌÎÏÓÒÔÖÕÚÙÛÜÑÇ',
                                     'aaaaaaeeeeiiiiooooouuuuncAAAAAAEEEEIIIIOOOOOUUUUNC') as unaccent_name) c
where char_length(nm) between 2 and 120;

-- 2b) Businesses from the non-horse contact lists (Kinnon 03:12 UTC). Skips names or phones already listed above.
insert into horsegpt_read.businesses (listing_id, slug, name, type_label, page_kind, disciplines, city, state, website,
  phones, emails, address, hours, links, description, listing_group, hidden, hidden_reason)
select c.source_id,
       left(trim(both '-' from regexp_replace(lower(c.name), '[^a-z0-9]+', '-', 'g')), 50) || '-' || substr(md5(c.source_id), 1, 6),
       c.name, c.category, 'business', '{}', null,
       case when upper(btrim(c.state)) ~ '^[A-Z]{2}$' then upper(btrim(c.state)) end,
       null,
       array(select '(' || substr(d, 1, 3) || ') ' || substr(d, 4, 3) || '-' || substr(d, 7, 4)
             from unnest(string_to_array(coalesce(c.phones, ''), '|')) with ordinality u(d, o)
             where d ~ '^[2-9][0-9]{9}$' order by o limit 5),
       array(select e from unnest(string_to_array(lower(coalesce(c.emails, '')), '|')) with ordinality u(e, o)
             where e ~ '^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$' and char_length(e) <= 100 order by o limit 5),
       nullif(left(btrim(coalesce(c.address, '')), 200), ''), null, '{}', null,
       'non_equine',
       horsegpt_read.business_name_is_person(c.name),
       case when horsegpt_read.business_name_is_person(c.name) then 'looks like a person''s own name' end
from raw.contact_list_businesses c
where lower(c.name) not in (select lower(b.name) from horsegpt_read.businesses b)
  and not exists (select 1 from unnest(string_to_array(coalesce(c.phones, ''), '|')) d
                  where d ~ '^[0-9]{10}$'
                    and '(' || substr(d, 1, 3) || ') ' || substr(d, 4, 3) || '-' || substr(d, 7, 4)
                        in (select unnest(b.phones) from horsegpt_read.businesses b))
on conflict do nothing;

create index businesses_name_trgm on horsegpt_read.businesses using gin (lower(name) public.gin_trgm_ops) where not hidden;
create index businesses_state_idx on horsegpt_read.businesses (state, lower(name)) where not hidden;
create index businesses_kind_idx on horsegpt_read.businesses (page_kind) where not hidden;
create index businesses_disc_idx on horsegpt_read.businesses using gin (disciplines) where not hidden;

-- ---------------------------------------------------------------------------------------------------------
-- 3) Lookups (all need the server key; hidden rows never come back)
-- ---------------------------------------------------------------------------------------------------------
create function public.horsegpt_business_search(p_key text, p_q text default null, p_state text default null,
  p_kind text default null, p_discipline text default null, p_limit integer default 25, p_offset integer default 0,
  p_group text default null)
returns table (listing_id text, slug text, name text, type_label text, page_kind text, disciplines text[], city text,
               state text, website text, phone text, listing_group text, total bigint)
language plpgsql stable security definer set search_path = '' as $$
declare v_q text := nullif(lower(replace(replace(btrim(coalesce(p_q, '')), '%', ''), '_', '')), '');
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    select b.listing_id, b.slug, b.name, b.type_label, b.page_kind, b.disciplines, b.city, b.state, b.website,
           b.phones[1], b.listing_group, count(*) over ()
    from horsegpt_read.businesses b
    where not b.hidden
      and (v_q is null or lower(b.name) like '%' || v_q || '%' or lower(coalesce(b.city, '')) = v_q)
      and (p_state is null or b.state = upper(p_state))
      and (p_kind is null or b.page_kind = p_kind)
      and (p_discipline is null or b.disciplines @> array[p_discipline])
      and (p_group is null or b.listing_group = p_group)
    order by (b.listing_group = 'equine') desc, (v_q is not null and lower(b.name) = v_q) desc, (v_q is not null and lower(b.name) like v_q || '%') desc, b.name
    limit least(greatest(coalesce(p_limit, 25), 1), 50) offset least(greatest(coalesce(p_offset, 0), 0), 5000);
end $$;

create function public.horsegpt_business_get(p_key text, p_slug text)
returns table (listing_id text, slug text, name text, type_label text, page_kind text, disciplines text[], city text,
               state text, website text, phones text[], emails text[], address text, hours text, links jsonb,
               description text, listing_group text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    select b.listing_id, b.slug, b.name, b.type_label, b.page_kind, b.disciplines, b.city, b.state, b.website,
           b.phones, b.emails, b.address, b.hours, b.links, b.description, b.listing_group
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
    select 'total', 'shown', count(*) from horsegpt_read.businesses b where not b.hidden
    union all
    select 'total', 'hidden', count(*) from horsegpt_read.businesses b where b.hidden;
end $$;

-- Yes/no only. p_phone = the claimant's VERIFIED phone (the HorseGPT server reads it from the sign-in system).
-- Compares the last 10 digits against the numbers on file for that one business. Returns only yes/no and a count.
create function public.horsegpt_business_phone_match(p_key text, p_listing text, p_phone text)
returns table (matched boolean, numbers_on_file integer)
language plpgsql stable security definer set search_path = '' as $$
declare v_phone text := right(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g'), 10); v_nums text[];
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if char_length(v_phone) <> 10 then return query select false, 0; return; end if;
  if not exists (select 1 from horsegpt_read.businesses b where b.listing_id = p_listing and not b.hidden) then
    return query select false, 0; return;
  end if;
  select array(select distinct right(regexp_replace(x, '[^0-9]', '', 'g'), 10)
               from unnest(string_to_array(coalesce(r.phones, ''), '|')) x
               where char_length(regexp_replace(x, '[^0-9]', '', 'g')) >= 10)
    into v_nums from (select r.phones from raw.businesses r where r.source_id = p_listing
                      union all
                      select c.phones from raw.contact_list_businesses c where c.source_id = p_listing) r;
  return query select v_phone = any (coalesce(v_nums, '{}')), coalesce(cardinality(v_nums), 0);
end $$;

-- Same access rule as the horse lookup: callable through the API only with the server key checked inside.
revoke all on function public.horsegpt_business_search(text, text, text, text, text, integer, integer, text),
  public.horsegpt_business_get(text, text), public.horsegpt_business_facets(text),
  public.horsegpt_business_phone_match(text, text, text) from public, anon, authenticated;
grant execute on function public.horsegpt_business_search(text, text, text, text, text, integer, integer, text),
  public.horsegpt_business_get(text, text), public.horsegpt_business_facets(text),
  public.horsegpt_business_phone_match(text, text, text) to anon, service_role;
revoke all on function horsegpt_read.business_name_is_person(text), horsegpt_read.clean_url(text) from public, anon, authenticated;
