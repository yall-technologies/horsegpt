-- 377 Arena prints two times on its sheets: Time, and Run Time, which is Time plus the penalty for a tipped barrel (5 seconds each) and is the time that
-- counts. We saved the first, so about 4,500 runs with a tipped barrel stood as clean runs, and could lead a show as its fastest. The sheet's no-time
-- codes (100, 900 or 999 seconds) were lost the same way. The official time was kept beside it (time_raw), so nothing has to be read again.
-- One class, HighStakes Sidepot of Dec 31 2022, was read one column off: its times stood as places and its totals as money. Its real places and pay are
-- from the sheet (read Dec 25 2026), by draw number. A run that was paid keeps its time, except in that class.
-- Old values are kept in records.run_fixes. Runs after 20261225_records_25_other_times.sql, inside one transaction. Undo: UNDO_20261225_records_26_arena_377.sql.
set local statement_timeout = 0;

insert into records.run_fixes (run_uuid, source, page_id, seq, how, old, new)
select r.row_uuid, 'sheet_377', r.source_event_id, row_number() over (partition by r.source_event_id order by r.source_result_id, r.row_uuid), 'columns were off',
  jsonb_build_object('time_sec', r.time_sec), jsonb_build_object('time_sec', case when r.time_raw::numeric < 99 then r.time_raw::numeric else 999 end)
from barrel_db.results r
where r.source_platform = 'google_sheets' and r.dup_reason is null and r.time_raw ~ '^\d{1,4}(\.\d+)?$' and r.time_sec > 0 and r.time_sec < 900 and coalesce(r.payout, 0) = 0
  and r.time_raw::numeric - r.time_sec >= 4.99;

-- the class one column off: place holds the time, payout the time with its penalty
insert into records.run_fixes (run_uuid, source, page_id, seq, how, old, new)
select r.row_uuid, 'sheet_377_side', r.source_event_id, row_number() over (order by r.source_result_id, r.row_uuid), 'columns were off',
  jsonb_build_object('place', r.place, 'division', r.division, 'time_sec', r.time_sec, 'time_raw', r.time_raw, 'payout', r.payout),
  jsonb_build_object('place', w.place, 'division', w.division, 'time_sec', t.total, 'time_raw', t.total::text, 'payout', w.pay)
from barrel_db.results r cross join lateral (select r.place::numeric + round(r.payout - r.place::numeric) total) t
left join (values ('246', '1D', '1', 1599), ('163', '1D', '2', 1230), ('315', '1D', '3', 861), ('242', '2D', '1', 886), ('106', '2D', '2', 664), ('329', '2D', '3', 443),
  ('32', '2D', '4', 221), ('264', '3D', '1', 590), ('416', '3D', '2', 443), ('363', '3D', '3', 295), ('156', '3D', '4', 148)) w (draw, division, place, pay) on w.draw = r.draw_order
where r.source_platform = 'google_sheets' and r.source_event_id = '377-jackpot-2022-12-31' and r.class_name = 'HighStakes Sidepot' and r.dup_reason is null
  and r.place ~ '^\d{2}\.\d{2,4}$';

select records.apply_run_fixes('sheet_377'), records.apply_run_fixes('sheet_377_side');
select records.read_low_times();
select horsegpt_read.count_events(array(select distinct f.page_id from records.run_fixes f where f.source in ('sheet_377', 'sheet_377_side')));
