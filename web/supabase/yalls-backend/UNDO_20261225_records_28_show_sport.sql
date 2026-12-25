-- Undo of 20261225_records_28_show_sport.sql: every show goes by its class names again. Before the undo of records_27.
begin;
set local statement_timeout = 0;
do $do$
declare b text; refs text[] := array(select event_ref from records.show_sports);
begin
  execute 'create or replace view barrel_db.results_money with (security_invoker = true) as ' || (select body from records.fn_before where fn = '28 view barrel_db.results_money');
  drop function public.horsegpt_event_counts(text, text, text);
  for b in select body from records.fn_before where fn like '28 %' and fn not like '28 view %' loop execute b; end loop;
  perform records.recount_shows(refs);
  -- names first counted by this file or a later night of it: their old numbers were only kept for this undo
  delete from records.name_counts where counted_at in (select found_at from records.show_sports);
end $do$;
revoke all on function public.horsegpt_event_counts(text, text, text) from public, authenticated;
grant execute on function public.horsegpt_event_counts(text, text, text) to anon, service_role;
comment on function public.horsegpt_event_counts(text, text, text) is 'One event''s runs and class results for each sport, practice apart (counts_as says what kind).';
delete from records.fn_before where fn like '28 %';
drop function records.read_show_sports(), records.recount_shows(text[]);
drop table records.show_sports, records.show_sport_proofs;
delete from records.settings where key in ('show_sport_runs', 'show_sport_pct');
select records.read_low_times();
select records.read_name_runs();
select records.read_pages();
commit;
