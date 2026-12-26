-- Who leads our barrel racing results: riders, horses, owners, breeders, sires and dams for the last 1 and 5 years and every year we hold,
-- and who ran most at each arena. Runs on yalls-backend. Changes no result: it adds three small tables, filled again each night.
-- Same money and run rules as the nightly totals (records.read_name_runs), so a leader's number is the one on their own page.
-- Sire, dam and breeder come from the run, else from the horse's page when every horse of that name agrees. records.leader_cover says how much that covers.
-- Undo: UNDO_20261226_statbook_1_leaders.sql. Bundle: bundle_20261226_statbook_1_leaders.yaml
begin;
create table records.leader_rows (
  kind text not null check (kind in ('rider', 'horse', 'owner', 'breeder', 'sire', 'dam')),
  years smallint not null, -- 0 is every year we hold
  name_key text not null, name text not null, runs integer not null, class_results integer not null, money numeric not null, first_date date, last_date date,
  primary key (kind, years, name_key));
create table records.leader_cover (
  kind text not null, years smallint not null, class_results integer not null, named integer not null, money numeric not null, named_money numeric not null,
  primary key (kind, years));
create table records.arena_leaders (
  venue_key text not null, kind text not null check (kind in ('rider', 'horse')), name_key text not null, name text not null, runs integer not null, last_date date,
  primary key (venue_key, kind, name_key));
alter table records.leader_rows enable row level security;
alter table records.leader_cover enable row level security;
alter table records.arena_leaders enable row level security;
revoke all on records.leader_rows, records.leader_cover, records.arena_leaders from public;

create function records.read_leaders() returns integer language plpgsql security definer set search_path = '' set work_mem = '256MB' as $$
declare n integer; kept constant integer := 1000; -- the longest list plus the names Admin leaves out
begin
  create temp table l_run on commit drop as
  select o.*, coalesce(nullif(btrim(o.line_sire), ''), pg.sire, nm.sire) sire, coalesce(nullif(btrim(o.line_dam), ''), pg.dam, nm.dam) dam, coalesce(pg.breeder, nm.breeder) breeder
  from (
    select r.rider_key, max(r.rider_name) rider_name, r.horse, max(r.horse_name) horse_name, r.main_slug, max(r.sire) line_sire, max(r.dam) line_dam, max(nullif(btrim(r.owner), '')) owner,
           r.ev, r.t, count(*)::int lines, (count(*) filter (where r.paid_only))::int paid_only, min(r.d) d1, max(r.d) d2, sum(r.pay) pay
    from (
      select r.rider_key, r.rider_name, r.horse_name, r.sire, r.dam, r.owner, p.main_slug,
        case when r.horse_key <> '' then coalesce(p.main_ref, r.horse_key) end horse, coalesce(r.source_event_id, horsegpt_read.names_event_ref(r.event_name, r.event_date)) ev,
        case when r.time_sec > 0 and not exists (select 1 from horsegpt_read.ent_time_rule t where t.is_on and (t.platform is null or t.platform = r.source_platform)
          and r.time_sec >= t.low and (t.high is null or r.time_sec <= t.high) and (not t.whole_only or r.time_sec = trunc(r.time_sec))) then round(r.time_sec, 3) end t,
        horsegpt_read.d(r.event_date) d,
        case when r.payout > 0 and coalesce(r.payout_currency, 'USD') = 'USD' and not horsegpt_read.barrel_dupe(r.source_platform, r.rider_key, r.event_date, r.payout) then r.payout else 0 end pay,
        coalesce(r.time_sec, 0) = 0 and records.pays_only(r.class_name) paid_only
      from barrel_db.results_money r left join horsegpt_read.ent_horse_part p on p.horse_key = r.horse_key and p.rider_key = r.rider_key
      where r.sport is null and r.counts_as is null) r
    group by r.ev, r.rider_key, r.horse, r.main_slug, r.t) o
  left join (select h.slug, h.sire_name sire, h.dam_name dam, h.breeder_slug breeder from horsegpt_read.ent_horse h) pg on pg.slug = o.main_slug
  left join (
    select h.name_norm, case when min(h.sire_name) = max(h.sire_name) then min(h.sire_name) end sire, case when min(h.dam_name) = max(h.dam_name) then min(h.dam_name) end dam,
           case when min(h.breeder_slug) = max(h.breeder_slug) then min(h.breeder_slug) end breeder
    from horsegpt_read.ent_horse h where coalesce(h.sire_name, h.dam_name, h.breeder_slug) is not null group by h.name_norm) nm on o.main_slug is null and nm.name_norm = o.horse;
  analyze pg_temp.l_run;

  create temp table l_sum on commit drop as
  select z.kind, y.years, z.k name_key, max(z.nm) name, sum(case when o.t is null then o.lines - o.paid_only else 1 end)::int runs, sum(o.lines)::int class_results,
         sum(o.pay) money, min(o.d1) first_date, max(o.d2) last_date
  from pg_temp.l_run o
  cross join lateral (values (0), (1), (5)) y(years)
  cross join lateral (values ('rider', nullif(o.rider_key, ''), o.rider_name), ('horse', nullif(o.horse, ''), o.horse_name), ('owner', lower(o.owner), o.owner), ('breeder', o.breeder, null),
    ('sire', lower(btrim(o.sire, ' *')), btrim(o.sire, ' *')), ('dam', lower(btrim(o.dam, ' *')), btrim(o.dam, ' *'))) z(kind, k, nm)
  where y.years = 0 or o.d2 > current_date - make_interval(years => y.years)
  group by 1, 2, 3;

  delete from records.leader_cover where true;
  insert into records.leader_cover
  select s.kind, s.years, sum(s.class_results), coalesce(sum(s.class_results) filter (where s.name_key <> ''), 0), sum(s.money), coalesce(sum(s.money) filter (where s.name_key <> ''), 0)
    from pg_temp.l_sum s group by 1, 2;

  delete from records.leader_rows where true;
  insert into records.leader_rows
  select t.kind, t.years, t.name_key, coalesce(case when t.kind = 'breeder' then (select p.name from horsegpt_read.ent_person p where p.slug = t.name_key) end, t.name, t.name_key),
         t.runs, t.class_results, t.money, t.first_date, t.last_date
  from (select s.*, row_number() over (partition by s.kind, s.years order by s.money desc, s.name_key) a, row_number() over (partition by s.kind, s.years order by s.runs desc, s.name_key) b,
               row_number() over (partition by s.kind, s.years order by s.class_results desc, s.name_key) c from pg_temp.l_sum s where s.name_key <> '') t
  where least(t.a, t.b, t.c) <= kept;
  get diagnostics n = row_count;

  delete from records.arena_leaders where true;
  insert into records.arena_leaders
  select v.venue_key, v.kind, v.name_key, coalesce(v.name, v.name_key), v.runs, v.last_date
  from (select lower(e.venue) venue_key, z.kind, z.k name_key, max(z.nm) name, sum(case when o.t is null then o.lines - o.paid_only else 1 end)::int runs, max(o.d2) last_date,
               row_number() over (partition by lower(e.venue), z.kind order by sum(case when o.t is null then o.lines - o.paid_only else 1 end) desc, z.k) pos
          from pg_temp.l_run o join horsegpt_read.ent_event e on e.event_ref = o.ev and e.venue is not null
          cross join lateral (values ('rider', nullif(o.rider_key, ''), o.rider_name), ('horse', nullif(o.horse, ''), o.horse_name)) z(kind, k, nm)
         where z.k is not null group by 1, 2, 3) v
  where v.pos <= 100 and v.runs > 0;
  return n;
