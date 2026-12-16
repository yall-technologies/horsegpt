-- HorseGPT business directory, step 2 of the full spec (yalls-backend). 2026-12-16.
-- Spec: https://docs.google.com/document/d/1aFJhgw__EINB690L5C2PuEfD4H-LSuzmaRcBjBftV6A/edit
--
-- PLAIN-ENGLISH SUMMARY
--   The same business often came in from 2-3 sources. This joins the copies into one listing:
--     rule 1 "website":   same website (not a social page) AND the names match or nearly match AND same town
--                         and state where both are known (chain branches in other towns stay separate)
--     rule 2 "phone":     same main phone AND the names match or nearly match
--   A website or phone used by listings in 2+ different known towns counts as a chain and is not used to join.
--   After the rules, any join between two different known towns or states is dropped (chain branches).
--     rule 3 "name_town": same name (ignoring LLC/Inc/punctuation) in the same town and state
--   Different businesses that share a website (chains, a feed store's dealer pages) are NOT joined, because
--   the names must match too. The fullest copy is kept; phones, emails, links, services, website, address,
--   hours, description and rating from the other copies are added to it. The other copies are hidden with
--   hidden_reason 'merged into <id>' and their old page address opens the kept listing.
--   Every join is written to horsegpt_read.listing_merge. Nothing is deleted.
--
-- UNDO: UNDO_20261216d_directory_merge_duplicates.sql (restores every changed row from businesses_bak_20261216d).

create table if not exists horsegpt_read.listing_merge (
  dup_id text primary key,
  keep_id text not null,
  rule text not null,
  prev_hidden boolean not null,
  prev_hidden_reason text,
  merged_at timestamptz not null default now()
);
alter table horsegpt_read.listing_merge enable row level security;
revoke all on horsegpt_read.listing_merge from public, anon, authenticated;

create or replace function horsegpt_read.norm_name(p text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(regexp_replace(lower(coalesce(p, '')), '\m(llc|l\.l\.c|inc|co|corp|company|ltd|lp|the|and)\M', '', 'g'),
                        '[^a-z0-9]', '', 'g') $$;

create temp table cand on commit drop as
select b.listing_id, b.name, horsegpt_read.norm_name(b.name) nn, b.hidden, b.hidden_reason,
       lower(b.city) city_l, b.state,
       case when b.website is not null and b.website !~* '(facebook|fb|instagram|tiktok|youtube|twitter|linkedin|x)\.com'
            then regexp_replace(lower(b.website), '^https?://(www\.)?|/+$', '', 'g') end as k_web,
       nullif(b.phones[1], '') as k_phone,
       case when b.city is not null and b.state is not null
            then horsegpt_read.norm_name(b.name) || '|' || lower(b.city) || '|' || b.state end as k_town,
       (b.website is not null)::int * 2 + cardinality(b.phones) + cardinality(b.emails) + (b.address is not null)::int * 2
         + (b.google_rating is not null)::int * 2 + (b.description is not null)::int + (b.listing_group = 'equine')::int * 3
         + (b.city is not null)::int as score
from horsegpt_read.businesses b
where coalesce(b.hidden_reason, '') not like 'merged into %';
create index on cand (k_web); create index on cand (k_phone); create index on cand (k_town);
-- Chains: a website or phone used by listings in 2+ different known towns is a chain key, never used to join.
update cand c set k_web = null where c.k_web in
  (select k_web from cand where k_web is not null and city_l is not null group by k_web having count(distinct city_l || '|' || coalesce(state, '')) > 1);
update cand c set k_phone = null where c.k_phone in
  (select k_phone from cand where k_phone is not null and city_l is not null group by k_phone having count(distinct city_l || '|' || coalesce(state, '')) > 1);

-- rule 1: website
insert into horsegpt_read.listing_merge (dup_id, keep_id, rule, prev_hidden, prev_hidden_reason)
select r.listing_id, r.keep_id, 'website', r.hidden, r.hidden_reason
from (select c.*, first_value(c.listing_id) over w keep_id, first_value(c.nn) over w keep_nn,
             first_value(c.city_l) over w keep_city, first_value(c.state) over w keep_state
      from cand c where c.k_web is not null
      window w as (partition by c.k_web order by c.score desc, c.listing_id)) r
where r.listing_id <> r.keep_id and char_length(r.nn) >= 3
  -- branches of a chain in other towns stay separate
  and (r.city_l is null or r.keep_city is null or r.city_l = r.keep_city)
  and (r.state is null or r.keep_state is null or r.state = r.keep_state)
  and (r.nn = r.keep_nn or public.similarity(r.nn, r.keep_nn) >= 0.6
       or (char_length(r.nn) >= 6 and (strpos(r.keep_nn, r.nn) > 0 or strpos(r.nn, r.keep_nn) > 0)))
on conflict do nothing;

-- rule 2: main phone (rows not already joined)
insert into horsegpt_read.listing_merge (dup_id, keep_id, rule, prev_hidden, prev_hidden_reason)
select r.listing_id, r.keep_id, 'phone', r.hidden, r.hidden_reason
from (select c.*, first_value(c.listing_id) over w keep_id, first_value(c.nn) over w keep_nn
      from cand c where c.k_phone is not null
        and c.listing_id not in (select dup_id from horsegpt_read.listing_merge)
      window w as (partition by c.k_phone order by c.score desc, c.listing_id)) r
where r.listing_id <> r.keep_id and char_length(r.nn) >= 3
  and (r.nn = r.keep_nn or public.similarity(r.nn, r.keep_nn) >= 0.6
       or (char_length(r.nn) >= 6 and (strpos(r.keep_nn, r.nn) > 0 or strpos(r.nn, r.keep_nn) > 0)))
on conflict do nothing;

-- rule 3: same name, same town and state
insert into horsegpt_read.listing_merge (dup_id, keep_id, rule, prev_hidden, prev_hidden_reason)
select r.listing_id, r.keep_id, 'name_town', r.hidden, r.hidden_reason
from (select c.*, first_value(c.listing_id) over w keep_id
      from cand c where c.k_town is not null and char_length(c.nn) >= 4
        and c.listing_id not in (select dup_id from horsegpt_read.listing_merge)
      window w as (partition by c.k_town order by c.score desc, c.listing_id)) r
where r.listing_id <> r.keep_id
on conflict do nothing;

-- A kept row from one rule may be a copy under a later rule: point every copy at the final kept row.
update horsegpt_read.listing_merge m set keep_id = m2.keep_id
  from horsegpt_read.listing_merge m2 where m2.dup_id = m.keep_id;
update horsegpt_read.listing_merge m set keep_id = m2.keep_id
  from horsegpt_read.listing_merge m2 where m2.dup_id = m.keep_id;
delete from horsegpt_read.listing_merge m where m.dup_id = m.keep_id;
-- Never join listings in different known towns or states (chains share a head-office phone and website).
delete from horsegpt_read.listing_merge m
 using horsegpt_read.businesses d, horsegpt_read.businesses k
 where d.listing_id = m.dup_id and k.listing_id = m.keep_id
   and ((d.city is not null and k.city is not null and lower(d.city) <> lower(k.city))
        or (d.state is not null and k.state is not null and d.state <> k.state));
create index if not exists listing_merge_keep_idx on horsegpt_read.listing_merge (keep_id);

-- Add the copies' details to the kept listing
update horsegpt_read.businesses k set
  phones = array(select p from (select p, min(o) o from (
             select unnest(k.phones) p, 0 o
             union all select unnest(d.phones), 1 from horsegpt_read.businesses d
               join horsegpt_read.listing_merge m on m.dup_id = d.listing_id where m.keep_id = k.listing_id) x
             group by p) y order by o, p limit 5),
  emails = array(select e from (select e, min(o) o from (
             select unnest(k.emails) e, 0 o
             union all select unnest(d.emails), 1 from horsegpt_read.businesses d
               join horsegpt_read.listing_merge m on m.dup_id = d.listing_id where m.keep_id = k.listing_id) x
             group by e) y order by o, e limit 5),
  services = array(select distinct s from (select unnest(k.services) s
             union all select unnest(d.services) from horsegpt_read.businesses d
               join horsegpt_read.listing_merge m on m.dup_id = d.listing_id where m.keep_id = k.listing_id) x order by s),
  disciplines = array(select distinct s from (select unnest(k.disciplines) s
             union all select unnest(d.disciplines) from horsegpt_read.businesses d
               join horsegpt_read.listing_merge m on m.dup_id = d.listing_id where m.keep_id = k.listing_id) x order by s),
  links = coalesce((select jsonb_object_agg(key, val) from (
             select distinct on (key) key, val from (
               select e.key, e.value val, 0 o from jsonb_each(coalesce(k.links, '{}')) e
               union all select e.key, e.value, 1 from horsegpt_read.businesses d
                 join horsegpt_read.listing_merge m on m.dup_id = d.listing_id
                 cross join lateral jsonb_each(coalesce(d.links, '{}')) e where m.keep_id = k.listing_id) x
             order by key, o) y), '{}'),
  website = coalesce(k.website, (select d.website from horsegpt_read.businesses d join horsegpt_read.listing_merge m
             on m.dup_id = d.listing_id where m.keep_id = k.listing_id and d.website is not null order by d.listing_id limit 1)),
  address = coalesce(k.address, (select d.address from horsegpt_read.businesses d join horsegpt_read.listing_merge m
             on m.dup_id = d.listing_id where m.keep_id = k.listing_id and d.address is not null order by d.listing_id limit 1)),
  hours = coalesce(k.hours, (select d.hours from horsegpt_read.businesses d join horsegpt_read.listing_merge m
             on m.dup_id = d.listing_id where m.keep_id = k.listing_id and d.hours is not null order by d.listing_id limit 1)),
  description = coalesce(k.description, (select d.description from horsegpt_read.businesses d join horsegpt_read.listing_merge m
             on m.dup_id = d.listing_id where m.keep_id = k.listing_id and d.description is not null order by d.listing_id limit 1)),
  city = coalesce(k.city, (select d.city from horsegpt_read.businesses d join horsegpt_read.listing_merge m
             on m.dup_id = d.listing_id where m.keep_id = k.listing_id and d.city is not null order by d.listing_id limit 1)),
  state = coalesce(k.state, (select d.state from horsegpt_read.businesses d join horsegpt_read.listing_merge m
             on m.dup_id = d.listing_id where m.keep_id = k.listing_id and d.state is not null order by d.listing_id limit 1)),
  type_label = coalesce(k.type_label, (select d.type_label from horsegpt_read.businesses d join horsegpt_read.listing_merge m
             on m.dup_id = d.listing_id where m.keep_id = k.listing_id and d.type_label is not null order by d.listing_id limit 1))
where k.listing_id in (select keep_id from horsegpt_read.listing_merge);

update horsegpt_read.businesses k set google_rating = g.google_rating, google_reviews = g.google_reviews, closed = g.closed
  from (select distinct on (m.keep_id) m.keep_id, d.google_rating, d.google_reviews, d.closed
          from horsegpt_read.listing_merge m join horsegpt_read.businesses d on d.listing_id = m.dup_id
         where d.google_rating is not null order by m.keep_id, d.google_reviews desc nulls last) g
 where k.listing_id = g.keep_id and k.google_rating is null;

-- Hide the copies (nothing deleted)
update horsegpt_read.businesses d set hidden = true, hidden_reason = 'merged into ' || m.keep_id
  from horsegpt_read.listing_merge m where m.dup_id = d.listing_id;

-- Old page addresses of copies open the kept listing
create or replace function horsegpt_read.resolve_listing(p_slug text) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select m.keep_id from horsegpt_read.businesses d join horsegpt_read.listing_merge m on m.dup_id = d.listing_id
      where d.slug = p_slug or d.listing_id = p_slug limit 1),
    (select b.listing_id from horsegpt_read.businesses b where b.slug = p_slug or b.listing_id = p_slug limit 1)) $$;
