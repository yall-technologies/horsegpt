-- Names from every result-like source (used by 20261216k_entity_fill_gaps.sql). Temp tables only.
-- k: p = rider/contestant/roper, po = owner, pt = trainer, pb = breeder, h = horse
create temp table g_src as
select * from (
 select 'prca_db.history_results' src,'p' k, contestant_name nm from prca_db.history_results
 union all select 'prca_db.entries','p',contestant_name from prca_db.entries
 union all select 'barrel_db.runs','p',rider_name from barrel_db.runs
 union all select 'barrel_db.riders','p',rider_name from barrel_db.riders
 union all select 'barrel_db.wpra_placings','p',rider from barrel_db.wpra_placings
 union all select 'barrel_db.wpra_placings','h',horse from barrel_db.wpra_placings
 union all select 'barrel_db.nbha_show_results','p',rider from barrel_db.nbha_show_results
 union all select 'barrel_db.nbha_show_results','h',horse from barrel_db.nbha_show_results
 union all select 'barrel_db.public_event_results','p',rider from barrel_db.public_event_results
 union all select 'barrel_db.public_event_results','po',owner from barrel_db.public_event_results
 union all select 'barrel_db.public_event_results','h',horse from barrel_db.public_event_results
 union all select 'barrel_db.bhn_top_placings','p',rider from barrel_db.bhn_top_placings
 union all select 'barrel_db.bhn_top_placings','h',horse from barrel_db.bhn_top_placings
 union all select 'barrel_db.incentive_payouts','p',rider from barrel_db.incentive_payouts
 union all select 'barrel_db.incentive_payouts','h',horse from barrel_db.incentive_payouts
 union all select 'raw.wpra_results','p',rider from raw.wpra_results
 union all select 'raw.wpra_results','h',horse from raw.wpra_results
 union all select 'raw.wpra_archive','p',rider from raw.wpra_archive
 union all select 'raw.wpra_archive','h',horse from raw.wpra_archive
 union all select 'raw.saddlebook_results','p',rider from raw.saddlebook_results
 union all select 'raw.saddlebook_results','h',horse from raw.saddlebook_results
 union all select 'raw.barrel_results','p',rider_name from raw.barrel_results
 union all select 'raw.barrel_results','h',horse_name from raw.barrel_results
 union all select 'raw.barrel_riders','p',name from raw.barrel_riders
 union all select 'raw.45col','p',rider_name from raw."45col"
 union all select 'raw.45col','h',horse_name from raw."45col"
 union all select 'raw.abcra_apra','p',rider_name from raw.abcra_apra
 union all select 'raw.abcra_apra','h',horse_name from raw.abcra_apra
 union all select 'raw.bpitaly','p',rider_name from raw.bpitaly
 union all select 'raw.bpitaly','h',horse_name from raw.bpitaly
 union all select 'raw.ncha_italy','p',rider_name from raw.ncha_italy
 union all select 'raw.ncha_italy','h',horse_name from raw.ncha_italy
 union all select 'raw.sgp_brasil','p',rider_name from raw.sgp_brasil
 union all select 'raw.sgp_brasil','h',horse_name from raw.sgp_brasil
 union all select 'raw.cutting_racing','p',rider from raw.cutting_racing
 union all select 'raw.cutting_racing','pt',trainer from raw.cutting_racing
 union all select 'raw.cutting_racing','po',owner from raw.cutting_racing
 union all select 'raw.cutting_racing','pb',breeder from raw.cutting_racing
 union all select 'raw.cutting_racing','h',horse from raw.cutting_racing
 union all select 'roping_db.jackpot_results','p',header from roping_db.jackpot_results
 union all select 'roping_db.jackpot_results','p',heeler from roping_db.jackpot_results
 union all select 'roping_db.gbf_results','p',rider from roping_db.gbf_results
 union all select 'roping_db.gbf_results','h',horse from roping_db.gbf_results
 union all select 'roping_db.wpra_breakaway','p',roper_name from roping_db.wpra_breakaway
 union all select 'roping_db.wpra_breakaway','h',horse from roping_db.wpra_breakaway
 union all select 'roping_db.incentive_payouts','p',rider from roping_db.incentive_payouts
 union all select 'roping_db.incentive_payouts','h',horse from roping_db.incentive_payouts
 union all select 'equine_db.program_horses','h',horse_name_raw from equine_db.program_horses
) s where nm is not null and btrim(nm) <> '';
create temp table g_n as
select src, k, horsegpt_read.ent_norm(nm) n, min(nm) nm, count(*) rows
from g_src group by 1,2,3;
delete from g_n where n is null or n = '' or not horsegpt_read.ent_okname(nm);
