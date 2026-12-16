-- HorseGPT: money totals for the pages added by 20261216k_entity_fill_gaps.sql (yalls-backend, 2026-12-16).
-- Only touches rows tagged sources.fill_20261216k (never an older page).
-- Rules (Kinnon + handoff row 50):
--   * ONE source per name. Sources overlap (the same run is in WPRA, 45col, Saddlebook...), so money is never added across sources.
--     The source picked = the money-carrying source with the most rows for that name (ties: the larger total).
--   * PRCA contestants (sources ? 'prca'): sum(money) of prca_db.history_results for their contestant_id.
--   * Cleaned rows only: payout > 0, parsed with horsegpt_read.ent_num; raw.cutting_racing row_type 'race' only;
--     raw."45col" row_type run/race/result only (no draw, summary, aggregate lines); US dollars only
--     (AUD rows of raw.abcra_apra, raw.sgp_brasil (Brazil), raw.bpitaly / raw.ncha_italy (Italy) are left out).
--   * barrel incentives from barrel_db.incentive_payouts_clean (the raw table holds "Total Paid Out" / late-fee / cumulative lines).
--   * Jackpot team roping (USTRC, WSTR): money is the team payout, so each roper gets half.
--   * Each row rounded to the cent before adding.
--   * Lifetime totals: the WPRA/PRCA season rules (horsegpt_read.season_for) decide which season money belongs to;
--     a lifetime total is the same whichever season a run counts in, so they do not change these numbers.
--   * Owners / trainers / breeders who never rode: money stays empty (a horse's winnings are not the owner's).
--   * A name whose only sources carry no money column keeps money empty (unknown, not $0).
-- Records which source gave the number in sources.money_src.
-- Run from the folder holding this file: pg.sh -f 20261216l_entity_fill_money.sql
-- UNDO: update horsegpt_read.ent_person set money = null, sources = sources - 'money_src' where sources ? 'fill_20261216k';
--       update horsegpt_read.ent_horse  set money = null, sources = sources - 'money_src' where sources ? 'fill_20261216k';
set statement_timeout = 0;
begin;

-- start clean so a rerun never keeps an old pick
update horsegpt_read.ent_person set money = null, sources = sources - 'money_src' where sources ? 'fill_20261216k';
update horsegpt_read.ent_horse  set money = null, sources = sources - 'money_src' where sources ? 'fill_20261216k';

create temp table m_src as
select * from (
 select 'barrel_db.wpra_placings' src,'p' k, rider nm, payoff m from barrel_db.wpra_placings
 union all select 'barrel_db.wpra_placings','h',horse, payoff from barrel_db.wpra_placings
 union all select 'barrel_db.nbha_show_results','p',rider, payout_usd from barrel_db.nbha_show_results
 union all select 'barrel_db.nbha_show_results','h',horse, payout_usd from barrel_db.nbha_show_results
 union all select 'barrel_db.public_event_results','p',rider, horsegpt_read.ent_num(payout) from barrel_db.public_event_results
 union all select 'barrel_db.public_event_results','h',horse, horsegpt_read.ent_num(payout) from barrel_db.public_event_results
 union all select 'barrel_db.bhn_top_placings','p',rider, horsegpt_read.ent_num(money_usd) from barrel_db.bhn_top_placings
 union all select 'barrel_db.bhn_top_placings','h',horse, horsegpt_read.ent_num(money_usd) from barrel_db.bhn_top_placings
 union all select 'barrel_db.incentive_payouts_clean','p',rider, payout_num from barrel_db.incentive_payouts_clean
   where coalesce(rider,'') !~* 'total|paid out|late fee|added money|purse'
 union all select 'barrel_db.incentive_payouts_clean','h',horse, payout_num from barrel_db.incentive_payouts_clean
   where coalesce(horse,'') !~* 'total|paid out|late fee|added money|purse'
 union all select 'barrel_db.runs','p',rider_name, payoff_grid from barrel_db.runs
 union all select 'raw.wpra_results','p',rider, horsegpt_read.ent_num(payoff) from raw.wpra_results
 union all select 'raw.wpra_results','h',horse, horsegpt_read.ent_num(payoff) from raw.wpra_results
 union all select 'raw.wpra_archive','p',rider, horsegpt_read.ent_num(payoff) from raw.wpra_archive
 union all select 'raw.wpra_archive','h',horse, horsegpt_read.ent_num(payoff) from raw.wpra_archive
 union all select 'raw.saddlebook_results','p',rider, horsegpt_read.ent_num(payout) from raw.saddlebook_results
 union all select 'raw.saddlebook_results','h',horse, horsegpt_read.ent_num(payout) from raw.saddlebook_results
 union all select 'raw.barrel_results','p',rider_name, horsegpt_read.ent_num(payout) from raw.barrel_results
 union all select 'raw.barrel_results','h',horse_name, horsegpt_read.ent_num(payout) from raw.barrel_results
 union all select 'raw.45col','p',rider_name, horsegpt_read.ent_num(payout) from raw."45col"
   where coalesce(row_type,'run') in ('run','race','result') and coalesce(payout_currency,'USD') = 'USD'
 union all select 'raw.45col','h',horse_name, horsegpt_read.ent_num(payout) from raw."45col"
   where coalesce(row_type,'run') in ('run','race','result') and coalesce(payout_currency,'USD') = 'USD'
 union all select 'raw.abcra_apra','p',rider_name, horsegpt_read.ent_num(payout) from raw.abcra_apra where coalesce(payout_currency,'USD') = 'USD'
 union all select 'raw.abcra_apra','h',horse_name, horsegpt_read.ent_num(payout) from raw.abcra_apra where coalesce(payout_currency,'USD') = 'USD'
 union all select 'raw.cutting_racing','p',rider, horsegpt_read.ent_num(payout) from raw.cutting_racing
   where row_type = 'race' and coalesce(payout_currency,'USD') = 'USD'
 union all select 'raw.cutting_racing','h',horse, horsegpt_read.ent_num(payout) from raw.cutting_racing
   where row_type = 'race' and coalesce(payout_currency,'USD') = 'USD'
 -- jackpot money is the TEAM payout (TRJ: "the duo took home $342,000"); each roper is credited half
 union all select 'roping_db.jackpot_results','p',header, round(money/2, 2) from roping_db.jackpot_results
 union all select 'roping_db.jackpot_results','p',heeler, round(money/2, 2) from roping_db.jackpot_results
 union all select 'roping_db.gbf_results','p',rider, money from roping_db.gbf_results
 union all select 'roping_db.gbf_results','h',horse, money from roping_db.gbf_results
 union all select 'roping_db.wpra_breakaway','p',roper_name, payoff from roping_db.wpra_breakaway
 union all select 'roping_db.wpra_breakaway','h',horse, payoff from roping_db.wpra_breakaway
 union all select 'roping_db.incentive_payouts','p',rider, payout_num from roping_db.incentive_payouts
 union all select 'roping_db.incentive_payouts','h',horse, payout_num from roping_db.incentive_payouts
) s where nm is not null and btrim(nm) <> '';

