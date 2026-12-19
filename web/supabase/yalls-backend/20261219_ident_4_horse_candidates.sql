-- Who does an incomplete run belong to? (Kinnon, Dec 19 18:46 UTC: "someone runs a horse named Bear ... look up all
-- horses with the name Bear and the location and riders that match ... narrow down the probabilities".)
-- ident.horse_candidates(name, rider, town, state, year) lists every horse with that name, scores each one on the
-- clues it has, and gives a percent. Shares add to 100% with a "none of these" share. A clear winner at 95%+ links;
-- below it the top 3 go to the person named, shown publicly as suggested with the percent (Dec 19 matching rules).
-- Every weight is a row in records.settings, edited in Admin Studio, logged. Add-only. Undo: UNDO_20261219_ident.sql

insert into records.settings (key, value, note) values
  ('cand_w_rider', 0.40, 'weight: the rider on the run has ridden this horse before'),
  ('cand_w_town', 0.15, 'weight: someone tied to this horse (rider, owner, breeder) lives in the run''s town'),
  ('cand_w_state', 0.10, 'weight: someone tied to this horse lives in the run''s state'),
  ('cand_w_years', 0.15, 'weight: the run''s year falls inside the years this horse is known to compete (one year either side)'),
  ('cand_w_times', 0.15, 'weight: the run''s time fits this horse''s usual times (used once runs carry horse UUIDs)'),
  ('cand_w_busy', 0.05, 'weight: horses with more known results are a little more likely'),
  ('cand_none_weight', 0.05, 'evidence given to "none of these, a horse we don''t have yet"; it takes a share like any candidate'),
  ('cand_auto_link_min', 0.95, 'the top share must be at least this to link on its own'),
  ('cand_min_lead', 0.20, 'and at least this far ahead of the next share (or of "none of these")'),
  ('cand_min_age', 2, 'a horse younger than this in the run''s year can''t be the one'),
  ('cand_max_age', 28, 'a horse older than this in the run''s year can''t be the one')
on conflict (key) do nothing;

create or replace function ident.norm(p text) returns text language sql immutable as $$
  select nullif(trim(regexp_replace(lower(coalesce(p, '')), '[^a-z0-9]+', ' ', 'g')), '');
$$;

create or replace function ident.setting(p_key text) returns numeric language sql stable as $$
  select value from records.settings where key = p_key;
$$;

create or replace function ident.horse_candidates(p_name text, p_rider text default null, p_town text default null,
                                                  p_state text default null, p_year int default null)
returns table (thing_uuid uuid, horse_slug text, horse_name text, foal_year int, percent numeric, evidence numeric,
               decision text, reasons jsonb)
language sql stable as $$
  with cands as (
    select h.slug, h.name, h.foal_year, h.first_year, h.last_year, h.results
    from horsegpt_read.ent_horse h where h.name_norm = ident.norm(p_name)),
  people as (
    select c.slug, hp.role, p.name_norm, ident.norm(p.city) as town, upper(p.state) as st
    from cands c join horsegpt_read.ent_horse_person hp on hp.horse_slug = c.slug
    join horsegpt_read.ent_person p on p.slug = hp.person_slug),
  clues as (
    select c.*,
      (p_year is not null and c.foal_year is not null
        and (p_year - c.foal_year < ident.setting('cand_min_age') or p_year - c.foal_year > ident.setting('cand_max_age'))) as impossible,
      case when p_rider is null then null else exists (select 1 from people x where x.slug = c.slug and x.role = 'rider'
        and x.name_norm = ident.norm(p_rider)) end as rider_hit,
      case when p_town is null then null else exists (select 1 from people x where x.slug = c.slug and x.town = ident.norm(p_town)) end as town_hit,
      case when p_state is null then null else exists (select 1 from people x where x.slug = c.slug and x.st = upper(p_state)) end as state_hit,
      case when p_year is null or c.first_year is null then null
           else p_year between c.first_year - 1 and coalesce(c.last_year, c.first_year) + 1 end as years_hit
    from cands c),
  scored as (
    select k.*,
      case when k.impossible then 0 else
        (coalesce(k.rider_hit::int, 0) * ident.setting('cand_w_rider') + coalesce(k.town_hit::int, 0) * ident.setting('cand_w_town')
         + coalesce(k.state_hit::int, 0) * ident.setting('cand_w_state') + coalesce(k.years_hit::int, 0) * ident.setting('cand_w_years')
         + least(ln(1 + coalesce(k.results, 0)) / ln(101), 1)::numeric * ident.setting('cand_w_busy'))
        / nullif((case when k.rider_hit is null then 0 else ident.setting('cand_w_rider') end)
               + (case when k.town_hit is null then 0 else ident.setting('cand_w_town') end)
               + (case when k.state_hit is null then 0 else ident.setting('cand_w_state') end)
               + (case when k.years_hit is null then 0 else ident.setting('cand_w_years') end)
               + ident.setting('cand_w_busy'), 0) end as ev
    from clues k),
  pool as (
    select slug, name, foal_year, results, rider_hit, town_hit, state_hit, years_hit, impossible, ev from scored
    union all
    select null, 'none of these: a horse we don''t have yet', null, null, null, null, null, null, null, ident.setting('cand_none_weight')),
  shared as (
    select p.*, p.ev / nullif(sum(p.ev) over (), 0) as pct from pool p),
  ranked as (
    select s.*, coalesce(lead(s.pct) over (order by s.pct desc nulls last), 0) as next_pct,
           row_number() over (order by s.pct desc nulls last) as rnk from shared s)
  select t.thing_uuid, s.slug, s.name, s.foal_year, round(coalesce(s.pct, 0), 3), round(s.ev, 3),
         case when s.slug is null then 'none of these'
              when s.rnk = 1 and s.pct >= ident.setting('cand_auto_link_min')
                   and s.pct - s.next_pct >= ident.setting('cand_min_lead') then 'link'
              when s.rnk <= 3 and s.pct > 0 then 'ask the person named'
              when coalesce(s.pct, 0) = 0 then 'ruled out' else 'suggest' end,
         jsonb_strip_nulls(jsonb_build_object(
           'rider_has_ridden_this_horse', s.rider_hit, 'tied_to_town', s.town_hit, 'tied_to_state', s.state_hit,
           'year_fits_competing_years', s.years_hit, 'too_young_or_old', nullif(s.impossible, false),
           'known_results', s.results, 'horses_with_this_name', count(s.slug) over (),
           'times_checked', false))
  from ranked s
  left join ident.things t on t.home_table = 'horsegpt_read.ent_horse' and t.home_key = s.slug
  order by s.rnk;
$$;

comment on function ident.horse_candidates(text, text, text, text, int) is
  'Ranks every horse with this name for one run. Shares add to 100%, including "none of these". It links only when '
  'the top share is at least cand_auto_link_min and cand_min_lead ahead of the next; otherwise the top 3 go to the '
  'person named. First SQL version of PR 27 candidate_ranking; the Python model refits the weights later.';