revoke all on function horsegpt_read.resolve_listing(text), horsegpt_read.norm_name(text) from public, anon, authenticated;

create or replace function public.horsegpt_business_get(p_key text, p_slug text)
returns table (listing_id text, slug text, name text, type_label text, page_kind text, disciplines text[], city text,
               state text, website text, phones text[], emails text[], address text, hours text, links jsonb,
               description text, listing_group text, google_rating numeric, google_reviews integer, closed boolean,
               google_as_of date, services text[], people jsonb)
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
                    limit 12) p), '[]'::jsonb)
    from horsegpt_read.businesses b
    where not b.hidden and b.listing_id = v_id
    limit 1;
end $$;

-- Claim check also accepts numbers listed on the joined copies
create or replace function public.horsegpt_business_phone_match(p_key text, p_listing text, p_phone text)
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
    into v_nums from (
      select string_agg(coalesce(q.phones, ''), '|') phones from (
        select r.phones from raw.businesses r
         where r.source_id = p_listing or r.source_id in (select m.dup_id from horsegpt_read.listing_merge m where m.keep_id = p_listing)
        union all
        select c.phones from raw.contact_list_businesses c
         where c.source_id = p_listing or c.source_id in (select m.dup_id from horsegpt_read.listing_merge m where m.keep_id = p_listing)) q) r;
  return query select v_phone = any (coalesce(v_nums, '{}')), coalesce(cardinality(v_nums), 0);
end $$;

revoke all on function public.horsegpt_business_get(text, text), public.horsegpt_business_phone_match(text, text, text)
  from public, anon, authenticated;
grant execute on function public.horsegpt_business_get(text, text), public.horsegpt_business_phone_match(text, text, text)
  to anon, service_role;