-- same name key the fill used: people "Last, First" -> "First Last", then ent_norm
create temp table m_n as
select src, k,
  horsegpt_read.ent_norm(case when k = 'p' and nm ~ '^[A-Za-z''. -]+, [A-Za-z''. -]+$'
       then btrim(split_part(nm, ',', 2)) || ' ' || btrim(split_part(nm, ',', 1)) else nm end) n,
  count(*) rows, coalesce(sum(round(m, 2)) filter (where m > 0), 0) money
from m_src group by 1, 2, 3;
create index on m_n (k, n);

create temp table m_pick as
select distinct on (k, n) k, n, src, rows, money from m_n where n is not null
order by k, n, rows desc, money desc, src;
create index on m_pick (k, n);

-- PRCA people: their contestant_id total from PRCA results
-- the PRCA pull repeats a few result lines (492 keys on Dec 16): count each rodeo/event/go/place line once
create temp table m_prca as
select id, count(*) rows, coalesce(sum(money) filter (where money > 0), 0) money from (
  select distinct on (rodeo_id, event_code, go_round, contestant_id, coalesce(team_id,''), coalesce(place,''))
    regexp_replace(contestant_id,'\.0$','') id, money
  from prca_db.history_results where contestant_id is not null
  order by rodeo_id, event_code, go_round, contestant_id, coalesce(team_id,''), coalesce(place,''), source) d
group by 1;
create index on m_prca (id);

update horsegpt_read.ent_person p
set money = round(x.money, 2), sources = p.sources || jsonb_build_object('money_src', 'prca_db.history_results')
from m_prca x
where p.sources ? 'fill_20261216k' and p.sources ? 'prca' and x.id = p.sources->'prca'->>0;

update horsegpt_read.ent_person p
set money = x.money, sources = p.sources || jsonb_build_object('money_src', x.src)
from m_pick x
where p.sources ? 'fill_20261216k' and not (p.sources ? 'prca')
  and p.roles && array['rider','roper']
  and x.k = 'p' and x.n = p.name_norm;

update horsegpt_read.ent_horse h
set money = x.money, sources = h.sources || jsonb_build_object('money_src', x.src)
from m_pick x
where h.sources ? 'fill_20261216k' and x.k = 'h' and x.n = h.name_norm;

select 'people_with_money' what, count(*), sum(money) from horsegpt_read.ent_person where sources ? 'fill_20261216k' and money is not null
union all select 'people_no_money_source', count(*), null from horsegpt_read.ent_person where sources ? 'fill_20261216k' and money is null
union all select 'horses_with_money', count(*), sum(money) from horsegpt_read.ent_horse where sources ? 'fill_20261216k' and money is not null
union all select 'horses_no_money_source', count(*), null from horsegpt_read.ent_horse where sources ? 'fill_20261216k' and money is null;
commit;
