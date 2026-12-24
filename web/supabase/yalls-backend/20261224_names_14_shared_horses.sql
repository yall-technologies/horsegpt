-- One typed barn name is often many horses: the barrel results know a horse only by its name, so every run typed under it
-- landed on one page. Here a shared name becomes one page per horse. Riders stay on one page only when the same registration
-- number, or a joined rider name, proves it. Measured on the runs that carry registration numbers: two riders of a one-word
-- name hold the same horse 20 to 77 times in 100; for longer names 98 to 99 in 100, so those stay whole unless very many
-- riders with few runs each use them. No result, name or horse is deleted; the old page's own numbers are kept in "before".
-- Runs with no rider typed in can't be given to one horse: they stay listed on the old page.

create table if not exists horsegpt_read.ent_horse_shared (
  horse_key text primary key, hub_slug text, riders integer not null, only_name boolean not null default false,
  is_on boolean not null default true, before jsonb, note text, made_at timestamptz not null default now(), row_uuid uuid not null default gen_random_uuid() unique);
create index if not exists ent_horse_shared_hub on horsegpt_read.ent_horse_shared (hub_slug);
comment on table horsegpt_read.ent_horse_shared is 'Names many horses share. is_on = false keeps that name as one horse; it takes effect on the next nightly run.';
create table if not exists horsegpt_read.ent_horse_part (
  slug text primary key, horse_key text not null, rider_key text not null, person_slug text, main_slug text not null, main_ref text not null,
  runs integer not null, first_date date, last_date date, row_uuid uuid not null default gen_random_uuid() unique, unique (horse_key, rider_key));
create index if not exists ent_horse_part_main on horsegpt_read.ent_horse_part (main_slug);
create index if not exists ent_horse_part_person on horsegpt_read.ent_horse_part (person_slug);
comment on table horsegpt_read.ent_horse_part is 'Who rode which horse of a shared name. Every slug stays a working address and leads to main_slug.';
alter table horsegpt_read.ent_horse_shared enable row level security;
alter table horsegpt_read.ent_horse_part enable row level security;
revoke all on horsegpt_read.ent_horse_shared, horsegpt_read.ent_horse_part from public, anon, authenticated;

insert into pipeline.settings (key, value, note) values
  ('names_horse_split_on', 1, 'names: 1 = give each horse of a shared name its own page, 0 = put the old single pages back'),
  ('names_horse_long_word', 12, 'names: a one-word name this long is a registered name run together, not a barn name'),
  ('names_horse_riders_max', 10, 'names: a longer name with this many riders or more may be shared'),
  ('names_horse_runs_each', 5, 'names: and is shared when each rider has fewer runs than this on average')
on conflict (key) do nothing;

-- a registration number we can trust: 5 or more letters and digits, 4 or more of them digits, not one digit repeated
create or replace function horsegpt_read.names_reg(p text) returns text language sql immutable set search_path to '' as $f$
  select case when length(t) >= 5 and t ~ '([0-9].*){4}' and t !~ '^(.)\1*$' then t end
  from (select upper(regexp_replace(p, '[^A-Za-z0-9]', '', 'g')) t) x $f$;
create or replace function horsegpt_read.names_horse_main(p_slug text) returns text language sql stable set search_path to '' as $f$
  select coalesce((select x.main_slug from horsegpt_read.ent_horse_part x where x.slug = p_slug), p_slug) $f$;
create or replace function horsegpt_read.names_shared(p_key text) returns boolean language sql stable set search_path to '' as $f$
  select exists (select 1 from horsegpt_read.ent_horse_shared s where s.horse_key = p_key and s.is_on) $f$;
create or replace function horsegpt_read.names_part_riders(p_ref text) returns text[] language sql stable set search_path to '' as $f$
  select array(select x.rider_key from horsegpt_read.ent_horse_part x
    where x.main_slug = horsegpt_read.names_horse_main(left(md5('barrel:' || p_ref), 12)) and x.horse_key = split_part(p_ref, '~', 1)) $f$;

create or replace function horsegpt_read.names_horses() returns jsonb language plpgsql security definer set search_path to '' as $f$
declare v_on boolean := horsegpt_read.names_setting('names_horse_split_on') = 1; v_old int; v_lost int; v_long numeric := horsegpt_read.names_setting('names_horse_long_word');
  v_max numeric := horsegpt_read.names_setting('names_horse_riders_max'); v_each numeric := horsegpt_read.names_setting('names_horse_runs_each');
