-- 20261216n: WPRA board = WPRA's own published world standings where we hold them; our rule-based sum kept as a check.
-- Why: after the season rules, 7 of the top 50 still differ although our rows match WPRA's own results pages
-- line for line (money WPRA adds that it doesn't publish per rodeo). Like the PRCA boards (copied from the
-- official PRCA standings), the board now shows the official figure and the page shows our sum next to it.
-- Also: a results line with no place ("--  Name - 0.000 - $16.81") does not count toward standings,
-- except NFR guaranteed prize money (rules kept as data in season_rules.unplaced_counts_regex).
-- The barrel horse board moves from calendar year to the WPRA season window (Oct 1 - Sep 30, NFR to the
-- season that just ended); every barrel source still counts for horses (it's money won, not a standings race).
-- Undo: see UNDO_20261216n_wpra_official_standings.sql (restores from the backups taken before apply).

alter table horsegpt_read.season_rules add column if not exists unplaced_counts_regex text;
update horsegpt_read.season_rules set unplaced_counts_regex = 'guaranteed prize money' where assoc = 'wpra';

create table if not exists barrel_db.wpra_world_standings (
  season int not null, rank int not null, name text not null, rider_norm text, hometown text,
  money numeric not null, rodeos int, rookie boolean, source_url text not null, pulled_at timestamptz not null,
  primary key (season, rank, name));
alter table barrel_db.wpra_world_standings enable row level security;
revoke all on barrel_db.wpra_world_standings from public, anon, authenticated;

-- Every rider's season money by our rules (not just the top 100), with the official figure beside it.
create table if not exists horsegpt_read.wpra_season_money (
  season int not null, rider_norm text not null, rider text, money numeric, results bigint,
  official_rank int, official_money numeric, primary key (season, rider_norm));
alter table horsegpt_read.wpra_season_money enable row level security;
revoke all on horsegpt_read.wpra_season_money from public, anon, authenticated;

-- Rider page: WPRA season totals for one rider (official where published, else our sum).
create or replace function public.horsegpt_wpra_rider_seasons(p_key text, p_ref text)
returns table (season int, money numeric, official boolean, our_sum numeric, rank int, results bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
  select m.season, coalesce(m.official_money, m.money), m.official_money is not null, m.money,
         coalesce(m.official_rank, l.rank), m.results
  from horsegpt_read.wpra_season_money m
  left join horsegpt_read.leaderboards l on l.board = 'wpra_barrels' and l.season = m.season and l.ref = m.rider_norm
  where m.rider_norm = lower(left(p_ref, 120))
  order by m.season desc limit 40;
end $$;
revoke all on function public.horsegpt_wpra_rider_seasons(text, text) from public;
grant execute on function public.horsegpt_wpra_rider_seasons(text, text) to anon, authenticated;
