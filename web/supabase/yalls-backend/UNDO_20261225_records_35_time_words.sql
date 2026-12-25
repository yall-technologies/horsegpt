-- Undo of 20261225_records_35_time_words.sql: the words in the time column mean nothing again. Before the undo of records_34.
begin;
set local statement_timeout = 0;
create temp table touched on commit drop as select distinct k.kind, k.k from barrel_db.results r
  join records.time_words w on w.word = regexp_replace(lower(r.time_raw), '[^a-z]', '', 'g') and (w.only_on is null or r.source_platform = any (w.only_on))
  cross join lateral (values ('rider', r.rider_key), ('horse', r.horse_key)) k(kind, k) where r.time_raw ~ '[A-Za-z]' and r.dup_reason is null and k.k <> '' and (not w.ran or r.run_type = 'draw');
create temp table since on commit drop as select min(at) at from records.time_words;
do $do$
declare b text;
begin
  execute 'create or replace view barrel_db.results_money with (security_invoker = true) as ' || (select body from records.fn_before where fn = '35 view barrel_db.results_money');
  for b in select body from records.fn_before where fn like '35 %' and fn not like '35 view %' loop execute b; end loop;
end $do$;
delete from records.fn_before where fn like '35 %';
drop function horsegpt_read.time_word_code(text, text);
drop table records.time_words;
select records.recount_touched();
select records.read_classes();
select horsegpt_read.names_events();
select records.drop_new_pages((select at from pg_temp.since));
drop function records.drop_new_pages(timestamptz);
commit;