end $$;
revoke all on function records.read_leaders() from public;

-- p_skip: words that stand where a name should be. "horse" also drops "Horse 2"; a name without a letter is always dropped.
create function records.is_a_name(p_name text, p_skip text[]) returns boolean language sql immutable set search_path = '' as $$
  select p_name ~ '[[:alpha:]]' and not (btrim(regexp_replace(lower(p_name), '[\s#.-]*\d+$', '')) = any (p_skip)) $$;
revoke all on function records.is_a_name(text, text[]) from public;

create function public.horsegpt_result_leaders(p_key text, p_kind text, p_by text, p_years integer, p_skip text[], p_limit integer)
returns table (ref text, name text, runs integer, class_results integer, money numeric, first_date date, last_date date, covered numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
  select t.name_key, t.name, t.runs, t.class_results, t.money, t.first_date, t.last_date,
         (select round(case when p_by = 'money' then c.named_money / nullif(c.money, 0) else c.named::numeric / nullif(c.class_results, 0) end, 3)
            from records.leader_cover c where c.kind = p_kind and c.years = p_years)
    from (select r.*, case p_by when 'runs' then r.runs::numeric when 'class_results' then r.class_results::numeric else r.money end amount
            from records.leader_rows r where r.kind = p_kind and r.years = p_years) t
   where t.amount > 0 and records.is_a_name(t.name, p_skip)
   order by t.amount desc, t.name_key limit least(greatest(p_limit, 1), 200);
end $$;

create function public.horsegpt_arena_leaders(p_key text, p_venue text, p_kind text, p_skip text[], p_limit integer)
returns table (ref text, name text, runs integer, last_date date)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query select a.name_key, a.name, a.runs, a.last_date from records.arena_leaders a
   where a.venue_key = lower(btrim(p_venue)) and a.kind = p_kind and records.is_a_name(a.name, p_skip) order by a.runs desc, a.name_key limit least(greatest(p_limit, 1), 100);
end $$;

revoke all on function public.horsegpt_result_leaders(text, text, text, integer, text[], integer), public.horsegpt_arena_leaders(text, text, text, text[], integer) from public;
do $$ declare r text; begin
  foreach r in array array['anon', 'authenticated', 'service_role'] loop
    execute format('revoke all on function records.read_leaders(), records.is_a_name(text, text[]), public.horsegpt_result_leaders(text, text, text, integer, text[], integer), public.horsegpt_arena_leaders(text, text, text, text[], integer) from %I', r);
    execute format('revoke all on records.leader_rows, records.leader_cover, records.arena_leaders from %I', r);
    if has_function_privilege(r, 'public.horsegpt_run_counts(text, text, text, text[])', 'execute') then
      execute format('grant execute on function public.horsegpt_result_leaders(text, text, text, integer, text[], integer), public.horsegpt_arena_leaders(text, text, text, text[], integer) to %I', r);
    end if;
  end loop;
end $$;
select records.read_leaders();
-- 10:20 UTC, after horsegpt-names (09:50, about 11 minutes)
select cron.schedule('horsegpt-leaders', '20 10 * * *', 'set statement_timeout = 0; select records.read_leaders()');
commit;
