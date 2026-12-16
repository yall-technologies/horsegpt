-- 20261216x: PRCA rodeo-results sum shown BESIDE the official PRCA world-standings total (Kinnon card 09:59Z Dec 16).
-- The prca_* boards stay copies of PRCA's official standings (prca_db.world_standings). This adds, per contestant + season + event,
-- the sum of the rodeo results we hold in the PRCA feed, built with ONLY the proven rules (MacBook ~/roping_load/prca_totals/beside.py,
-- which runs limit3.py with DUP98=1 LATEST=id XAVG0=1; team roping heading + heeling rows summed; NFR $10,000 qualifier bonus).
-- No fitted round-drop rules (solver.py) are used. "inferred" = dollars in our sum that are not a published figure:
-- 2026 NFR average cents copied from the 2025 NFR purse, and the $3,000 NFSR qualifier amount (fitted, no source).
-- Undo: UNDO_20261216x_prca_results_beside_official.sql
create table if not exists horsegpt_read.prca_season_money (
  season int not null, event_code text not null, contestant_id text not null,
  official numeric not null, our_sum numeric not null, rodeos int not null,
  inferred numeric not null default 0, finals boolean not null default false,
  rule_set text not null, computed_at timestamptz not null default now(),
  primary key (season, event_code, contestant_id));
alter table horsegpt_read.prca_season_money enable row level security;
revoke all on horsegpt_read.prca_season_money from public, anon, authenticated;

-- Team roping: PRCA's feed gives one combined team roping total per roper (heading + heeling rows summed), while the
-- boards are split (prca_trhd heading, prca_trhl heeling). Both boards read the combined 'tr' row and return its official
-- figure, so the page compares like with like and says when it's heading + heeling together.
-- Standings page: our results sum for every contestant on one PRCA board + season (refs = contestant ids).
drop function if exists public.horsegpt_prca_board_sums(text, text, int);
create or replace function public.horsegpt_prca_board_sums(p_key text, p_board text, p_season int)
returns table (ref text, our_sum numeric, inferred numeric, rodeos int, official numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if left(p_board, 5) <> 'prca_' then return; end if;
  return query select m.contestant_id, m.our_sum, m.inferred, m.rodeos, m.official from horsegpt_read.prca_season_money m
  where m.event_code = (case when p_board in ('prca_trhd', 'prca_trhl') then 'tr' else substr(p_board, 6) end) and m.season = p_season;
end $$;
revoke all on function public.horsegpt_prca_board_sums(text, text, int) from public;
grant execute on function public.horsegpt_prca_board_sums(text, text, int) to anon, authenticated;

-- Rider page: every PRCA season + event for one contestant, official total beside our results sum (team roping combined).
create or replace function public.horsegpt_prca_rider_seasons(p_key text, p_ref text)
returns table (season int, event_code text, official numeric, rank int, our_sum numeric, inferred numeric, rodeos int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
  select coalesce(m.season, l.season), coalesce(m.event_code, l.ev), coalesce(m.official, l.money), l.rank,
         m.our_sum, m.inferred, m.rodeos
  from (select x.season, case when x.board in ('prca_trhd', 'prca_trhl') then 'tr' else substr(x.board, 6) end as ev,
               sum(x.money) as money, min(x.rank) as rank
        from horsegpt_read.leaderboards x where x.board like 'prca\_%' and x.ref = left(p_ref, 120) group by 1, 2) l
  full join (select * from horsegpt_read.prca_season_money y where y.contestant_id = left(p_ref, 120)) m
    on m.season = l.season and m.event_code = l.ev
  order by 1 desc, 2 limit 60;
end $$;
revoke all on function public.horsegpt_prca_rider_seasons(text, text) from public;
grant execute on function public.horsegpt_prca_rider_seasons(text, text) to anon, authenticated;