begin
  drop table if exists pg_temp.nh_run, pg_temp.nh_name, pg_temp.nh_part, pg_temp.nh_hub;
  -- one row per name and rider ('' = no rider was typed in), with the person page that rider's spellings lead to
  create temp table nh_run on commit drop as
  with who as (select distinct on (k) k, horsegpt_read.names_main(p.slug) person
      from horsegpt_read.ent_person p, jsonb_array_elements_text(p.sources -> 'barrel') k order by k, p.slug)
  select r.*, w.person, coalesce(w.person, r.rider_key) who from (
    select r.horse_key, coalesce(r.rider_key, '') rider_key, count(*)::int runs, mode() within group (order by horsegpt_read.names_reg(r.horse_reg_no)) reg,
      min(horsegpt_read.d(r.event_date)) d1, max(horsegpt_read.d(r.event_date)) d2,
      coalesce(sum(r.payout) filter (where coalesce(r.payout_currency, 'USD') = 'USD'
        and not horsegpt_read.barrel_dupe(r.source_platform, r.rider_key, r.event_date, r.payout)), 0) money
    from barrel_db.results r where r.dup_reason is null and r.horse_key <> '' group by 1, 2) r
  left join who w on w.k = r.rider_key;
  create index on pg_temp.nh_run (horse_key);
  analyze pg_temp.nh_run;
  create temp table nh_name on commit drop as
  select t.horse_key, t.riders from (
    select n.horse_key, sum(n.runs) runs, count(distinct n.who) riders, coalesce(max(n.same), 0) same
    from (select r.*, case when r.reg is not null then count(*) over (partition by r.horse_key, r.reg) end same from nh_run r where r.rider_key <> '') n group by 1) t
  where v_on and t.riders > 1 and t.same * 2 < t.riders and not horsegpt_read.names_no_horse(t.horse_key)
    and ((t.horse_key !~ '\s' and length(t.horse_key) < v_long) or (t.horse_key ~ '\s' and t.riders >= v_max and t.runs < v_each * t.riders))
    and not exists (select 1 from horsegpt_read.ent_horse_shared s where s.horse_key = t.horse_key and not s.is_on);
  -- one group per person, then one per registration number. A horse keeps the address it had; a new one is named by its first rider key
  create temp table nh_part on commit drop as
  select g.*, coalesce(min(g.rider_key) filter (where g.had) over w, min(g.rider_key) over w) main_rider from (
    select p.*, exists (select 1 from horsegpt_read.ent_horse_part x where x.horse_key = p.horse_key and x.rider_key = p.rider_key and x.slug = x.main_slug) had, coalesce('reg ' || max(p.reg) over (partition by p.horse_key, p.who), 'who ' || p.who) grp
    from nh_run p join nh_name n using (horse_key) where p.rider_key <> '') g window w as (partition by g.horse_key, g.grp);
  create index on pg_temp.nh_part (horse_key, rider_key);
  -- the page each shared name has now, found by the results key it lists, not by its spelling
  create temp table nh_hub on commit drop as
  select distinct on (k.key) k.key horse_key, h.slug, h.name from horsegpt_read.ent_horse h
    cross join lateral jsonb_array_elements_text(coalesce((select s.before -> 'sources' -> 'barrel' from horsegpt_read.ent_horse_shared s
      where s.hub_slug = h.slug and s.before is not null limit 1), h.sources -> 'barrel')) k(key)
    join nh_name n on n.horse_key = k.key order by k.key, h.slug;
  analyze pg_temp.nh_part;

  select count(*) into v_old from horsegpt_read.ent_horse_part;
  select count(*) into v_lost from horsegpt_read.ent_horse_part x where not exists (select 1 from nh_part p where p.horse_key = x.horse_key and p.rider_key = x.rider_key);
  if v_on and v_old > 100 and v_lost * 100 > v_old * horsegpt_read.names_setting('names_drop_stop_pct') then
    return jsonb_build_object('stopped', 'too many horses would go back to one page', 'have', v_old, 'would_lose', v_lost);
  end if;

  -- names that are no longer shared get their old page back
  update horsegpt_read.ent_horse h set results = (s.before ->> 'results')::int, money = (s.before ->> 'money')::numeric, sources = s.before -> 'sources',
      first_year = (s.before ->> 'first_year')::int, last_year = (s.before ->> 'last_year')::int
    from horsegpt_read.ent_horse_shared s where h.slug = s.hub_slug and s.before is not null and not exists (select 1 from nh_name n where n.horse_key = s.horse_key);
  update horsegpt_read.ent_horse_shared s set before = null, only_name = false where s.before is not null and not s.is_on;
  delete from horsegpt_read.ent_horse_shared s where s.is_on and not exists (select 1 from nh_name n where n.horse_key = s.horse_key);
  delete from horsegpt_read.ent_horse h using horsegpt_read.ent_horse_part x where h.slug = x.slug
    and not exists (select 1 from nh_part p where p.horse_key = x.horse_key and p.main_rider = x.rider_key);
  delete from horsegpt_read.ent_horse_part x where not exists (select 1 from nh_part p where p.horse_key = x.horse_key and p.rider_key = x.rider_key);

  insert into horsegpt_read.ent_horse_part as x (slug, horse_key, rider_key, person_slug, main_slug, main_ref, runs, first_date, last_date)
  select left(md5('barrel:' || horse_key || '~' || rider_key), 12), horse_key, rider_key, person, left(md5('barrel:' || horse_key || '~' || main_rider), 12),
    horse_key || '~' || main_rider, runs, d1, d2 from nh_part
  on conflict (horse_key, rider_key) do update set person_slug = excluded.person_slug, main_slug = excluded.main_slug, main_ref = excluded.main_ref,
    runs = excluded.runs, first_date = excluded.first_date, last_date = excluded.last_date
    where (x.person_slug, x.main_slug, x.runs, x.first_date, x.last_date)
      is distinct from (excluded.person_slug, excluded.main_slug, excluded.runs, excluded.first_date, excluded.last_date);
  insert into horsegpt_read.ent_horse as h (slug, name, name_norm, results, money, sales, offspring, is_sire, is_dam, sources, first_year, last_year)
  select left(md5('barrel:' || p.horse_key || '~' || p.main_rider), 12), coalesce(max(b.name), p.horse_key), horsegpt_read.ent_norm(coalesce(max(b.name), p.horse_key)), sum(p.runs)::int, sum(p.money), 0, 0, false, false,
    jsonb_build_object('barrel', jsonb_build_array(p.horse_key || '~' || p.main_rider)), extract(year from min(p.d1))::int, extract(year from max(p.d2))::int
  from nh_part p left join nh_hub b using (horse_key)
  group by p.horse_key, p.main_rider
  on conflict (slug) do update set name = excluded.name, name_norm = excluded.name_norm, results = excluded.results, money = excluded.money, first_year = excluded.first_year, last_year = excluded.last_year
    where (h.name, h.name_norm, h.results, h.money, h.first_year, h.last_year) is distinct from (excluded.name, excluded.name_norm, excluded.results, excluded.money, excluded.first_year, excluded.last_year);

  -- the old page keeps what its other records prove, and lets go of the runs that only shared its name. "before" is the page as it was
  -- before any of its names was split, so a second name that becomes shared later copies the first one's
  insert into horsegpt_read.ent_horse_shared as s (horse_key, hub_slug, riders, before)
  select n.horse_key, h.slug, n.riders, case when h.slug is not null then coalesce((select o.before from horsegpt_read.ent_horse_shared o where o.hub_slug = h.slug and o.before is not null limit 1),
      jsonb_build_object('results', h.results, 'money', h.money, 'sources', h.sources, 'first_year', h.first_year, 'last_year', h.last_year)) end
  from nh_name n left join nh_hub b using (horse_key) left join horsegpt_read.ent_horse h on h.slug = b.slug
  on conflict (horse_key) do update set riders = excluded.riders, hub_slug = coalesce(s.hub_slug, excluded.hub_slug), before = coalesce(s.before, excluded.before);
  update horsegpt_read.ent_horse h set sources = q.src, results = q.n, money = q.m, first_year = q.y1, last_year = q.y2
  from (select e.slug, jsonb_strip_nulls(e.sources || jsonb_build_object('barrel', case when k.keep <> '{}' then to_jsonb(k.keep) end)) src, r.*
        from (select hub_slug, array_agg(horse_key) keys from horsegpt_read.ent_horse_shared where is_on and before is not null group by 1) s
        join horsegpt_read.ent_horse e on e.slug = s.hub_slug
        -- the results names it keeps: those that aren't shared, and a shared one that still has runs with no rider
        cross join lateral (select array(select t.key from jsonb_array_elements_text(e.sources -> 'barrel') t(key) where t.key <> all (s.keys)
          union select u.horse_key from nh_run u where u.horse_key = any (s.keys) and u.rider_key = '' order by 1) keep) k
        cross join lateral (select coalesce(sum(t.n), 0)::int n, coalesce(sum(t.m), 0) m, min(t.y1) y1, max(t.y2) y2 from (
          select sum(u.runs) n, sum(u.money) m, extract(year from min(u.d1))::int y1, extract(year from max(u.d2))::int y2
          from nh_run u where u.horse_key = any (k.keep) and (u.rider_key = '' or u.horse_key <> all (s.keys))
          union all
          select count(*), sum(x.payout), min(v.year), max(v.year) from equine_db.results x left join equine_db.events v on v.id = x.event_id
          where x.status::text <> 'rejected' and coalesce(x.row_type, '') not in ('standings', 'aggregate')
            and x.horse_id in (select j::bigint from jsonb_array_elements_text(e.sources -> 'equine') j)) t) r) q
  where h.slug = q.slug and (h.sources, h.results, h.money, h.first_year, h.last_year) is distinct from (q.src, q.n, q.m, q.y1, q.y2);
  update horsegpt_read.ent_horse_shared s set only_name = q.o from (
    select h.slug, h.sources - 'barrel' = '{}' and h.offspring = 0 and coalesce(h.sales, 0) = 0
      and not exists (select 1 from jsonb_array_elements_text(h.sources -> 'barrel') t(key) where not horsegpt_read.names_shared(t.key)) o from horsegpt_read.ent_horse h) q
  where q.slug = s.hub_slug and s.is_on and s.only_name is distinct from q.o;
  return (select jsonb_build_object('names', count(distinct x.horse_key), 'horses', count(distinct x.main_slug), 'riders', count(*)) from horsegpt_read.ent_horse_part x);
end $f$;
revoke all on function horsegpt_read.names_horses(), horsegpt_read.names_reg(text), horsegpt_read.names_horse_main(text), horsegpt_read.names_shared(text),
  horsegpt_read.names_part_riders(text) from public, anon, authenticated;
