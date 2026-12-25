-- Undo of 20261225_records_28_show_sport.sql: every show goes by its class names again. Before the undo of records_27.
begin;
set local statement_timeout = 0;
do $do$
declare b text; refs text[] := array(select event_ref from records.show_sports union select r.source_event_id from barrel_db.results r
  join records.class_names m on m.platform = coalesce(r.source_platform, '') and m.printed_name = r.class_name where m.sport = 'Bi-wrangle' and r.dup_reason is null and r.source_event_id is not null);
begin
  execute 'create or replace view barrel_db.results_money with (security_invoker = true) as ' || (select body from records.fn_before where fn = '28 view barrel_db.results_money');
  drop function public.horsegpt_event_counts(text, text, text);
  for b in select body from records.fn_before where fn like '28 %' and fn not like '28 view %' loop execute b; end loop;
  delete from records.class_words where id = 'bi_wrangle';
  perform records.read_class_names();
  perform records.recount_shows(refs);
  -- names first counted for a show's sport: their old numbers go, but for the ones the undo of records_27 needs
  delete from records.name_counts c using records.show_sport_names n where (c.kind, c.name_key) = (n.kind, n.name_key) and not exists (
    select 1 from records.pull_lines l where l.added_at is not null and c.name_key = l.run ->> (c.kind || '_key'));
end $do$;
revoke all on function public.horsegpt_event_counts(text, text, text) from public, authenticated;
grant execute on function public.horsegpt_event_counts(text, text, text) to anon, service_role;
comment on function public.horsegpt_event_counts(text, text, text) is 'One event''s runs and class results for each sport, practice apart (counts_as says what kind).';
delete from records.fn_before where fn like '28 %';
drop function records.read_show_sports(), records.recount_shows(text[]);
drop table records.show_sport_names, records.show_sports, records.show_sport_proofs;
delete from records.settings where key in ('show_sport_runs', 'show_sport_pct');
select records.read_low_times();
select records.read_name_runs();
select records.read_pages();
commit;
