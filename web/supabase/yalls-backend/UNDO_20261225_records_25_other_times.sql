-- Undo of 20261225_records_25_other_times.sql: the words, the limits, and the two readers go back. Before the undo of records_24.
begin;
set local statement_timeout = 0;
do $do$
declare b text;
begin
  for b in select body from records.fn_before where fn like '25 %' loop execute b; end loop;
end $do$;
delete from records.fn_before where fn like '25 %';
delete from horsegpt_read.ent_time_rule where id = 'bpitaly_order';
delete from records.settings where key in ('low_time_never', 'low_time_paid_pct');
update records.settings set value = 55, note = 'and only when it is under this percent of the middle time of its own class at that show' where key = 'low_time_pct';
delete from records.class_words where id in ('texas_barrels', 'figure_8', 'straight_away', 'pumpkin_race', 'fun_event', 'hairpin', 'mystery_event', 'target_race', 'mutton_busting',
  'chute_dogging', 'break_away', 'speed_race', 'gymkhana_game', 'judged_class', 'split_part');
alter table records.class_words drop column judged;
select records.read_class_names();
delete from records.low_times where middle is null;
select records.read_low_times();
alter table records.low_times alter column middle set not null;
commit;
