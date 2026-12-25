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
-- the pages made since for riders and horses whose only lines are a running order again
create temp table empty_page on commit drop as select c.kind, c.slug from records.page_changes c join pg_temp.since s on c.at >= s.at
  left join horsegpt_read.ent_person p on c.kind = 'rider' and p.slug = c.slug left join horsegpt_read.ent_horse h on c.kind = 'horse' and h.slug = c.slug
  where c.made and not exists (select 1 from records.name_runs n where n.kind = c.kind and coalesce(p.sources, h.sources) -> 'barrel' ? n.name_key)
    and not exists (select 1 from horsegpt_read.ent_join j where c.slug in (j.slug, j.main_slug, j.hub_slug, j.own_main));
delete from horsegpt_read.ent_horse_person l using pg_temp.empty_page e where (e.kind = 'rider' and l.person_slug = e.slug) or (e.kind = 'horse' and l.horse_slug = e.slug);
delete from records.page_links l using pg_temp.empty_page e where (e.kind = 'rider' and l.person_slug = e.slug) or (e.kind = 'horse' and l.horse_slug = e.slug);
delete from horsegpt_read.ent_person p using pg_temp.empty_page e where e.kind = 'rider' and p.slug = e.slug;
delete from horsegpt_read.ent_horse h using pg_temp.empty_page e where e.kind = 'horse' and h.slug = e.slug;
delete from records.page_names n using pg_temp.empty_page e where (n.kind, n.slug) = (e.kind, e.slug);
delete from records.page_changes c using pg_temp.empty_page e where (c.kind, c.slug) = (e.kind, e.slug);
commit;
