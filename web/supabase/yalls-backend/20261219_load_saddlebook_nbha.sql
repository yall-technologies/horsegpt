-- Add-only load (Dec 19 2026): the Nov 22 SaddleBook file (raw.saddlebook_results, F000606) and the
-- NBHA show results (barrel_db.nbha_show_results) into barrel_db.results, which members read through
-- barrel_db.results_money. New rows, each with its own source label; no existing row is removed or edited except the flag below.
-- An earlier load put 79,555 thin SaddleBook rows in (source_view saddlebook_results, no platform, no times,
-- no event names or dates). The full rows go in beside them; the thin rows are kept and only flagged with
-- dup_reason 'replaced_by_sb_full_20261219', so members see each run once, with its time and event.
-- A new row that matches a run already listed from another source (same horse, rider and time) is kept but
-- flagged too, so money is counted once. Undo: UNDO_20261219_load_saddlebook_nbha.sql.
-- Safe to run twice: rows already loaded are skipped by source_result_id.

insert into barrel_db.results (
  source_view, source_platform, source_result_id, source_event_id, source_class_id,
  event_name, event_date, event_end_date, city, state, country, venue, class_name, discipline,
  rider_name, rider_key, horse_name, horse_key, sire, dam, place, time_sec, time_raw,
  payout, payout_currency, run_type, source_url, standing_year)
select 'saddlebook_full', 'SaddleBook',
       'sb-' || r.event_id || '-' || coalesce(r.course_id, '0') || '-' || r.row_number,
       'sb-' || r.event_id, 'sb-' || r.event_id || '-' || coalesce(r.course_id, '0'),
       e.name, e.start_date, e.end_date, e.city, e.state, 'US', e.venue,
       nullif(trim(r.class_name || coalesce(' ' || nullif(r.division, ''), '')), ''), 'barrel racing',
       r.rider, nullif(trim(regexp_replace(lower(regexp_replace(r.rider, '[^A-Za-z0-9 ]', '', 'g')), '\s+', ' ', 'g')), ''),
       r.horse, nullif(trim(regexp_replace(lower(regexp_replace(r.horse, '[^A-Za-z0-9 ]', '', 'g')), '\s+', ' ', 'g')), ''),
       r.sire, r.dam, r.place,
       case when r.time ~ '^\d+(\.\d+)?$' then r.time::numeric end, r.time,
       case when r.payout ~ '^\d+(\.\d+)?$' then r.payout::numeric end, 'USD',
       coalesce(r.run_type, 'placing'), r.source_url, left(e.start_date, 4)
from raw.saddlebook_results r
left join lateral (select * from raw.saddlebook_events ev where ev.event_id = r.event_id
                   order by ev.row_number limit 1) e on true
where not exists (select 1 from barrel_db.results x
                  where x.source_result_id = 'sb-' || r.event_id || '-' || coalesce(r.course_id, '0') || '-' || r.row_number);

insert into barrel_db.results (
  source_view, source_platform, source_result_id, source_event_id, source_class_id,
  event_name, country, class_name, discipline, sanctioning,
  rider_name, rider_key, horse_name, horse_key, place, time_sec, time_raw,
  payout, payout_currency, run_type, source_url, standing_year)
select 'nbha_show_results', 'NBHA',
       'nbha-' || md5(concat_ws('|', n.file, n.section, n.division, n.place, n.time_sec, n.rider, n.horse, n.payout_usd)),
       'nbha-' || md5(n.file), 'nbha-' || md5(n.file || '|' || coalesce(n.section, '')),
       n.section, 'US', nullif(trim(coalesce(n.division, '')), ''), 'barrel racing', 'NBHA',
       n.rider, nullif(trim(regexp_replace(lower(regexp_replace(n.rider, '[^A-Za-z0-9 ]', '', 'g')), '\s+', ' ', 'g')), ''),
       n.horse, nullif(trim(regexp_replace(lower(regexp_replace(n.horse, '[^A-Za-z0-9 ]', '', 'g')), '\s+', ' ', 'g')), ''),
       n.place::text, n.time_sec, n.time_sec::text, n.payout_usd, 'USD', 'placing', n.source_url,
       substring(n.file from '^(\d{4})')
from (select distinct * from barrel_db.nbha_show_results) n
where not exists (select 1 from barrel_db.results x
                  where x.source_result_id = 'nbha-' || md5(concat_ws('|', n.file, n.section, n.division, n.place, n.time_sec, n.rider, n.horse, n.payout_usd)));

-- Flag the thin rows from the earlier load (kept, not removed).
update barrel_db.results set dup_reason = 'replaced_by_sb_full_20261219'
 where source_view = 'saddlebook_results' and source_platform is null and dup_reason is null;

-- Flag new rows that repeat a run already listed from another source, so money is counted once.
update barrel_db.results nr
   set dup_reason = 'same_run_as:' || coalesce(o.source_result_id, o.source_view)
  from barrel_db.results o
 where nr.source_view in ('saddlebook_full', 'nbha_show_results')
   and nr.dup_reason is null
   and o.source_view not in ('saddlebook_full', 'nbha_show_results', 'saddlebook_results')
   and o.dup_reason is null
   and o.horse_key = nr.horse_key and o.rider_key = nr.rider_key and o.time_sec = nr.time_sec
   and nr.time_sec is not null;
