-- HorseGPT business directory, read-only, in yalls-backend (wrzrymnfrtfskgvzbkwh). 2026-12-16.
--
-- PLAIN-ENGLISH SUMMARY
--   * Makes one new table, horsegpt_read.businesses, copied from raw.businesses (77,413 rows). It keeps ONLY the
--     public business facts: business name, type, town, state, website, and disciplines guessed from the name,
--     type and description. It does NOT copy phone numbers, emails, street addresses, people or social links.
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
--   * Size: about 15 MB more in yalls-backend (about $0.002 a month at $0.125 per GB).
--
-- UNDO (removes everything this file adds; nothing else changes):
--   drop function if exists public.horsegpt_business_search(text, text, text, text, text, integer, integer);
--   drop function if exists public.horsegpt_business_get(text, text);
--   drop function if exists public.horsegpt_business_facets(text);
--   drop function if exists public.horsegpt_business_phone_match(text, text, text);
--   drop function if exists horsegpt_read.business_name_is_person(text);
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
      || '|sons|family|kennels?|mills?|milling|nursery|garden|tractor|equipment|hardware)\M')
    or coalesce(p_name, '') ~ '[&@0-9]' or coalesce(p_name, '') ~* '(^the |\.com\M| and )')
  and (coalesce(p_name, '') ~ '^(Dr\.? )?[A-Z][a-z''-]+( [A-Z]\.?)?( [A-Z][a-z]*\.?)? [A-Z][A-Za-z''-]+(,? (DVM|VMD|DVM, ?[A-Z]+|Jr\.?|Sr\.?|II|III))?$'
       or coalesce(p_name, '') ~ '^(Dr\.? )?[A-Z][a-z''-]+( [A-Z]\.?)? [A-Z][A-Za-z''-]+, '
       or coalesce(p_name, '') ~* '\m(dvm|vmd|retired)\M');
$$;

-- ---------------------------------------------------------------------------------------------------------
-- 2) The public directory table. Only public facts. No RLS policies and no grants: only the functions below read it.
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
  hidden boolean not null default false,     -- true = looks like a person's own name; never served
  hidden_reason text,
  built_at timestamptz not null default now()
);
alter table horsegpt_read.businesses enable row level security;   -- no policies: nobody but the functions can read it

insert into horsegpt_read.businesses (listing_id, slug, name, type_label, page_kind, disciplines, city, state, website, hidden, hidden_reason)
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
       case when b.website ~* '^https?://[^ @]+$' then b.website
            when b.website ~* '^[a-z0-9-]+(\.[a-z0-9-]+)+(/[^ @]*)?$' then 'https://' || b.website end,
       horsegpt_read.business_name_is_person(nm),
       case when horsegpt_read.business_name_is_person(nm) then 'looks like a person''s own name' end
from raw.businesses b
cross join lateral (select btrim(regexp_replace(b.name, '\s+', ' ', 'g')) as nm) n
cross join lateral (select lower(coalesce(b.category_supabase, '')) as cat,
                           translate(btrim(regexp_replace(b.name, '\s+', ' ', 'g')),
                                     'áàâäãåéèêëíìîïóòôöõúùûüñçÁÀÂÄÃÅÉÈÊËÍÌÎÏÓÒÔÖÕÚÙÛÜÑÇ',
                                     'aaaaaaeeeeiiiiooooouuuuncAAAAAAEEEEIIIIOOOOOUUUUNC') as unaccent_name) c
where char_length(nm) between 2 and 120;

create index businesses_name_trgm on horsegpt_read.businesses using gin (lower(name) public.gin_trgm_ops) where not hidden;
create index businesses_state_idx on horsegpt_read.businesses (state, lower(name)) where not hidden;
create index businesses_kind_idx on horsegpt_read.businesses (page_kind) where not hidden;
create index businesses_disc_idx on horsegpt_read.businesses using gin (disciplines) where not hidden;

-- ---------------------------------------------------------------------------------------------------------
-- 3) Lookups (all need the server key; return only public columns; hidden rows never come back)
-- ---------------------------------------------------------------------------------------------------------
create function public.horsegpt_business_search(p_key text, p_q text default null, p_state text default null,
  p_kind text default null, p_discipline text default null, p_limit integer default 25, p_offset integer default 0)
returns table (listing_id text, slug text, name text, type_label text, page_kind text, disciplines text[], city text,
               state text, website text, total bigint)
language plpgsql stable security definer set search_path = '' as $$
declare v_q text := nullif(lower(replace(replace(btrim(coalesce(p_q, '')), '%', ''), '_', '')), '');
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    select b.listing_id, b.slug, b.name, b.type_label, b.page_kind, b.disciplines, b.city, b.state, b.website,
           count(*) over ()
    from horsegpt_read.businesses b
    where not b.hidden
      and (v_q is null or lower(b.name) like '%' || v_q || '%' or lower(coalesce(b.city, '')) = v_q)
      and (p_state is null or b.state = upper(p_state))
      and (p_kind is null or b.page_kind = p_kind)
      and (p_discipline is null or b.disciplines @> array[p_discipline])
    order by (v_q is not null and lower(b.name) = v_q) desc, (v_q is not null and lower(b.name) like v_q || '%') desc, b.name
    limit least(greatest(coalesce(p_limit, 25), 1), 50) offset least(greatest(coalesce(p_offset, 0), 0), 5000);
end $$;

create function public.horsegpt_business_get(p_key text, p_slug text)
returns table (listing_id text, slug text, name text, type_label text, page_kind text, disciplines text[], city text,
               state text, website text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    select b.listing_id, b.slug, b.name, b.type_label, b.page_kind, b.disciplines, b.city, b.state, b.website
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
    select 'discipline', d, count(*) from horsegpt_read.businesses b, unnest(b.disciplines) d where not b.hidden group by d
    union all
    select 'total', 'shown', count(*) from horsegpt_read.businesses b where not b.hidden
    union all
    select 'total', 'hidden', count(*) from horsegpt_read.businesses b where b.hidden;
end $$;

-- Yes/no only. p_phone = the claimant's VERIFIED phone (the HorseGPT server reads it from the sign-in system).
-- Compares the last 10 digits against the numbers on file for that one business. Never returns a number.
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
    into v_nums from raw.businesses r where r.source_id = p_listing;
  return query select v_phone = any (coalesce(v_nums, '{}')), coalesce(cardinality(v_nums), 0);
end $$;

-- Same access rule as the horse lookup: callable through the API only with the server key checked inside.
revoke all on function public.horsegpt_business_search(text, text, text, text, text, integer, integer),
  public.horsegpt_business_get(text, text), public.horsegpt_business_facets(text),
  public.horsegpt_business_phone_match(text, text, text) from public, anon, authenticated;
grant execute on function public.horsegpt_business_search(text, text, text, text, text, integer, integer),
  public.horsegpt_business_get(text, text), public.horsegpt_business_facets(text),
  public.horsegpt_business_phone_match(text, text, text) to anon, service_role;
revoke all on function horsegpt_read.business_name_is_person(text) from public, anon, authenticated;
